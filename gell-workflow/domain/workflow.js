const session = require('gell-session/domain/session');
const javascript = require('gell-domain/binding/javascript');

const TYPE = "GELL#WORKFLOW";

const model = {
    extends: [session.model],
    attributes: {
        type: {
            type: 'string',
            default: TYPE
        },
        timeZone: {
            type: 'string',
            editable: true,
            description: 'IANA time zone the TENANT operates in (e.g. America/New_York); requests may override it'
        },
    }
}

module.exports = {
    model,

    materialize: session$ => javascript.materialize(session$, model)
}