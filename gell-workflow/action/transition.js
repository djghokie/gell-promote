const update = require('gell-session/event/update');

const event = require('../domain/event');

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
                workflow_: 'state',
                user$: {
                    type: 'object',
                    optional: true
                },
            }
        },
    }
}

function describe(status) {
    return status.charAt(0) + status.slice(1).toLowerCase();
}

function conflict(workflow_, status) {
    const { type, id } = workflow_.snapshotPartial(['type', 'id']);

    return Object.assign(new Error(`workflow instance already ${status} (type=${type}; id=${id})`), { status: 409 });
}

exports.effect = async function({ params={}, context={}, deps }) {
    const { logger } = deps.resolve('logger');
    const types = deps.resolveSingle({ name: 'types', optional: true });

    logger.info('executing effect (name="workflow.transition")');

    const { status } = params;
    const { workflow_, user$, $txn } = context;

    const initialStatus = workflow_.get('status');

    if (initialStatus === status) throw conflict(workflow_, status);

    const event$ = {
        parentId: workflow_.get('id'),
        eventType: 'TRANSITION',
        description: describe(status),
        initialStatus,
        endStatus: status,
        initiatedBy: user$
    };

    const event_ = types ? types.instance(event.TYPE, event$) : event.materialize(event$);

    const updated_ = await update.effect({
        params: { attribute: 'status', value: status },
        context: { session_: workflow_, $txn },
        deps
    });

    $txn.next({ operation: 'put', item: event_ });

    return updated_;
}
