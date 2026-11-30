const assert = require('assert');

const runtime = require('../../../gell-runtime/mocha');

const Store = require('gell-aws-dynamodb/mock/store');

const operationsSnapshot = require('../../../gell-aws-dynamodb/snapshot/operations');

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

describe('store.named.operations', function() {
    before(runtime.beforeAll);

    beforeEach(function() {
        const store = new Store('type', 'id', this.deps);
        store.operations.registerModule(OPERATIONS);

        this.deps.define('store', store);
    })

    describe('api', function() {
        it('returns metadata of every registered operation, sorted by name', async function() {
            const list$ = await operationsSnapshot.api({ params: {}, deps: this.deps });

            assert.deepStrictEqual(list$, [
                { name: 'unittest.end', description: 'ends an item', parameters: [] },
                {
                    name: 'unittest.touch',
                    description: 'updates updatedTs',
                    parameters: [
                        { name: 'ts', type: 'timestamp', optional: true },
                    ],
                },
            ]);
        })
    })
})
