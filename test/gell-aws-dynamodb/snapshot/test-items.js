const assert = require('assert');

const runtime = require('gell-runtime/mocha');

const activityQueries = require('gell-session/dynamodb/activity/queries');

const { compile } = require('gell-domain/type/compiler');

const session = require('gell-session/domain/session');

const Store = require('../../../gell-aws-dynamodb/mock/store');
const { Types } = require('../../../gell-discover/domain/types');

const itemsSnapshot = require('../../../gell-aws-dynamodb/snapshot/items');

const TYPE = 'UNITTEST#NOTE';

const model = {
    name: TYPE,
    extends: [session.model],
    attributes: {
        type: {
            type: 'string',
            default: TYPE
        },
        title: 'string',
    }
}

describe('store.items', function() {
    before(runtime.beforeAll);

    beforeEach(async function() {
        const store = new Store('type', 'id', this.deps);
        store.queries.registerModule(activityQueries);

        const types = new Types();
        types.register(TYPE, model, 'TENANT');
        types.set('namespace', 'UNITTEST', 'TENANT');

        await store.save(types.instance(TYPE, { id: 'note-1' }));
        await store.save(types.instance(TYPE, { id: 'note-2' }));
        await store.save({ type: `OTHER::${TYPE}`, id: 'note-3' });

        this.deps.define('store', store);
        this.deps.define('types', types);
        this.deps.define('TYPES', compile());
    })

    describe('api', function() {
        it('returns the items of a TYPE in its registered namespace', async function() {
            const items$ = await itemsSnapshot.api({ params: { name: TYPE }, deps: this.deps });

            assert.deepStrictEqual(items$.map(i$ => i$.id).sort(), ['note-1', 'note-2']);
        })
    })
})
