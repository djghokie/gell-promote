/**
 * Deactivates a session: removes activeTs, so it drops off the sparse active indexes
 * (sessions.active.type, sessions.active.user, session.children.active), and sets updatedTs
 *
 * The counterpart of gell-session/event/activate (gell-session's own deactivate is NYI).
 *
 * Deactivating doesn't delete. To also delete the session, use gell-session/event/expire as well
 * (sets ttl).
 *
 * With a $txn in context it emits the "session.deactivate" named operation (gell-promote
 * gell-session/dynamodb/operations), which updates the item in place. That must be the item's only
 * operation in the transaction: when the session also changes otherwise (e.g. expire), call the
 * effects without $txn and put the session once. Without a $txn it only changes the session state.
 *
 * NOTE: effect only; there's deliberately no generic action, since deactivating an arbitrary
 *       session over HTTP needs the owning module's authorization
 */
exports.__metadata = {
	name: 'session.deactivate',
	description: 'remove activeTs from a session',
	triggers: {
		effect: {
			context: {
				session_: 'complex'
			}
		}
	}
}

exports.effect = async function({ context={}, deps }) {
	const { logger } = deps.resolve('logger');

	logger.info('executing effect (name="session.deactivate")');

	const { session_, $txn } = context;

	session_.remove('activeTs');
	session_.set('updatedTs', Date.now());

	if ($txn) {
		const key = session_.snapshotPartial(['type', 'id']);

		$txn.next({ name: 'session.deactivate', key, session_ });
	}

	return session_;
}
