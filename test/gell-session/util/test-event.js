const assert = require('assert');
const _ = require('lodash');

const runtime = require('../../../gell-runtime/mocha');
const session = require('gell-session/domain/session');
const javascript = require('gell-domain/binding/javascript');

const MockStore = require('gell-aws-dynamodb/mock/store');
const sessionOperations = require('gell-session/dynamodb/operations');

const { createInitiate, createUpdate } = require('gell-session/util/event');
const { Types } = require('../../../gell-discover/domain/types');

const TYPE = "TEST";

const base = {
    extends: [session.model],
    attributes: {
        label: {
            type: 'string',
            editable: true
        },
        code: 'string'
    }
}

const model = {
    extends: [base],
    parent: Object.assign({}, session, { TYPE: 'TEST#PARENT' }),
    attributes: {
        type: {
            type: 'string',
            default: TYPE
        },
        title: {
            type: 'string',
            editable: true
        },
        message: {
            type: 'string',
            default: 'gello!'
        }
    }
}

const type = {
    TYPE,
    model,
    materialize: session$ => javascript.materialize(session$, model)
}

describe('event generation utility', function() {
    let store;

    before(runtime.beforeAll);

    beforeEach(function() {
        store = new MockStore('id', undefined, this.deps);
	    store.operations.registerModule(sessionOperations);  // NOTE: named operation not working for some reaons

        this.deps.define('store', store);
    })

    describe('initiate', function() {
        let initiate, parent_;

        beforeEach(async function() {
            const parentType = Object.assign({}, session, { TYPE: 'TEST#PARENT' });

            parent_ = parentType.materialize();
            await store.save(parent_);

            initiate = createInitiate({}, type, parentType);
        })
    
        describe('namespaced type', function() {
            let deps;

            beforeEach(function() {
                const types = new Types();
                types.register(TYPE, model, 'APPLICATION');
                types.set('namespace', 'UNITTEST:ADMIN', 'APPLICATION');

                deps = this.deps.branch({ types });
            })

            it('action namespaces type through types registry', async function() {
                const session_ = await initiate.action({
                    params: { parentId: parent_.id },
                    deps
                });

                assert.strictEqual(session_.get('type'), 'UNITTEST:ADMIN::TEST');
            })

            it('action ignores type parameter', async function() {
                const session_ = await initiate.action({
                    params: { parentId: parent_.id, type: 'OTHER' },
                    deps
                });

                assert.strictEqual(session_.get('type'), 'UNITTEST:ADMIN::TEST');
            })

            it('effect namespaceId overrides registered namespace', async function() {
                const session_ = await initiate.effect({
                    context: { parent_, namespaceId: 'UNITTEST:OTHER' },
                    deps
                });

                assert.strictEqual(session_.get('type'), 'UNITTEST:OTHER::TEST');
            })
        })
    })

    describe('update', function() {
        let update;

        beforeEach(function() {
            update = createUpdate({}, type);
        })

        it('namespaced type', async function() {
            const types_ = new Types();
            types_.register(type.TYPE, type.model, 'NS');
            types_.set('namespace', 'SPACE', 'NS');

            this.deps.define('types', types_);

            const namespaced_ = type.materialize({ id: '456', title: 'gello' });
            namespaced_.set('type', `SPACE::${type.TYPE}`);
            await store.save(namespaced_);

            const $txn = store.write();

            const updated_ = await update.action({
                params: { id: '456', attribute: 'title', value: 'world!' },
                context: { $txn },
                deps: this.deps
            });

            await $txn.return().value;

            assert.strictEqual(updated_.snapshot().title, 'world!');
            assert.strictEqual((await store.lookup({ type: `SPACE::${type.TYPE}`, id: '456' })).title, 'world!');
        })
    })
})
