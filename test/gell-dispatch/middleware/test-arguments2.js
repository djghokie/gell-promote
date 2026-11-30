const assert = require('assert');
const _ = require('lodash');

const runtime = require('../../../gell-runtime/mocha');

const { compile } = require('gell-domain/type/compiler');

const middleware = require('../../../gell-dispatch/middleware/arguments')(compile());

describe('arguments middleware', function() {
    let __invocationSpec, params, event;

    before(runtime.beforeAll);

    beforeEach(function() {
        __invocationSpec = {
            route: 'foo',
            triggerSpec: {
                params: {
                    name: 'string'
                },
            }
        }
    
        params = {
        }

        event = {
            params,
            __invocationSpec,
            deps: this.deps
        }
    })

    describe('required string parameter', function() {
        beforeEach(function() {
        })
    
        it('does not throw if provided', function() {
            params.name = 'gello!';

            middleware(event, z => {})
        })

        it('throws if missing', function() {
            const expectedError = new Error('name is required');
            expectedError.name = 'ParameterValidationError';

            assert.throws(z => middleware(event, z => {}), expectedError);
        })
    })
})