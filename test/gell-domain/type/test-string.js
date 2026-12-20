const assert = require('assert');

const { compile } = require('gell-domain/type/compiler');
const { validate } = require('gell-domain/type/javascript');
const { default: standardString } = require('gell-domain/type/standard/string');

const string = require('../../../gell-domain/type/standard/string');

describe('gell-domain string type (promoted)', function() {
    const TYPES = compile([string]);
    const check = (val, rules) => validate({ val }, { val: { type: 'string', validate: rules } }, TYPES, true).map(({ rule, message }) => [rule, message]);

    it('keeps the standard string rules', function() {
        assert.deepStrictEqual(check(42, {}), [['isString', 'val must be a string']]);
        assert.deepStrictEqual(check('abcd', { maxLength: 3 }), [['maxLength', 'val must be at most 3 characters']]);
    })

    it('isNotEmpty rejects a whitespace-only string', function() {
        assert.deepStrictEqual(check('   ', { isNotEmpty: true }), [['isNotEmpty', 'val must not be blank']]);
        assert.deepStrictEqual(check(' a ', { isNotEmpty: true }), []);
    })

    it('isNotEmpty applies only when a param declares it', function() {
        assert.deepStrictEqual(check('   ', {}), []);
        assert.deepStrictEqual(check('   ', { isNotEmpty: false }), []);
    })

    it('types that extend string get isNotEmpty', function() {
        const TYPES = compile([string, { name: 'code', extends: 'string', rules: {}, default: [] }]);
        const failures = validate({ val: '  ' }, { val: { type: 'code', validate: { isNotEmpty: true } } }, TYPES, true);

        assert.deepStrictEqual(failures.map(({ rule }) => rule), ['isNotEmpty']);
    })

    it('leaves the standard string type alone', function() {
        assert.ok(!('isNotEmpty' in standardString.rules));
    })
})
