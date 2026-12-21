const assert = require('assert');

const discover = require('../../gell-discover/node');

const event = require('./modules/event');
const snapshot = require('./modules/snapshot');
const type = require('./modules/type');

const PATH_TEST_MODULES = `${__dirname}/modules`;
const PATH_EXTRA_MODULES = `${__dirname}/modules-extra`;

describe('module discovery', function() {

    it('no paths', function() {
        const { types, events, snapshots } = discover();

        assert.deepStrictEqual(types.snapshot(), {});
        assert.deepStrictEqual(events.snapshot(), {});
        assert.deepStrictEqual(snapshots.snapshot(), {});
    })

    describe('test modules', function() {
        let registries;

        beforeEach(function() {
            registries = discover([PATH_TEST_MODULES]);
        })

        it('registers action modules as events', function() {
            const { events } = registries;

            assert.strictEqual(events.get('unittest.event'), event);
            assert.deepStrictEqual(Array.from(events.names()), ['unittest.event']);
        })

        it('registers api modules as snapshots', function() {
            const { events, snapshots } = registries;

            assert.strictEqual(snapshots.get('unittest.snapshot'), snapshot);
            assert.deepStrictEqual(Array.from(snapshots.names()), ['unittest.snapshot']);
            assert.strictEqual(events.get('unittest.snapshot'), undefined);
        })

        it('registers type modules by model name', function() {
            const { types } = registries;

            assert.strictEqual(types.get('UNITTEST#TYPE'), type);
            assert.deepStrictEqual(Array.from(types.names()), ['UNITTEST#TYPE']);
        })
    })

    describe('other modules', function() {
        let registries;

        beforeEach(function() {
            registries = discover([PATH_EXTRA_MODULES]);
        })

        it('registers a module with action and api as an event and a snapshot', function() {
            const { events, snapshots } = registries;

            assert.deepStrictEqual(Array.from(events.names()), ['unittest.both']);
            assert.deepStrictEqual(Array.from(snapshots.names()), ['unittest.both']);
        })

        it('skips effect-only modules, unnamed metadata, untyped and nameless types, and helpers', function() {
            const { types } = registries;

            assert.deepStrictEqual(Array.from(types.names()), []);
        })
    })

    it('lists a module discovered twice once', function() {
        const { events } = discover([PATH_TEST_MODULES, PATH_TEST_MODULES]);

        assert.deepStrictEqual(Array.from(events.names()), ['unittest.event']);
    })
})
