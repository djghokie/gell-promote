const requireAll = require('require-all');

const { Registry } = require('gell-registry');

const REGEX_JS_FILES = /(.+?)\.js$/;
const REGEX_EXCLUDED_DIRS = /^\.(git)$/;

function register(module, { types, events, snapshots }) {
    const { __metadata, TYPE, model } = module;

    if (__metadata && __metadata.name) {
        if (module.action) events.register(module);
        if (module.api) snapshots.register(module);
    } else if (TYPE && model && model.name) {
        types.register(module);
    }

    return module;
}

module.exports = function discoverModules(paths=[]) {
    const registries = {
        types: new Registry(m => m.model.name),
        events: new Registry(m => m.__metadata.name),
        snapshots: new Registry(m => m.__metadata.name),
    };

    paths.forEach(path => {
        requireAll({
            dirname: path,
            filter: REGEX_JS_FILES,
            excludeDirs: REGEX_EXCLUDED_DIRS,
            recursive: true,
            resolve: module => register(module, registries)
        });
    })

    return registries;
}
