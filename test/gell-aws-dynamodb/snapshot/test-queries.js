const assert = require('assert');

const runtime = require('../../../gell-runtime/mocha');

const Store = require('gell-aws-dynamodb/mock/store');

const queriesSnapshot = require('../../../gell-aws-dynamodb/snapshot/queries');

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

describe('store.named.queries', function() {
    before(runtime.beforeAll);

    beforeEach(function() {
        const store = new Store('type', 'id', this.deps);
        store.queries.registerModule(QUERIES);

        this.deps.define('store', store);
    })

    describe('api', function() {
        it('returns metadata of every registered query, sorted by name', async function() {
            const list$ = await queriesSnapshot.api({ params: {}, deps: this.deps });

            assert.deepStrictEqual(list$, [
                {
                    name: 'unittest.rank',
                    description: 'items by type, optionally with a minimum rank',
                    parameters: [
                        { name: 'type', type: 'string', optional: false },
                        { name: 'rank', type: 'number', optional: true },
                    ],
                },
                {
                    name: 'unittest.type',
                    description: 'items by type',
                    parameters: [
                        { name: 'type', type: 'string', optional: false },
                    ],
                },
            ]);
        })
    })
})
