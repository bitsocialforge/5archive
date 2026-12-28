import { isRecord } from './api-contract.ts';
import { snapshotsUrl } from './site.ts';

/** One file of a snapshot, as its manifest.json describes it. */
export interface SnapshotFile {
  name: string;
  url: string;
  records: number;
  bytes: number;
}

/** What the FAQ and home page show about the latest snapshot. */
export interface SnapshotManifest {
  createdAt: number;
  files: SnapshotFile[];
}

const isCount = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0;

/** The latest second a Date can hold (8.64e15 ms); past it, formatting the date throws. */
const MAX_DATE_SECONDS = 8_640_000_000_000;

/** The snapshot directory as a base URL, always ending in `/` so file names resolve inside it. */
export const snapshotBase = (url: string) => url.replace(/\/*$/, '/');

/**
 * A value as one shell word, for commands readers paste. It is quoted only
 * when the shell would split or expand it, so ordinary URLs print as they are.
 */
export const shellWord = (value: string) =>
  /^[\w@%+=:,./-]+$/.test(value) ? value : `'${value.replace(/'/g, `'\\''`)}'`;

/**
 * Validate the engine's snapshot manifest (`bitsocial-indexer-snapshot`,
 * version 1). Anything else, including a newer format, is treated as unknown
 * rather than half-read.
 */
export function parseSnapshotManifest(value: unknown, baseUrl: string): SnapshotManifest | null {
  if (!isRecord(value) || value.format !== 'bitsocial-indexer-snapshot' || value.version !== 1) return null;
  if (!isCount(value.created_at) || value.created_at > MAX_DATE_SECONDS || !isRecord(value.files)) return null;
  const files: SnapshotFile[] = [];
  for (const [name, file] of Object.entries(value.files)) {
    if (!/^[\w.-]+$/.test(name) || !isRecord(file) || !isCount(file.records) || !isCount(file.bytes)) return null;
    files.push({ name, url: new URL(name, snapshotBase(baseUrl)).href, records: file.records, bytes: file.bytes });
  }
  return { createdAt: value.created_at, files };
}

/** The latest snapshot's manifest, cached for an hour; null when unset, unreachable or malformed. */
export async function getSnapshotManifest(): Promise<SnapshotManifest | null> {
  if (!snapshotsUrl) return null;
  try {
    // Bounded: a slow snapshot host must not hold up the rest of the FAQ.
    const res = await fetch(new URL('manifest.json', snapshotBase(snapshotsUrl)), {
      next: { revalidate: 3600 },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    return parseSnapshotManifest(await res.json(), snapshotsUrl);
  } catch {
    return null;
  }
}

/** "4.9 MB" — decimal units, like the file sizes browsers and `ls -h --si` show. */
export function formatBytes(bytes: number): string {
  if (bytes < 1000) return `${bytes} B`;
  const units = ['kB', 'MB', 'GB', 'TB'];
  let value = bytes;
  let unit = -1;
  while (value >= 1000 && unit < units.length - 1) {
    value /= 1000;
    unit += 1;
  }
  return `${value < 10 ? value.toFixed(1) : Math.round(value)} ${units[unit]}`;
}
