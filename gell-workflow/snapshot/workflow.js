const javascript = require('gell-domain/binding/javascript');

exports.__metadata = {
    name: 'workflow.lookup',
    description: 'retreives a workflow instance by model and id',
    triggers: {
        effect: {
            params: {
                id: 'uuid',
                failIfNotFound: {
                    type: 'boolean',
                    optional: true
                },
                materialize: {
                    type: 'boolean',
                    optional: true
                }
            },
            context: {
                model: 'object'
            }
        },
    }
}

async function doLookup(model, id, failIfNotFound, materialize, deps) {
    const store = deps.resolveSingle('store');
    const types = deps.resolveSingle({ name: 'types', optional: true });

    const TYPE = model.name;
    const type = types ? types.name(TYPE) : TYPE;

    const instance$ = await store.lookup({ type, id });

    if (instance$) {
        if (materialize) return types ? types.instance(TYPE, instance$) : javascript.materialize(instance$, model);

        return instance$;
    }

    if (failIfNotFound) throw Object.assign(new Error(`workflow instance not found (type=${TYPE}; id=${id})`), { status: 404 });
}

exports.effect = async function({ params={}, context={}, deps }) {
    const { logger } = deps.resolve('logger');

    logger.info('executing effect (name="workflow.lookup")');

    const { id, failIfNotFound=false, materialize=false } = params;
    const { model } = context;

    return doLookup(model, id, failIfNotFound, materialize, deps);
}
