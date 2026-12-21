const user = require('gell-user/domain/user');
const javascript = require('gell-domain/binding/javascript');

const model = {
    ...user.model,
    attributes: {
        ...user.model.attributes,
        displayName: {
            type: 'string',
            description: 'the name the USER is shown by'
        },
    },
};

module.exports = {
    TYPE: user.TYPE,
    model,
    materialize: user$ => javascript.materialize(user$, model),
};
