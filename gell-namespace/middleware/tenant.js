const assert = require('assert');
const _ = require('lodash');

const lookup = require('gell-namespace/tenant/snapshot/tenant');

const tenant = require('../domain/tenant');

module.exports = function(tenantIdOf, key='tenant_') {
    assert(_.isFunction(tenantIdOf), 'tenantIdOf is required');
    assert(_.isString(key) && key.length > 0, 'key is required');

    return async function(event, resume) {
        const { caller, context, deps, __invocationSpec } = event;

        const declared = _.get(__invocationSpec, ['triggerSpec', 'context', key]);

        if (!declared || context[key] !== undefined) return resume(event);

        const tenantId = tenantIdOf(caller);

        if (!tenantId) return resume(event);

        assert(_.isString(tenantId), 'TENANT id must be a string');

        const tenant$ = await lookup.effect({ params: { id: tenantId }, deps });

        context[key] = tenant.materialize(tenant$);

        return resume(event);
    }
}
