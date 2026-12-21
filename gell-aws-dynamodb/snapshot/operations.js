const { describeDefinition } = require('gell-metadata/describe');

exports.__metadata = {
    name: 'store.named.operations',
    description: 'returns all registered named operations',
    triggers: {
        api: {
            params: {}
        }
    }
}

function doList(deps) {
    const { store } = deps.resolve('store');

    const registry_ = store.operations;

    return Array.from(registry_.names())
        .map(name => describeDefinition(registry_.get(name)))
        .sort((a, b) => a.name.localeCompare(b.name))
        ;
}

exports.api = async function({ params={}, deps }) {
    const { logger } = deps.resolve('logger');

    logger.info('executing api (name="store.named.operations")');

    return doList(deps);
}
