const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

module.exports = {
    name: 'email',
    extends: 'string',
    rules: {
        isEmail: {
            test: val => EMAIL.test(val),
            message: () => 'must be a valid email address',
        },
    },
    default: ['isEmail'],
    coerce: val => typeof val === 'string' ? val.trim().toLowerCase() : val,
};
