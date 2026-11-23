const javascript = require('gell-domain/binding/javascript');

const namespace = require('./namespace');
const ecosystem = require('./ecosystem');

const TYPE = 'NAMESPACE#TENANT';

const model = {
    name: TYPE,
    extends: [namespace.model],
    parent: ecosystem,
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
    TYPE,
    model,
    materialize: session$ => javascript.materialize(session$, model)
}
