const assert = require('assert');
const _ = require('lodash');

const { init } = require('gell/future');

const Store = require('gell-aws-dynamodb/mock/store');

const { Registry } = require('../../gell-metadata/registry');

const queries = require('./queries');
const write = require('./write');

/**
 * In-memory store (gell-aws-dynamodb mock/store) that keeps the named query and operation registries
 *  - store.queries (gell-discover Queries) and store.operations (gell-discover Operations): register definitions on
 *    them (e.g. store.queries.registerModule(queries)), which asserts their parameter types
 *  - a named query runs its definition's filter, and a named operation its modify, with the args validated and
 *    coerced against the definition's parameters (gell-domain/type/javascript validate; see store)
 *  - deps (optional, as for store): resolves the application's compiled types (TYPES); a store without deps cannot
 *    run a named query, and runs a named operation without validating its request
 *
 * e.g. new MockStore('type', 'id', deps)
 */
module.exports = class extends Store {

    constructor(hash, range, deps) {
        super(hash, range);

        this._deps = deps;

        // NOTE: the npm store's maps (namedQueries, writeOptions.namedOperations) are removed; the registries replace them
        delete this.namedQueries;
        delete this.writeOptions;

        this.queries = new Registry('query');
        this.operations = new Registry('operation');

        [this.$queries] = init(queries(this.queries, this.saved, deps));
    }

    /**
     * NOTE: throws the error a named query yields (e.g. an argument that fails validation)
     */
    query(namedQuery, queryArgs) {
        assert(_.isString(namedQuery), 'named query is required');

        const $items = this.$queries.next({ namedQuery, ...queryArgs }).value;

        if (_.isError($items)) throw $items;

        assert($items && _.isFunction($items.next), `query (name=${namedQuery}) did not return a stream`);

        return $items;
    }

    write() {
        const TYPES = this._deps && this._deps.resolveSingle({ name: 'TYPES', optional: true });
        const [$txn] = init(write(this, { operations: this.operations, TYPES }));

        return $txn;
    }

    clear() {
        this.saved.length = 0;
        this.remove('lastSaved');
    }

}
