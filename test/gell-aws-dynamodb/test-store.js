const assert = require('assert');

const { compile } = require('gell-domain/type/compiler');

const MockStore = require('../../gell-aws-dynamodb/mock/store');

const QUERY = {
    name: 'unittest.by.type',
    parameters: {
        type: { type: 'string', validate: { minLength: 4 } },
        limit: { type: 'number', optional: true, validate: { min: 1 } },
    },
    query: ({ type }) => ({ table: 'table.unittest', hash: type, options: {} }),
    filter: (items, { type, limit=items.length }) => items.filter(item$ => item$.type === type).slice(0, limit),
};

const OPERATION = {
    name: 'unittest.touch',
    parameters: {
        ts: { type: 'timestamp' },
    },
    operation: ({ key, ts }) => ({ Update: { Key: key, UpdateExpression: 'SET ts=:ts', ExpressionAttributeValues: { ':ts': ts } } }),
    modify: (item$, { ts }) => {
        item$.ts = ts;

        return item$;
    },
};

// NOTE: the test is the application: it compiles the param types the stores validate against
const TYPES = compile();

function isInvalid(property, rule) {
    return e => e.name === 'ObjectValidationError' && e.errors.some(error => error.property === property && error.rule === rule);
}

describe('gell-aws-dynamodb stores', function() {
    describe('mock store (in memory)', function() {
        let store;

        beforeEach(async function() {
            store = new MockStore('type', 'id', { resolveSingle: name => (typeof name === 'string' ? name : name.name) === 'TYPES' ? TYPES : undefined });
            store.queries.register(QUERY);
            store.operations.register(OPERATION);

            await store.save({ type: 'GELLO', id: '1' });
            await store.save({ type: 'GELLO', id: '2' });
            await store.save({ type: 'FOOBAR', id: '3' });
        })

        it('keeps the definitions in its registries, not in maps', function() {
            assert.strictEqual(store.queries.get(QUERY.name), QUERY);
            assert.strictEqual(store.operations.get(OPERATION.name), OPERATION);
            assert.strictEqual(store.namedQueries, undefined);
            assert.strictEqual(store.writeOptions, undefined);
        })

        it('runs a named query filter with coerced args', async function() {
            assert.deepStrictEqual((await store.drain(QUERY.name, { type: 'GELLO', limit: '1' })).map(item$ => item$.id), ['1']);
        })

        it('throws for a named query argument that fails validation, and runs the next query', async function() {
            assert.throws(() => store.query(QUERY.name, { type: 'X' }), isInvalid('type', 'minLength'));

            assert.deepStrictEqual((await store.drain(QUERY.name, { type: 'FOOBAR' })).map(item$ => item$.id), ['3']);
        })

        it('reports a required parameter of a named query called without args', function() {
            assert.throws(() => store.query(QUERY.name), isInvalid('type', 'required'));
        })

        it('passes args through to the filter of a definition without parameters', async function() {
            store.queries.register({ name: 'unittest.byId', filter: (items, { id }) => items.filter(item$ => item$.id === id) });

            assert.deepStrictEqual((await store.drain('unittest.byId', { id: '2' })).map(item$ => item$.id), ['2']);
        })

        it('throws for a named query that does not define a filter', function() {
            store.queries.register({ name: 'unittest.queryOnly', query: {} });

            assert.throws(() => store.query('unittest.queryOnly', {}), /named query \(name=unittest.queryOnly\) does not define a filter/);
        })

        it('runs a named operation modify with its coerced request', async function() {
            const $txn = store.write();
            $txn.next({ name: OPERATION.name, key: { type: 'GELLO', id: '1' }, ts: '1000' });
            await $txn.return().value;

            assert.strictEqual(store.select({ id: '1' })[0].ts, 1000);
        })

        it('fails to commit a named operation whose request fails validation', async function() {
            const $txn = store.write();
            $txn.next({ name: OPERATION.name, key: { type: 'GELLO', id: '1' }, ts: 'someday' });

            await assert.rejects(async () => $txn.return().value, isInvalid('ts', 'isTimestamp'));
            assert.strictEqual(store.select({ id: '1' })[0].ts, undefined);
        })

        // NOTE: as for a param, a blank (null or '') required argument counts as missing
        it('fails to commit a named operation with a blank required parameter', async function() {
            const $txn = store.write();
            $txn.next({ name: OPERATION.name, key: { type: 'GELLO', id: '1' }, ts: null });

            await assert.rejects(async () => $txn.return().value, isInvalid('ts', 'required'));
        })

        it('runs a named operation modify with its request as sent without TYPES', async function() {
            const untyped = new MockStore('type', 'id');
            untyped.operations.register(OPERATION);
            await untyped.save({ type: 'GELLO', id: '1' });

            const $txn = untyped.write();
            $txn.next({ name: OPERATION.name, key: { type: 'GELLO', id: '1' }, ts: 'someday' });
            await $txn.return().value;

            assert.strictEqual(untyped.select({ id: '1' })[0].ts, 'someday');
        })

        it('fails to commit a named operation that does not define modify', async function() {
            store.operations.register({ name: 'unittest.operationOnly', operation: {} });

            const $txn = store.write();
            $txn.next({ name: 'unittest.operationOnly', key: { type: 'GELLO', id: '1' } });

            await assert.rejects(async () => $txn.return().value, /named operation \(name=unittest.operationOnly\) does not define modify/);
        })
    })
})
