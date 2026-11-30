const assert = require('assert');

exports.__metadata = {
    name: 'store.named.query',
    description: 'describes a registered named query',
    triggers: {
        api: {
            params: { name: 'string' }
        }
    }
}

function doDescribe(name, deps) {
    const { store } = deps.resolve('store');

    return store.queries.describe(name);
}

exports.api = async function({ params={}, deps }) {
    const { logger } = deps.resolve('logger');

    const { name } = params;

    logger.info(`executing api (name="store.named.query"; query=${name})`);

    const query$ = doDescribe(name, deps);

    if (!query$) throw Object.assign(new Error(`query not found (name=${name})`), { status: 404 });

    return query$;
}
