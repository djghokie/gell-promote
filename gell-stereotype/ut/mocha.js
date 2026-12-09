const { Stereotypes } = require('../domain/stereotypes');

exports.beforeEach = function() {
    this.stereotypes = new Stereotypes();

    this.deps.define('stereotypes', this.stereotypes)
    /*
    this.registerType = function(typeModule, namespace) {
        assert(typeModule.TYPE);

        this.types.register(typeModule.TYPE, typeModule.model, namespace);
    }

    this.registerAction = function(def) {
        assert(def.__metadata.name);

        this.events[def.__metadata.name] = def;
    }

    this.registerSnapshot = function(def) {
        assert(def.__metadata.name);

        this.snapshots[def.__metadata.name] = def;
    }

    this.discover = function(...paths) {
        const { events, snapshots } = discover(paths);

        Object.assign(this.events, events.snapshot());
        Object.assign(this.snapshots, snapshots.snapshot());
    }

    this.action = function(arg) {
        const trigger = _.isString(arg) ? { route: arg } : { ...arg };

        // NOTE: most tests will branch dependencies in beforeEach
        if (!trigger.deps) trigger.deps = this.deps;

        const $bus = this.deps.resolveSingle('$actions');

        return $bus.next(trigger).value;
    }

    this.snapshot = function(arg) {
        const trigger = _.isString(arg) ? { route: arg } : { ...arg };

        // NOTE: most tests will branch dependencies in beforeEach
        if (!trigger.deps) trigger.deps = this.deps;

        const $bus = this.deps.resolveSingle('$snapshots');

        return $bus.next(trigger).value;
    }
        */
}
