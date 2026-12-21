const sessionQueries = require('gell-session/dynamodb/queries');
const sessionOperations = require('gell-session/dynamodb/operations');
const session = require('gell-session/domain/session');
const event = require('../../gell-workflow/domain/event');

const DependencyContainer = require('gell-dependency/container');
const MockStore = require('gell-aws-dynamodb/mock/store');
const { Types } = require('gell-registry/types');

const NAMESPACE = 'UNITTEST';
const TYPE = 'TEST#WORKFLOW';

const model = {
    name: TYPE,
    extends: [session.model],
    attributes: {
        type: {
            type: 'string',
            default: TYPE
        },
    }
}

exports.NAMESPACE = NAMESPACE;
exports.TYPE = TYPE;
exports.model = model;

exports.beforeEach = function() {
    const types = new Types();
    types.register(TYPE, model, 'ECOSYSTEM');
    types.register(event.TYPE, event.model, 'ECOSYSTEM');
    types.set('namespace', NAMESPACE, 'ECOSYSTEM');

    const store = new MockStore('type', 'id', this.deps);
    store.queries.registerModule(sessionQueries);
    store.operations.registerModule(sessionOperations);

    this.deps.define('types', types);
    this.deps.define('store', store);

    this.untypedDeps = new DependencyContainer({
        logger: this.logger,
        store,
    });

    this.store = store;
    this.parent_ = session.materialize({ id: `${NAMESPACE}:PARENT` });
}
