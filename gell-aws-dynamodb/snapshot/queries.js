exports.__metadata = {
    name: 'store.named.queries',
    description: 'returns all registered named queries',
    triggers: {
        api: {
            params: {}
        }
    }
}

function doList(deps) {
    const { store } = deps.resolve('store');

    const registry_ = store.queries;

    return Array.from(registry_.names())
        .map(name => registry_.describe(name))
        .sort((a, b) => a.name.localeCompare(b.name))
        ;
}

exports.api = async function({ params={}, deps }) {
    const { logger } = deps.resolve('logger');

    logger.info('executing api (name="store.named.queries")');

    return doList(deps);
}
