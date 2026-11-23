const assert = require('assert');
const _ = require('lodash');

/**
 * Named transaction operations for sessions, beyond those in gell-session/dynamodb/operations
 *
 * Register alongside gell-session's operations on the session store (operationWrapper.dynamodb for
 * DynamoDB, operationWrapper.ut for the mock store).
 */

/**
 * Removes activeTs, so the session drops off the sparse active indexes (active_type, active_user,
 * children-active reads); sets updatedTs
 *
 * NOTE: emitted by gell-session/event/deactivate (gell-promote) when it's given a $txn
 */
exports['session.deactivate'] = {
	name: 'session.deactivate',
	description: 'removes session activeTs; sets updatedTs',
	parameters: {
		session_: 'state'
	},
	modify: (item$, { session_ }) => {
		const { updatedTs } = session_.snapshotPartial(['updatedTs']);

		assert(_.isNumber(updatedTs), 'updatedTs must be set on session_');

		item$.updatedTs = updatedTs;

		delete item$.activeTs;
	},
	operation: ({ session_ }) => {
		const { updatedTs } = session_.snapshotPartial(['updatedTs']);

		assert(_.isNumber(updatedTs), 'updatedTs must be set on session_');

		return {
			Update: {
				UpdateExpression: 'SET #updatedTs=:updatedTs REMOVE #activeTs',
				ExpressionAttributeNames: {
					'#updatedTs': 'updatedTs',
					'#activeTs': 'activeTs',
				},
				ExpressionAttributeValues: {
					':updatedTs': updatedTs,
				}
			}
		}
	}
}
