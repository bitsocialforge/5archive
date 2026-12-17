import { isCommunities, isCommunity, isHealth, isPostPage, isSearchResult, isThread } from './api-contract.ts';
import { showNsfw } from './site.ts';
import type { Comment } from './types.ts';

const BASE = process.env.INDEXER_API ?? 'http://localhost:4000';

/**
 * Fetch JSON from the indexer API; returns null on any failure (API down, 404…).
 * `revalidate` (seconds) opts the request into Next's data cache so SSR pages
 * don't hit the API on every request; omit it for uncached (no-store) fetches.
 */
async function get<T>(path: string, isExpected: (value: unknown) => value is T, revalidate?: number): Promise<T | null> {
  try {
    const res = await fetch(
      `${BASE}${path}`,
      revalidate === undefined ? { cache: 'no-store' } : { next: { revalidate } },
    );
    if (!res.ok) return null;
    const value: unknown = await res.json();
    return isExpected(value) ? value : null;
  } catch {
    return null;
  }
}

export const apiBase = BASE;

// Names that only resolve inside a network: never the address a visitor uses.
const PRIVATE_SUFFIXES = ['.localhost', '.local', '.internal', '.lan', '.home.arpa'];

/**
 * `base` if a visitor can open it too: an https URL on a public domain name.
 * INDEXER_API is the address this server fetches from, which on a mirror is
 * often http://127.0.0.1:4000 and must never be shown as a link. IP literals
 * are never shown either: a public API is served under a domain name, and a
 * private address (192.168.x.x, 10.x.x.x) would be just as dead for visitors.
 */
export function publicApiUrl(base: string): string | null {
  try {
    const url = new URL(base);
    // A trailing dot names the same host: "archive.local." is "archive.local".
    const hostname = url.hostname.replace(/\.$/, '');
    // WHATWG URL normalises IPv4 forms to dotted decimal and brackets IPv6.
    const ipLiteral = hostname.startsWith('[') || /^\d+\.\d+\.\d+\.\d+$/.test(hostname);
    const privateName =
      hostname === 'localhost' || !hostname.includes('.') || PRIVATE_SUFFIXES.some((suffix) => hostname.endsWith(suffix));
    // An API that needs credentials is not public, and they must never be shown.
    if (url.protocol !== 'https:' || url.username || url.password || ipLiteral || privateName) return null;
    // Origin and path only: a query or fragment can carry a key and is no part of the address.
    return `${url.origin}${url.pathname}`.replace(/\/+$/, '');
  } catch {
    return null;
  }
}

/** The API's public address, or null when this instance has none to show. */
export const publicApiBase = publicApiUrl(BASE);

export const getHealth = () => get('/api/health', isHealth, 60);
export const getCommunities = (revalidate = 5) => get('/api/communities', isCommunities, revalidate);
export const getCommunity = (address: string, revalidate = 5) =>
  get(`/api/communities/${encodeURIComponent(address)}`, isCommunity, revalidate);
export const getPosts = (query = '', revalidate = 5) => get(`/api/posts${query}`, isPostPage, revalidate);
export const getThread = (cid: string, revalidate = 5) => get(`/api/posts/${encodeURIComponent(cid)}`, isThread, revalidate);
export type SearchStatus = 'all' | 'active' | 'archived';

// `nsfw` is always sent: the API excludes NSFW when the parameter is absent, so
// leaving it off would make every instance inherit that default silently. See
// SHOW_NSFW in lib/site.ts.
export const search = (q: string, { community, page = 1, limit = 25, status = 'all' }: {
  community?: string; page?: number; limit?: number; status?: SearchStatus;
} = {}) => {
  const params = new URLSearchParams({ q, nsfw: String(showNsfw), page: String(page), limit: String(limit), status });
  if (community) params.set('community', community);
  return get(`/api/search?${params}`, isSearchResult);
};

/** The API caps a page at this many posts. */
const API_PAGE_LIMIT = 100;

/**
 * One page of threads, newest first, across every board holding a directory
 * code. A single board pages through the API directly. Several boards (a
 * contested code) are merged: page N needs the newest N×perPage threads of the
 * union, which are among the newest N×perPage of each board.
 */
export async function boardPage(
  boards: string[],
  page: number,
  perPage: number,
  revalidate = 5,
): Promise<{ posts: Comment[]; total: number } | null> {
  const [onlyBoard] = boards;
  if (boards.length === 1 && onlyBoard !== undefined) {
    const res = await getPosts(`?community=${encodeURIComponent(onlyBoard)}&sort=new&limit=${perPage}&page=${page}`, revalidate);
    return res ? { posts: res.posts, total: res.total } : null;
  }

  const need = page * perPage;
  const perBoard = await Promise.all(
    boards.map(async (address) => {
      const posts: Comment[] = [];
      let total = 0;
      for (let p = 1; posts.length < need; p++) {
        const res = await getPosts(`?community=${encodeURIComponent(address)}&sort=new&limit=${API_PAGE_LIMIT}&page=${p}`, revalidate);
        if (!res) return null;
        total = res.total;
        posts.push(...res.posts);
        if (res.posts.length < API_PAGE_LIMIT) break;
      }
      return { posts, total };
    }),
  );
  if (perBoard.every((b) => b === null)) return null;
  const merged = perBoard
    .flatMap((b) => b?.posts ?? [])
    .sort((a, b) => b.timestamp - a.timestamp)
    .slice((page - 1) * perPage, page * perPage);
  return { posts: merged, total: perBoard.reduce((sum, b) => sum + (b?.total ?? 0), 0) };
}
