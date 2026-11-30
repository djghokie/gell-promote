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
        .map(name => registry_.describe(name))
        .sort((a, b) => a.name.localeCompare(b.name))
        ;
}

exports.api = async function({ params={}, deps }) {
    const { logger } = deps.resolve('logger');

    logger.info('executing api (name="store.named.operations")');

    return doList(deps);
}
