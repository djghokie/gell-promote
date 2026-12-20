const assert = require('assert');

const create = require('../../gell-workflow/action/create');
const transition = require('../../gell-workflow/action/transition');
const lookup = require('../../gell-workflow/snapshot/workflow');
const events = require('../../gell-workflow/snapshot/events');

const event = require('../../gell-workflow/domain/event');

const runtime = require('../../gell-runtime/mocha');

const bootstrap = require('./bootstrap');

const { NAMESPACE, TYPE, model } = bootstrap;
const NAMESPACED_TYPE = `${NAMESPACE}::${TYPE}`;
const NAMESPACED_EVENT_TYPE = `${NAMESPACE}::${event.TYPE}`;
const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';
const USER = { id: 'user-1', email: 'operator@example.com', firstName: 'Op', lastName: 'Erator' };

async function commit(store, f) {
    const $txn = store.write();

    const result = await f($txn);

    await $txn.return().value;

    return result;
}

function createInstance(deps=this.deps) {
    return commit(this.store, $txn => create.effect({
        context: {
            model,
            parent_: this.parent_,
            user$: USER,
            $txn
        },
        deps
    }));
}

function lookupInstance(id, params={}, deps=this.deps) {
    return lookup.effect({
        params: { id, ...params },
        context: { model },
        deps
    });
}

function transitionInstance(instance_, status) {
    return commit(this.store, $txn => transition.effect({
        params: { status },
        context: {
            workflow_: instance_,
            user$: USER,
            $txn
        },
        deps: this.deps
    }));
}

describe('gell-workflow', function() {
    before(runtime.beforeAll);
    beforeEach(bootstrap.beforeEach);

    describe('workflow.create', function() {
        it('creates an INITIATED instance of the model under the parent', async function() {
            const instance_ = await createInstance.call(this);

            const instance$ = await this.store.lookup({ type: NAMESPACED_TYPE, id: instance_.get('id') });

            assert.strictEqual(instance$.type, NAMESPACED_TYPE);
            assert.strictEqual(instance$.status, 'INITIATED');
            assert.strictEqual(instance$.parentId, this.parent_.get('id'));
        })

        it('materializes with the model without a types registry', async function() {
            const instance_ = await createInstance.call(this, this.untypedDeps);

            const instance$ = await this.store.lookup({ type: TYPE, id: instance_.get('id') });

            assert.strictEqual(instance$.type, TYPE);
            assert.strictEqual(instance$.status, 'INITIATED');
        })

        it('saves an initiated TRANSITION event under the instance', async function() {
            const instance_ = await createInstance.call(this);

            const events = await this.store.drain('session.children', { parentId: instance_.get('id'), type: NAMESPACED_EVENT_TYPE });

            assert.strictEqual(events.length, 1);

            const [event$] = events;

            assert.strictEqual(event$.eventType, 'TRANSITION');
            assert.strictEqual(event$.description, 'Initiated');
            assert.strictEqual(event$.endStatus, 'INITIATED');
            assert.deepStrictEqual(event$.initiatedBy, USER);
            assert(event$.initiatedTs);
        })

        it('saves the event without initiatedBy when no user is given', async function() {
            const instance_ = await commit(this.store, $txn => create.effect({
                context: {
                    model,
                    parent_: this.parent_,
                    $txn
                },
                deps: this.deps
            }));

            const [event$] = await this.store.drain('session.children', { parentId: instance_.get('id'), type: NAMESPACED_EVENT_TYPE });

            assert.strictEqual(event$.initiatedBy, undefined);
        })

        it('saves the event with the event model without a types registry', async function() {
            const instance_ = await createInstance.call(this, this.untypedDeps);

            const events = await this.store.drain('session.children', { parentId: instance_.get('id'), type: event.TYPE });

            assert.strictEqual(events.length, 1);
            assert.strictEqual(events[0].endStatus, 'INITIATED');
        })
    })

    describe('workflow.events', function() {
        it('returns the instance\'s events', async function() {
            const instance_ = await createInstance.call(this);

            const events$ = await events.effect({
                params: { id: instance_.get('id') },
                deps: this.deps
            });

            assert.strictEqual(events$.length, 1);
            assert.strictEqual(events$[0].description, 'Initiated');
            assert.deepStrictEqual(events$[0].initiatedBy, USER);
        })

        it('returns the events without a types registry', async function() {
            const instance_ = await createInstance.call(this, this.untypedDeps);

            const events$ = await events.effect({
                params: { id: instance_.get('id') },
                deps: this.untypedDeps
            });

            assert.strictEqual(events$.length, 1);
            assert.strictEqual(events$[0].type, event.TYPE);
        })

        it('returns nothing for an unknown instance', async function() {
            const events$ = await events.effect({
                params: { id: UNKNOWN_ID },
                deps: this.deps
            });

            assert.deepStrictEqual(events$, []);
        })
    })

    describe('workflow.lookup', function() {
        it('returns the stored instance', async function() {
            const instance_ = await createInstance.call(this);

            const instance$ = await lookupInstance.call(this, instance_.get('id'));

            assert.strictEqual(instance$.id, instance_.get('id'));
            assert.strictEqual(instance$.type, NAMESPACED_TYPE);
        })

        it('returns nothing for an unknown instance', async function() {
            const instance$ = await lookupInstance.call(this, UNKNOWN_ID);

            assert.strictEqual(instance$, undefined);
        })

        it('answers an unknown instance with 404 when failIfNotFound', async function() {
            await assert.rejects(
                lookupInstance.call(this, UNKNOWN_ID, { failIfNotFound: true }),
                e => e.status === 404 && /workflow instance not found/.test(e.message)
            );
        })

        it('materializes the instance', async function() {
            const created_ = await createInstance.call(this);

            const instance_ = await lookupInstance.call(this, created_.get('id'), { materialize: true });

            assert.strictEqual(instance_.get('id'), created_.get('id'));
            assert.strictEqual(instance_.get('status'), 'INITIATED');
        })

        it('materializes with the model without a types registry', async function() {
            const created_ = await createInstance.call(this, this.untypedDeps);

            const instance_ = await lookupInstance.call(this, created_.get('id'), { materialize: true }, this.untypedDeps);

            assert.strictEqual(instance_.get('id'), created_.get('id'));
            assert.strictEqual(instance_.get('type'), TYPE);
        })
    })

    describe('workflow.transition', function() {
        it('transitions the instance to the status', async function() {
            const created_ = await createInstance.call(this);

            const instance_ = await transitionInstance.call(this, created_, 'TERMINATED');

            assert.strictEqual(instance_.get('status'), 'TERMINATED');

            const instance$ = await this.store.lookup({ type: NAMESPACED_TYPE, id: created_.get('id') });

            assert.strictEqual(instance$.status, 'TERMINATED');
        })

        it('saves a TRANSITION event after the initiated event', async function() {
            const created_ = await createInstance.call(this);

            await transitionInstance.call(this, created_, 'TERMINATED');

            const events$ = await events.effect({
                params: { id: created_.get('id') },
                deps: this.deps
            });

            assert.deepStrictEqual(events$.map(e$ => e$.description), ['Initiated', 'Terminated']);

            const [, terminated$] = events$;

            assert.strictEqual(terminated$.eventType, 'TRANSITION');
            assert.strictEqual(terminated$.initialStatus, 'INITIATED');
            assert.strictEqual(terminated$.endStatus, 'TERMINATED');
            assert.deepStrictEqual(terminated$.initiatedBy, USER);
        })

        it('answers a transition to the current status with 409', async function() {
            const created_ = await createInstance.call(this);

            await assert.rejects(
                transitionInstance.call(this, created_, 'INITIATED'),
                e => e.status === 409 && /already INITIATED/.test(e.message)
            );

            const events$ = await events.effect({
                params: { id: created_.get('id') },
                deps: this.deps
            });

            assert.strictEqual(events$.length, 1);
        })
    })
})
