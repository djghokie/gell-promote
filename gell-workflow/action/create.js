const javascript = require('gell-domain/binding/javascript');

const event = require('../domain/event');

const INITIATED = 'INITIATED';

exports.__metadata = {
    name: 'workflow.create',
    description: 'creates a workflow instance of a model under a parent',
    triggers: {
        effect: {
            context: {
                model: 'object',
                parent_: 'complex',
                user$: {
                    type: 'object',
                    optional: true
                },
            },
            transaction: 'JOIN'
        },
    }
}

exports.effect = async function({ context={}, deps }) {
    const { logger } = deps.resolve('logger');
    const types = deps.resolveSingle({ name: 'types', optional: true });

    logger.info('executing effect (name="workflow.create")');

    const { model, parent_, user$, $txn } = context;

    const instance$ = {
        parentId: parent_.get('id'),
        status: INITIATED,
    };

    const instance_ = types ? types.instance(model.name, instance$) : javascript.materialize(instance$, model);

    const event$ = {
        parentId: instance_.get('id'),
        eventType: 'TRANSITION',
        description: 'Initiated',
        endStatus: INITIATED,
        initiatedBy: user$
    };

    const event_ = types ? types.instance(event.TYPE, event$) : event.materialize(event$);

    $txn.next({ operation: 'put', item: instance_ });
    $txn.next({ operation: 'put', item: event_ });

    return instance_;
}
