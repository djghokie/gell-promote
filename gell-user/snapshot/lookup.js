const assert = require('assert');

const user = require('../domain/user');

exports.__metadata = {
    name: 'web.user.lookup',
    description: 'find user by id or userId',
    triggers: {
        effect: {},
    }
}

async function lookupById(id, deps) {
    const { logger, store } = deps.resolve('logger', 'store');
    const types = deps.resolveSingle({ name: 'types', optional: true });

    const type = types ? types.name(user.TYPE) : user.TYPE;

    logger.info(`looking up user (id=${id}; type=${type})`);

    const user$ = await store.lookup({ type, id });

    if (user$) return user.materialize(user$);

    logger.warn(`no user (id=${id}; type=${type}) found`);
}

async function lookupByUserId(userId, application, deps) {
    const { logger, store } = deps.resolve('logger', 'store');
    const types = deps.resolveSingle({ name: 'types', optional: true });

    assert(application, 'application is required');

    const applicationId = application.id;

    const type = types ? types.name(user.TYPE, applicationId) : user.TYPE;

    logger.info(`looking up user (userId=${userId}; type=${type})`);

    const [user$] = await store.drain('web.user.userId', { type, userId, applicationId });

    if (user$) return user.materialize(user$);

    logger.warn(`no user (userId=${userId}; type=${type}) found`);
}

exports.effect = async function({ params={}, context={}, deps }) {
    const { logger } = deps.resolve('logger');

    logger.info('executing effect (name="web.user.lookup")');

    const { id, userId } = params;

    if (id) return lookupById(id, deps);

    const { application } = context;
    assert(application);

    if (userId) return lookupByUserId(userId, application, deps);

    throw new Error('either id or userId is required');
}
