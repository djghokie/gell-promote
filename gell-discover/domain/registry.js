const assert = require('assert');

const { State } = require('gell');

const javascript = require('gell-domain/binding/javascript');

const event = require('gell-registry/event');
const type = require('gell-registry/type');

const TYPE = "GELL#REGISTRY";

class Registry extends State {

    // __types is temporary way to expose the type modules
    __types = {}

    // __events is temporary way to expose the event modules
    __events = {}

    // __snapshots is temporary way to expose the event modules
    __snapshots = {}

    registerType(module) {
        const { TYPE, model } = module;
        const { name } = model;

        // NOTE: TYPE and name must be exposed to be registered
        if (TYPE && name) {
            this.set(name, type.materialize(model));
    
            this.__types[name] = module;
        }
    }

    registerEvent(module) {
        const { __metadata } = module;
        const { name } = __metadata;

        this.set(name, event.materialize(__metadata));

        this.__events[name] = module;
    }

    registerSnapshot(module) {
        const { __metadata } = module;
        const { name } = __metadata;

        this.set(name, event.materialize(__metadata));

        this.__snapshots[name] = module;
    }

    /**
     * WIP: register a new module
     *  -
     *      - this is needed to register events with $bus
     */
    register(module) {
        const { __metadata, model } = module;

        if (__metadata && __metadata.name) {
            if (module.action) this.registerEvent(module);
            if (module.api) this.registerSnapshot(module);

            return module;
        }

        /**
         * WIP: support legacy type definitions
         *  - no __metadata attribute
         * 
         * WIP: this should be compiling the type
         *  - inherited attributes
         *  - suitable for storing with state
         */
        if (model) this.registerType(module);
    }

}

const model = {
    class: Registry,
    attributes: {
        type: {
            type: 'string',
            default: TYPE
        },
    }
}

module.exports = {
    TYPE,
    model,
    materialize: session$ => javascript.materialize(session$, model)
}