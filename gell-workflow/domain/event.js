const session = require('gell-session/domain/session');
const javascript = require('gell-domain/binding/javascript');

const TYPE = "WORKFLOW#EVENT";

const model = {
    name: TYPE,
    extends: [session.model],
    attributes: {
        type: {
            type: 'string',
            default: TYPE
        },
        eventType: {
            type: 'string',
            enum: ['TRANSITION', 'COMMENT', 'NOTIFICATION', 'ACTIVITY']
        },
        description: {
            type: 'string',
            description: 'displayable text describing this event',
            validate: {
                maxLength: 100
            }
        },
        reason: {
            type: 'string',
            description: 'reason for invoking this workflow event; usually application defined',
            validate: {
                maxLength: 100
            }
        },
        initialStatus: {
            type: 'string',
            description: 'status of the target workflow when this event was initiated'
        },
        endStatus: {
            type: 'string',
            description: 'status of the target workflow when this event was completed'
        },
        initiatedBy: {
            type: 'complex',
            description: 'project of USER initating the event'
        },
        notes: {
            type: 'text',
            validate: {
                maxLength: 1000
            },
        }
    }
}

module.exports = {
    TYPE,
    model,
    materialize: session$ => javascript.materialize(session$, model)
}
