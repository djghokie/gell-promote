const assert = require('assert');

const runtime = require('../../../gell-runtime/mocha');

const Store = require('gell-aws-dynamodb/mock/store');

const operationSnapshot = require('../../../gell-aws-dynamodb/snapshot/operation');

const OPERATIONS = {
    touch: {
        name: 'unittest.touch',
        description: 'updates updatedTs',
        parameters: { ts: { type: 'timestamp', optional: true } },
        modify: () => {},
        operation: () => {},
    },
    end: {
        name: 'unittest.end',
        description: 'ends an item',
        modify: () => {},
        operation: () => {},
    },
}

describe('store.named.operation', function() {
    before(runtime.beforeAll);

    beforeEach(function() {
        const store = new Store('type', 'id', this.deps);
        store.operations.registerModule(OPERATIONS);

        this.deps.define('store', store);
    })

    describe('api', function() {
        it('returns operation metadata by name', async function() {
            const operation$ = await operationSnapshot.api({ params: { name: 'unittest.touch' }, deps: this.deps });

            assert.deepStrictEqual(operation$, {
                name: 'unittest.touch',
                description: 'updates updatedTs',
                parameters: [{ name: 'ts', type: 'timestamp', optional: true }],
            });
        })

        it('reports an unknown operation as 404', async function() {
            await assert.rejects(operationSnapshot.api({ params: { name: 'unittest.missing' }, deps: this.deps }), { status: 404, message: 'operation not found (name=unittest.missing)' });
        })
    })
})
