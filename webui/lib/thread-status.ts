import { hasUpstream, upstreamName } from './site.ts';
import type { Comment } from './types.ts';

/**
 * Where a thread stands on its board.
 *
 * - live: still on the board.
 * - archived: the board archived it (5chan does when a thread falls off the
 *   last page or hits the bump limit) before it left.
 * - gone: it dropped out of the board's thread list without ever being
 *   archived. The list leaves out threads a moderator removed or rejected,
 *   threads their author deleted and threads purged from the board, so this
 *   does not prove deletion: a removed thread can be restored and turn live.
 */
export type ThreadStatus = 'live' | 'archived' | 'gone';

/**
 * Read off a thread's original post. `archived` is the API's verdict that the
 * thread is no longer in its board's thread list; `upstream_archived` says
 * whether the board ever archived it. Only an explicit 0 proves it never did:
 * an engine that omits the field keeps the plain archived label.
 */
export function threadStatus(post: Pick<Comment, 'archived' | 'upstream_archived'>): ThreadStatus {
  if (!post.archived) return 'live';
  return post.upstream_archived === 0 ? 'gone' : 'archived';
}

/** Where a gone thread used to be: the upstream's name, or neutral wording without one. */
export const goneFrom = hasUpstream ? upstreamName : 'its board';

/** The label of a gone thread, e.g. "No longer on 5chan". */
export const goneLabel = `No longer on ${goneFrom}`;
