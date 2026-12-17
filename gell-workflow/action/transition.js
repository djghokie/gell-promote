const update = require('gell-session/event/update');

exports.__metadata = {
    name: 'workflow.transition',
    description: 'transition the workflow instance from one status to another',
    triggers: {
        effect: {
            params: {
                status: {
                    type: 'string',
                    description: 'the status to transition to'
                }
            },
            context: {
                workflow_: 'state'
            }
        },
    }
}

function conflict(workflow_, status) {
    const { type, id } = workflow_.snapshotPartial(['type', 'id']);

    return Object.assign(new Error(`workflow instance already ${status} (type=${type}; id=${id})`), { status: 409 });
}

exports.effect = async function({ params={}, context={}, deps }) {
    const { logger } = deps.resolve('logger');

    logger.info('executing effect (name="workflow.transition")');

    const { status } = params;
    const { workflow_, $txn } = context;

    if (workflow_.get('status') === status) throw conflict(workflow_, status);

    return update.effect({
        params: { attribute: 'status', value: status },
        context: { session_: workflow_, $txn },
        deps
    });
}
