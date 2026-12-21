const tenant = require('gell-namespace/domain/tenant');
const javascript = require('gell-domain/binding/javascript');

const model = {
    ...tenant.model,
    attributes: {
        ...tenant.model.attributes,
        timeZone: {
            type: 'string',
            editable: true,
            description: 'IANA time zone the TENANT operates in (e.g. America/New_York)'
        },
    },
};

module.exports = {
    TYPE: tenant.TYPE,
    model,
    materialize: tenant$ => javascript.materialize(tenant$, model),
};
