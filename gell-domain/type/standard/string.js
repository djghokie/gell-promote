const { default: string } = require('gell-domain/type/standard/string');

module.exports = {
    ...string,
    rules: {
        ...string.rules,
        isNotEmpty: {
            type: 'boolean',
            test: (val, apply) => !apply || val.trim() !== '',
            message: () => 'must not be blank',
        },
    },
};
