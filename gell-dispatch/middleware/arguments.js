const assert = require('assert');

const { compileParams } = require('gell-domain/event/compiler');
const { validate } = require('gell-domain/type/javascript');

const { error } = require('gell-dispatch/util/error');

const STATUS = 400;

function doValidate(event, resume, TYPES) {
    const { params: values, __invocationSpec, deps } = event;

    if (!__invocationSpec) return resume(event);

    const { route, triggerSpec } = __invocationSpec;
    const params = compileParams(triggerSpec.params);

    const errors = validate(values || {}, params, TYPES, true).map(({ property, ...failure }) => ({ parameter: property, ...failure }));

    if (errors.length) {
        const logger = deps.resolveSingle('logger');

        errors.forEach(({ parameter, rule }) => logger.info(`parameter validation failed (route="${route}"; parameter="${parameter}"; rule="${rule}")`));

        throw error('ParameterValidationError', '%s', { status: STATUS, route, errors }, errors.map(({ message }) => message).join('; '));
    }

    if (values === undefined) return resume(event);

    return resume({ ...event, params: validate(values, params, TYPES) });
}

module.exports = function(types) {
    assert(types, 'compiled types is required');

    return (event, resume) => doValidate(event, resume, types);
}
