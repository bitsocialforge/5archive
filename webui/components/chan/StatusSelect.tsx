'use client';

import { useRouter } from 'next/navigation';

/**
 * 5chan's "Posts: Active / Archived / All" search filter; changing it reruns the
 * search. The API's `archived` status covers every thread no longer on its
 * board, archived or not, so the option says "No longer live".
 */
export function StatusSelect({ value, hrefs }: { value: string; hrefs: Record<string, string> }) {
  const router = useRouter();
  return (
    <select aria-label="Posts" value={value} onChange={(event) => {
      const href = hrefs[event.target.value];
      if (href !== undefined) router.push(href);
    }}>
      <option value="active">Active</option>
      <option value="archived">No longer live</option>
      <option value="all">All</option>
    </select>
  );
}
