// Shapes returned by the indexer API (server/src/api).

export interface Community {
  address: string;
  title: string | null;
  description: string | null;
  added_at: number;
  last_indexed_at: number | null;
  post_count: number;
  /** Resolved NSFW flag (operator override > board declaration > directory list > inference). */
  nsfw?: 0 | 1;
}

export interface Comment {
  cid: string;
  community_address: string;
  post_cid: string;
  parent_cid: string | null;
  depth: number;
  timestamp: number;
  author_address: string | null;
  author_name: string | null;
  title: string | null;
  content: string | null;
  link: string | null;
  thumbnail_url: string | null;
  reply_count: number;
  /**
   * The signed source comment and its CommentUpdate, as crawled (JSON). Null on
   * tombstones. Read only through lib/post.ts: an OP's raw also embeds its
   * preloaded reply pages, which the API does not redact.
   */
  raw?: string | null;
  indexed_at: number;
  /** 1 when the thread is no longer live upstream (served from the archive). */
  archived: 0 | 1;
  /**
   * 1 when the board itself archived the comment, 0 when it never said so
   * (see lib/thread-status.ts). Older engines omit it.
   */
  upstream_archived?: 0 | 1;
  /** When a crawl last found the comment on its board. Older engines omit it. */
  last_seen_at?: number | null;
  /** Tombstones: removed (mod) / deleted (author) — content fields come back null. */
  removed: 0 | 1;
  deleted: 0 | 1;
  mod_reason: string | null;
  /** Operator takedown (BLOCKLIST_SOURCE) — redacted like removed/deleted. */
  takedown: 0 | 1;
  /** Operator-side bookkeeping (e.g. "DMCA #42") — not shown in the UI. */
  takedown_reason: string | null;
  /** The protocol's per-comment NSFW flag (author- or mod-set). */
  nsfw?: 0 | 1;
}

export interface PostPage {
  posts: Comment[];
  page: number;
  limit: number;
  total: number;
}

export interface SearchResult extends PostPage {
  query: string;
}

export interface Thread {
  post: Comment;
  replies: Comment[];
}

export interface Health {
  status: string;
  site: string;
  communities: number;
  posts: number;
  replies: number;
  lastIndexedAt: number | null;
}
