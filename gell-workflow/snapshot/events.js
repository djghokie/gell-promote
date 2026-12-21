const event = require('../domain/event');

exports.__metadata = {
    name: 'workflow.events',
    description: 'returns the events of a workflow instance, oldest first',
    triggers: {
        effect: {
            params: {
                id: 'uuid'
            }
        },
    }
}

exports.effect = async function({ params={}, deps }) {
    const { logger, store } = deps.resolve('logger', 'store');
    const types = deps.resolveSingle({ name: 'types', optional: true });

    logger.info('executing effect (name="workflow.events")');

    const { id } = params;

    const type = types ? types.name(event.TYPE) : event.TYPE;

    const events$ = await store.drain('session.children', { parentId: id, type });

    return [...events$].sort((e1, e2) => e1.initiatedTs - e2.initiatedTs);
}
