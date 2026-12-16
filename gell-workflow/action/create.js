const javascript = require('gell-domain/binding/javascript');

const INITIATED = 'INITIATED';

exports.__metadata = {
    name: 'workflow.create',
    description: 'creates a workflow instance of a model under a parent',
    triggers: {
        effect: {
            context: {
                model: 'object',
                parent_: 'complex',
            },
            transaction: 'JOIN'
        },
    }
}

exports.effect = async function({ context={}, deps }) {
    const { logger } = deps.resolve('logger');
    const types = deps.resolveSingle({ name: 'types', optional: true });

    logger.info('executing effect (name="workflow.create")');

    const { model, parent_, $txn } = context;

    const instance$ = {
        parentId: parent_.get('id'),
        status: INITIATED,
    };

    const instance_ = types ? types.instance(model.name, instance$) : javascript.materialize(instance$, model);

    $txn.next({ operation: 'put', item: instance_ });

    return instance_;
}
