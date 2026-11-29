const { describeType } = require('../describe');

exports.__metadata = {
    name: 'gell.domain.attributes',
    description: 'returns the param types (gell-domain/type/standard) attributes and params declare, with their rules',
    triggers: {
        effect: {
            params: {}
        },
        api: {
            params: {}
        }
    }
}

function listAttributes(deps) {
    const TYPES = deps.resolveSingle('TYPES');

    return TYPES
        .map(TYPE => describeType(TYPE, TYPES))
        .sort((a, b) => a.name.localeCompare(b.name))
        ;
}

exports.effect = async function({ params={}, deps }) {
    const { logger } = deps.resolve('logger');

    logger.info('executing effect (name="gell.domain.attributes")');

    return listAttributes(deps);
}

exports.api = async function({ params={}, deps }) {
    const { logger } = deps.resolve('logger');

    logger.info('executing api (name="gell.domain.attributes")');

    return listAttributes(deps);
}
