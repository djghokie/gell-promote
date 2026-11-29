const assert = require('assert');

const ErrorState = require('../error');
const { compileParams } = require('gell-domain/event/compiler');
const { validate } = require('gell-domain/type/javascript');

/**
 * NOTE: declarative param validation for the published gell-dispatch bus; replaces gell-dispatch/middleware/arguments
 * in a bus's middleware (the bus, attributes and roles middleware come from the gell-dispatch package)
 *
 * WIP: promote into the gell-dispatch package
 */

// NOTE: validation failures are the caller's fault, so the API answers them with 400 (gell-http/next/api uses e.status)
const STATUS = 400;

function doValidate(event, resume, TYPES) {
    const { params: values, __invocationSpec, deps } = event;

    if (!__invocationSpec) return resume(event);

    const { route, triggerSpec } = __invocationSpec;
    const params = compileParams(triggerSpec.params);

    // NOTE: gell-domain names a failure's property; the middleware reports it as the parameter
    const errors = validate(values || {}, params, TYPES, true).map(({ property, ...failure }) => ({ parameter: property, ...failure }));

    if (errors.length) {
        const logger = deps.resolveSingle('logger');

        errors.forEach(({ parameter, rule }) => logger.info(`parameter validation failed (route="${route}"; parameter="${parameter}"; rule="${rule}")`));

        const e = new ErrorState();
        e.set('name', 'ParameterValidationError');
        e.set('status', STATUS);
        e.set('route', route);
        e.set('errors', errors);
        e.set('message', errors.map(({ message }) => message).join('; '));

        e.throw();
    }

    return resume(event);
}

/**
 * gell-dispatch middleware that validates event invocation parameters against the event metadata
 *  - the params are validated with gell-domain/type/javascript validate (it defines what a param spec can declare:
 *    rules, messages, items, a validate function), against the types it is given (the application's compiled
 *    types, e.g. gell-domain/type/compiler compile([...appTypes]))
 *  - collects every failure of the call, then throws one ParameterValidationError (status 400) whose message joins
 *    the readable messages with '; ', and whose errors lists the failures ({ parameter, rule, message })
 *  - a mistake in the metadata (e.g. a rule the type does not define) is a bug, not a validation failure: its
 *    AssertionError propagates (500)
 *
 * WIP: errors stays server-side (logs, tests, direct callers); per-field form errors need gell-http (or a wrapper)
 * and bh-react useAction to pass errors through to the browser
 */
module.exports = function(types) {
    assert(types, 'compiled types is required');

    return (event, resume) => doValidate(event, resume, types);
}
