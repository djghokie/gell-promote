const _ = require('lodash');

const { compile } = require('gell-domain/type/compiler');

const TYPES = compile();

module.exports = {
    TYPES,
};
