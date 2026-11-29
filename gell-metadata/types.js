const _ = require('lodash');

const { compile } = require('gell-domain/type/compiler');

/**
 * The param types gell-promote validates against: gell-domain's standard types, compiled once
 *  - TYPES: the compiled TYPEs (an array), as gell-domain/type/javascript validate takes them
 *  - BY_NAME: the compiled TYPEs by name, to look a param's type up
 *  - RESERVED: the validate keys that are not the type's rules (messages overrides a rule's message, items is an
 *    array param's item spec), so they are left out of the rules passed to validateValue
 */
const TYPES = compile();
const BY_NAME = _.keyBy(TYPES, 'name');
const RESERVED = ['messages', 'items'];

module.exports = {
    TYPES,
    BY_NAME,
    RESERVED,
};
