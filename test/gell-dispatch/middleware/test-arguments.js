const assert = require('assert');

const { compile } = require('gell-domain/type/compiler');

const argumentsMiddleware = require('../../../gell-dispatch/middleware/arguments');

const lower = { name: 'lower', extends: 'string', rules: {}, default: [], coerce: val => typeof val === 'string' ? val.trim().toLowerCase() : val };

const middleware = argumentsMiddleware(compile([lower]));

const logger = { info: () => {} };
const deps = { resolveSingle: () => logger };

function dispatch(params, values) {
    let received;

    const event = { params: values, deps, __invocationSpec: { route: 'test.event#action', triggerSpec: { params } } };

    middleware(event, e => { received = e; });

    return received;
}

describe('gell-dispatch arguments middleware (promoted)', function() {
    it('hands the handler its params coerced by their types', function() {
        const { params } = dispatch({ count: 'number', active: 'boolean', code: 'lower' }, { count: '2', active: 'true', code: ' ABC ' });

        assert.deepStrictEqual(params, { count: 2, active: true, code: 'abc' });
    })

    it('passes undeclared params as sent', function() {
        const { params } = dispatch({ count: 'number' }, { count: '2', extra: '3' });

        assert.deepStrictEqual(params, { count: 2, extra: '3' });
    })

    it('leaves an omitted optional param out', function() {
        const { params } = dispatch({ count: { type: 'number', optional: true } }, {});

        assert.deepStrictEqual(params, {});
    })

    it('leaves the caller\'s params object unchanged', function() {
        const values = { count: '2' };

        dispatch({ count: 'number' }, values);

        assert.deepStrictEqual(values, { count: '2' });
    })

    it('throws one 400 listing every failure', function() {
        assert.throws(() => dispatch({ count: 'number', name: 'string' }, { count: 'x' }), e => {
            assert.strictEqual(e.name, 'ParameterValidationError');
            assert.strictEqual(e.status, 400);
            assert.deepStrictEqual(e.errors.map(({ parameter, rule }) => [parameter, rule]), [['count', 'isNumber'], ['name', 'required']]);
            return true;
        });
    })

    it('passes an event without invocation metadata through unchanged', function() {
        const event = { params: { count: '2' }, deps };
        let received;

        middleware(event, e => { received = e; });

        assert.strictEqual(received, event);
    })
})
