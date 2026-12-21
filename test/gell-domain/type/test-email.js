const assert = require('assert');

const { compile } = require('gell-domain/type/compiler');
const { validate } = require('gell-domain/type/javascript');

const string = require('../../../gell-domain/type/standard/string');
const email = require('../../../gell-domain/type/standard/email');

describe('gell-domain email type (promoted)', function() {
    const TYPES = compile([string, email]);
    const check = (val, rules={}) => validate({ val }, { val: { type: 'email', validate: rules } }, TYPES, true).map(({ rule }) => rule);

    it('coerce trims and lowercases a string', function() {
        assert.strictEqual(email.coerce(' Dee.Driver@Example.com '), 'dee.driver@example.com');
    })

    it('coerce leaves a value that is not a string alone', function() {
        assert.strictEqual(email.coerce(undefined), undefined);
        assert.strictEqual(email.coerce(42), 42);
    })

    it('rejects a value that is not an email address', function() {
        assert.deepStrictEqual(check('not-an-email'), ['isEmail']);
        assert.deepStrictEqual(check('dee.driver@example.com'), []);
    })

    it('extends string, so it has the isNotEmpty rule', function() {
        const compiled = TYPES.find(type => type.name === 'email');

        assert.ok('isNotEmpty' in compiled.rules);
    })
})
