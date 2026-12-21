const { Registry } = require('gell-registry');

module.exports = function discoverModules(paths=[], require) {
    return {
        types: new Registry(m => m.model.name),
        events: new Registry(m => m.__metadata.name),
        snapshots: new Registry(m => m.__metadata.name),
    };
}
