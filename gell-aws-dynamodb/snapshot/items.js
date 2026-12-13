exports.__metadata = {
    name: 'store.items',
    description: 'returns all items of a registered domain TYPE',
    triggers: {
        api: {
            params: {
                name: 'string',
                namespace: { type: 'string', optional: true }
            }
        }
    }
}

async function fetchItems(name, namespace, deps) {
    const { store, types } = deps.resolve('store', 'types');

    // NOTE: gell-http's api wrapper answers an error's status; an unknown TYPE is the caller's mistake (404), not a 500
    if (!types.get(name)) throw Object.assign(new Error(`type not found (name=${name})`), { status: 404 });

    const type = types.name(name, namespace);

    return store.drain('sessions.activity.type', { type });
}

exports.api = async function({ params={}, deps }) {
    const { logger } = deps.resolve('logger');

    logger.info(`executing api (name="store.items"; type=${params.name})`);

    const { name, namespace } = params;

    return fetchItems(name, namespace, deps);
}
