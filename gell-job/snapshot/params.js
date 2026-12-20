exports.__metadata = {
    name: 'gell.job.params',
    description: "returns the inputs a registered job declares (__metadata.params), in declaration order",
    triggers: {
        effect: {
            params: { name: 'string' }
        },
        api: {
            params: { name: 'string' }
        }
    }
}

/**
 * NOTE: a job declares its inputs like trigger params: { <name>: '<type>' } or { <name>: { type, optional, description } }
 * NOTE: jobs is a map of job name to job module (<prefix>-admin/lib/dependencies/jobs.js; <prefix>-ut/bootstrap.js for tests)
 */
function declared(job) {
    const params = job.__metadata.params || {};

    return Object.entries(params).map(([name, def]) => {
        const { type, optional=false, description } = typeof def === 'string' ? { type: def } : def;

        return { name, type, optional, description };
    });
}

exports.effect = async function({ params={}, deps }) {
    const { logger, jobs } = deps.resolve('logger', 'jobs');

    logger.info('executing effect (name="gell.job.params")');

    const job = jobs[params.name];

    return job ? declared(job) : undefined;
}

/**
 * NOTE: gell-http's api wrapper crashes on an empty result, so a missing job is reported as a 404 instead
 */
exports.api = async function({ params={}, deps }) {
    const params$ = await exports.effect({ params, deps });

    if (!params$) throw Object.assign(new Error(`job not found (name=${params.name})`), { status: 404 });

    return params$;
}
