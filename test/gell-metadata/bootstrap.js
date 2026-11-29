const sessionQueries = require('../../gell-session/dynamodb/queries');
const activeQueries = require('gell-session/dynamodb/active/queries');
const activityQueries = require('gell-session/dynamodb/activity/queries');
const sessionOperations = require('gell-session/dynamodb/operations');


const { compile } = require('gell-domain/type/compiler');

const MockStore = require('../../gell-aws-dynamodb/mock/store');
const discover = require('../../gell-discover/node');
const { Types } = require('../../gell-discover/domain/types');

const tenant = require('../../gell-namespace/domain/tenant');

const note = require('./modules/domain/note');

const TENANT_ID = 'UNITTEST';

exports.TENANT_ID = TENANT_ID;

/**
 * Fixture project for the gell-metadata snapshots: a TENANT namespaced NOTE TYPE, a registry of fixture
 * handlers (./modules), the gell-session named queries and operations, and one job
 */
const jobs = {
    'unittest.report': {
        __metadata: {
            name: 'unittest.report',
            description: 'reports fixture items',
        },
        run: async () => ({}),
    }
}

exports.jobs = jobs;

function setupTypes(deps) {
    const types = new Types();
    types.register(note.TYPE, note.model, 'TENANT');
    types.register(tenant.TYPE, tenant.model);
    types.set('namespace', TENANT_ID, 'TENANT');

    deps.define('types', types);

    // NOTE: the test is the application: it compiles the param types (TYPES) its store's named queries validate against
    deps.define('TYPES', compile());
}

function setupStore(deps) {
    const store = new MockStore('type', 'id', deps);
    [sessionQueries, activeQueries, activityQueries].forEach(mod => store.queries.registerModule(mod));
    store.operations.registerModule(sessionOperations);

    deps.define('store', store);

    return store;
}

exports.beforeEach = async function() {
    setupTypes(this.deps);

    this.store = setupStore(this.deps);

    this.deps.define('registry', discover([`${__dirname}/modules`]));
    this.deps.define('jobs', jobs);

    this.tenant = tenant.materialize({ id: TENANT_ID, name: 'Unit Test' });
    await this.store.save(this.tenant);
}
