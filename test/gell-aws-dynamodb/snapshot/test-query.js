const assert = require('assert');

const runtime = require('../../../gell-runtime/mocha');

const Store = require('gell-aws-dynamodb/mock/store');

const querySnapshot = require('../../../gell-aws-dynamodb/snapshot/query');

const QUERIES = {
    byType: {
        name: 'unittest.type',
        description: 'items by type',
        parameters: { type: 'string' },
        filter: (items, { type }) => items.filter(i$ => i$.type === type),
        query: () => {},
    },
    byRank: {
        name: 'unittest.rank',
        description: 'items by type, optionally with a minimum rank',
        parameters: { type: 'string', rank: { type: 'number', optional: true } },
        filter: (items, { type, rank }) => items.filter(i$ => i$.type === type && (rank === undefined || i$.rank >= rank)),
        query: () => {},
    },
}

describe('store.named.query', function() {
    before(runtime.beforeAll);

    beforeEach(function() {
        const store = new Store('type', 'id', this.deps);
        store.queries.registerModule(QUERIES);

        this.deps.define('store', store);
    })

    describe('api', function() {
        it('returns query metadata by name', async function() {
            const query$ = await querySnapshot.api({ params: { name: 'unittest.type' }, deps: this.deps });

            assert.deepStrictEqual(query$, {
                name: 'unittest.type',
                description: 'items by type',
                parameters: [{ name: 'type', type: 'string', optional: false }],
            });
        })

        it('reports an unknown query as 404', async function() {
            await assert.rejects(querySnapshot.api({ params: { name: 'unittest.missing' }, deps: this.deps }), { status: 404, message: 'query not found (name=unittest.missing)' });
        })
    })
})
