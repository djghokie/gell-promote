const { describeDefinition } = require('gell-metadata/describe');

exports.__metadata = {
    name: 'store.named.operation',
    description: 'describes a registered named operation',
    triggers: {
        api: {
            params: { name: 'string' }
        }
    }
}

function doDescribe(name, deps) {
    const { store } = deps.resolve('store');

    return describeDefinition(store.operations.get(name));
}

exports.api = async function({ params={}, deps }) {
    const { logger } = deps.resolve('logger');

    const { name } = params;

    logger.info(`executing api (name="store.named.operation"; operation=${name})`);

    const operation$ = doDescribe(name, deps);

    if (!operation$) throw Object.assign(new Error(`operation not found (name=${name})`), { status: 404 });

    return operation$;
}
