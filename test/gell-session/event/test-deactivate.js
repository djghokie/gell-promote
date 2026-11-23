const assert = require('assert');

const runtime = require('../../../gell-runtime/mocha');
const session = require('gell-session/domain/session');
const javascript = require('gell-domain/binding/javascript');

const MockStore = require('gell-aws-dynamodb/mock/store');
const operationWrapper = require('gell-aws-dynamodb/operation-wrapper');

const sessionOperations = require('gell-session/dynamodb/operations');
const promoteOperations = require('../../../gell-session/dynamodb/operations');

const deactivate = require('../../../gell-session/event/deactivate');

const TYPE = 'TEST';

const model = {
	extends: [session.model],
	attributes: {
		type: {
			type: 'string',
			default: TYPE
		},
		label: 'string'
	}
}

const materialize = session$ => javascript.materialize(session$, model);

describe('session deactivate', function() {
	let store;

	before(runtime.beforeAll);

	beforeEach(async function() {
		store = new MockStore();
		store.writeOptions.namedOperations = operationWrapper.ut(Object.assign({}, sessionOperations, promoteOperations));

		this.deps.define('store', store);

		this.session_ = materialize({ label: 'gello', activeTs: 1000, updatedTs: 1000 });
		await store.save(this.session_);

		this.stored = () => store.select({ type: TYPE })[0];
	})

	describe('with a transaction', function() {
		beforeEach(function() {
			this.deactivate = async function() {
				const $txn = store.write();

				await deactivate.effect({ context: { session_: this.session_, $txn }, deps: this.deps });

				await $txn.return().value;
			}
		})

		it('removes activeTs and sets updatedTs', async function() {
			await this.deactivate();

			const stored$ = this.stored();

			assert.strictEqual(stored$.activeTs, undefined);
			assert(stored$.updatedTs > 1000);
			assert.strictEqual(stored$.label, 'gello');
		})
	})

	describe('without a transaction', function() {
		it('only changes the session state', async function() {
			const session_ = await deactivate.effect({ context: { session_: this.session_ }, deps: this.deps });

			assert.strictEqual(session_.snapshotAttribute('activeTs'), undefined);

			assert.strictEqual(this.stored().activeTs, 1000);
		})
	})

	describe('dynamodb operation', function() {
		it('removes activeTs and sets updatedTs', function() {
			const { Update } = promoteOperations['session.deactivate'].operation({ session_: materialize({ updatedTs: 2000, ttl: 1234 }) });

			assert.strictEqual(Update.UpdateExpression, 'SET #updatedTs=:updatedTs REMOVE #activeTs');
			assert.strictEqual(Update.ExpressionAttributeValues[':updatedTs'], 2000);
		})
	})
})
