const assert = require('assert');
const _ = require('lodash');

const { init } = require('gell/future');

const Store = require('gell-aws-dynamodb/mock/store');

const { Registry } = require('gell-metadata/registry');

const queries = require('./queries');
const write = require('./write');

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
