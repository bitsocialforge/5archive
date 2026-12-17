import type { Comment } from './types.ts';

/**
 * Where a thread stands on its board.
 *
 * - live: still on the board.
 * - archived: the board archived it (5chan does when a thread falls off the
 *   last page or hits the bump limit) before it left.
 * - deleted: it left the board without ever being archived: a moderator
 *   purged it, the board purges instead of archiving, or a node upgrade
 *   deleted posts in a format it no longer accepts.
 */
export type ThreadStatus = 'live' | 'archived' | 'deleted';

/**
 * Read off a thread's original post. `archived` is the API's verdict that the
 * thread is gone; `upstream_archived` says whether the board ever archived it.
 * Only an explicit 0 proves it never did: an engine that omits the field keeps
 * the plain archived label.
 */
export function threadStatus(post: Pick<Comment, 'archived' | 'upstream_archived'>): ThreadStatus {
  if (!post.archived) return 'live';
  return post.upstream_archived === 0 ? 'deleted' : 'archived';
}
