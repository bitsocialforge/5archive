import type { Metadata } from 'next';
import Link from 'next/link';
import { BoardHeader } from '@/components/chan/BoardHeader';
import { BoardsBar } from '@/components/chan/BoardsBar';
import { PageFooter } from '@/components/chan/Chrome';
import { InfoBox } from '@/components/chan/InfoBox';
import { ThemeRoot } from '@/components/chan/ThemeRoot';
import { formatDate } from '@/lib/format';
import { publicApiBase } from '@/lib/api';
import { hasUpstream, siteName, siteTitle, snapshotsUrl, upstreamName } from '@/lib/site';
import { formatBytes, getSnapshotManifest, shellWord, snapshotBase, type SnapshotManifest } from '@/lib/snapshot';
import { goneFrom, goneLabel } from '@/lib/thread-status';
import { multiboardTheme } from '@/lib/theme';
import archive from '@/styles/archive.module.css';

// Request time, like /legal: the operator's env decides what this page offers.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: { absolute: `FAQ · ${siteTitle}` },
  description: `Download the whole ${siteName} archive, run your own copy, and what the thread labels mean.`,
  alternates: { canonical: '/faq' },
  openGraph: { url: '/faq' },
};

const SOURCE_REPO = 'https://github.com/bitsocialforge/5archive';
const INDEXER_REPO = 'https://github.com/bitsocialnet/bitsocial-indexer';
const CLI_REPO = 'https://github.com/bitsocialnet/bitsocial-cli';

/** What each snapshot file holds, by its name in the manifest. */
const FILE_LABELS: Record<string, string> = {
  'comments.jsonl.gz': 'every thread and reply',
  'communities.jsonl.gz': 'every board',
};

const records = (n: number) => `${n.toLocaleString('en-US')} ${n === 1 ? 'record' : 'records'}`;

function SnapshotFiles({ manifest, base }: { manifest: SnapshotManifest | null; base: string }) {
  // Without a readable manifest, still list the files the engine always writes.
  const files = manifest?.files ?? Object.keys(FILE_LABELS).map((name) => ({ name, url: `${base}${name}`, records: null, bytes: null }));
  return (
    <ul>
      {files.map((file) => (
        <li key={file.name}>
          <a href={file.url}>
            <code>{file.name}</code>
          </a>
          {FILE_LABELS[file.name] ? `: ${FILE_LABELS[file.name]}` : null}
          {file.records !== null && file.bytes !== null ? ` (${records(file.records)}, ${formatBytes(file.bytes)})` : null}
        </li>
      ))}
      <li>
        <a href={`${base}manifest.json`}>
          <code>manifest.json</code>
        </a>
        : record counts and SHA-256 checksums of the files above
      </li>
    </ul>
  );
}

function Download({ manifest }: { manifest: SnapshotManifest | null }) {
  if (!snapshotsUrl) {
    return (
      <InfoBox id="download" title="How do I download the whole archive?">
        <p>This instance does not publish downloadable snapshots.</p>
      </InfoBox>
    );
  }
  const base = snapshotBase(snapshotsUrl);
  return (
    <InfoBox id="download" title="How do I download the whole archive?">
      <p>
        Everything {siteName} serves is published as one download, regenerated every day
        {manifest ? <> (last on {formatDate(manifest.createdAt)})</> : null}. The files are in{' '}
        <a href={base}>{base}</a>:
      </p>
      <SnapshotFiles manifest={manifest} base={base} />
      <p>
        Each file is gzip-compressed JSON Lines: one record per line, in the same shape as the{' '}
        {siteName} API. To download them and check them against the manifest (the check uses{' '}
        <code>jq</code>):
      </p>
      <pre className={archive.command}>
        {`d=snapshot-$(date -u +%F) && mkdir "$d" && cd "$d" &&
curl -fO ${base}comments.jsonl.gz &&
curl -fO ${base}communities.jsonl.gz &&
curl -fO ${base}manifest.json &&
jq -r '.files | to_entries[] | "\\(.value.sha256)  \\(.key)"' manifest.json | sha256sum -c - && gunzip -c comments.jsonl.gz | head -n 1`}
      </pre>
      <p>
        Each new snapshot replaces the previous one on the server, so to keep a history, run these
        commands on a schedule: each run downloads into a new dated folder and leaves the earlier
        ones alone. Keep a folder only if the check reports OK for both files. Posts removed by moderators, deleted by their authors or taken down on
        request are kept as empty placeholders, as they are on this site (see{' '}
        <Link href="/legal#snapshots">Legal</Link>).
      </p>
    </InfoBox>
  );
}

function RunYourOwn() {
  const upstream = upstreamName || 'the boards';
  // A new copy starts from this archive's latest snapshot when it publishes one.
  const snapshot = snapshotsUrl ? snapshotBase(snapshotsUrl) : '';
  // The trailing && keeps the indexer from starting after a failed import.
  const importLine = snapshot
    ? `\ndocker compose run --rm server node dist/import-snapshot.js ${shellWord(snapshot)} &&`
    : '';
  return (
    <InfoBox id="run-your-own" title="How do I run my own archive?">
      <p>
        {siteName} is free software, and anyone can run a copy of it. The more independent archives
        there are, the harder it is for a thread to be lost. A copy has three parts:
      </p>
      <ul>
        <li>
          <a href={CLI_REPO}>bitsocial-cli</a>: a Bitsocial node. The archive reads the boards through
          it.
        </li>
        <li>
          <a href={INDEXER_REPO}>bitsocial-indexer</a>: the crawler, database and API, published as the
          Docker image <code>ghcr.io/bitsocialnet/bitsocial-indexer</code>.
        </li>
        <li>
          <a href={SOURCE_REPO}>bitsocialforge/5archive</a>: this site&apos;s source, with the list of
          boards, the Docker Compose file for the indexer and this web UI.
        </li>
      </ul>
      <p>On a Linux server with Node.js and Docker:</p>
      <ol>
        <li>
          Start a node and leave it running. The indexer connects to it on{' '}
          <code>ws://localhost:9138</code>.
          <pre className={archive.command}>
            {`npm install -g @bitsocial/bitsocial-cli
bitsocial daemon`}
          </pre>
        </li>
        <li>
          Start the indexer. <code>config/communities.json</code> lists the boards it crawls. Copy{' '}
          <code>.env.example</code> to <code>.env</code> and set <code>SITE_URL</code> and{' '}
          <code>ALLOWED_ORIGINS</code> in it to your own domain.
          <pre className={archive.command}>
            {`git clone ${SOURCE_REPO}.git
cd 5archive
cp .env.example .env
nano .env${importLine}
docker compose up -d
curl http://127.0.0.1:4000/api/health`}
          </pre>
        </li>
        <li>
          Start the web UI and point it at your API. <code>webui/.env.example</code> lists its
          settings, such as <code>SITE_NAME</code>, <code>UPSTREAM_NAME</code> and{' '}
          <code>SNAPSHOTS_URL</code>.
          <pre className={archive.command}>
            {`cd webui
npm ci
npm run build
INDEXER_API=http://127.0.0.1:4000 npm start`}
          </pre>
        </li>
      </ol>
      <p>
        <a href={`${SOURCE_REPO}/blob/master/DEPLOY.md`}>DEPLOY.md</a> covers the rest of a public
        setup: TLS, DNS, hosting the web UI and publishing your own daily snapshots.
      </p>
      {snapshot ? (
        <p>
          The <code>import-snapshot</code> line loads {siteName}&apos;s latest snapshot into the new
          database, so your copy also keeps the threads that are already gone from {upstream}. Without
          it, a new copy archives {upstream} only from the day it starts. The import checks every file
          against the snapshot&apos;s manifest and refuses a database that already holds anything, so it
          has to run before the first <code>docker compose up</code>. If it fails, the{' '}
          <code>&amp;&amp;</code> keeps the indexer from starting. A failed import leaves the database
          empty, so you can fix the cause and run both lines again.
        </p>
      ) : (
        <p>A new copy starts empty and archives {upstream} from the day it starts.</p>
      )}
      {publicApiBase ? (
        <p>
          You can also build on the API without running anything:{' '}
          <a href={`${publicApiBase}/api/health`}>{publicApiBase}</a> serves the same data as JSON to
          your own server or scripts. The endpoints are listed in the{' '}
          <a href={`${INDEXER_REPO}#api`}>bitsocial-indexer README</a>.
        </p>
      ) : null}
    </InfoBox>
  );
}

// What upstream boards do (the 48-hour purge, the December upgrade) is only
// stated on an instance that names its upstream; a plain indexer stays neutral.
function ArchivedOrGone() {
  const board = goneFrom;
  return (
    // The box bar title-cases its heading, so the labels stay in the body as written.
    <InfoBox id="archived-or-gone" title="What do the thread labels mean?">
      <p>
        <b>Archived</b>: {board} archived the thread.
        {hasUpstream ? (
          <>
            {' '}
            That happens when it falls off the board&apos;s last page or reaches the bump limit, and
            archived threads are purged from {upstreamName} 48 hours later.
          </>
        ) : null}{' '}
        The copy here stays.
      </p>
      <p>
        <b>{goneLabel}</b>: the thread dropped out of {board}&apos;s thread list without being
        archived first. That happens when a moderator removes or purges it, its author deletes it,
        the board deletes threads instead of archiving them, or a Bitsocial software upgrade drops
        it, and {siteName} cannot tell which from the outside. A thread a moderator only removed can
        be restored, and then it shows as live here again.
        {hasUpstream ? (
          <>
            {' '}
            On 9 December 2026, an upgrade of the node that hosts most {upstreamName} boards deleted
            every thread made there before about mid-April 2026, because those posts used an older
            format that the new version no longer accepts.
          </>
        ) : null}{' '}
        The copy here stays.
      </p>
      <p>
        {hasUpstream ? (
          <>
            &quot;Archived from {upstreamName} on&quot; under a thread is the date {siteName} first
            saved it, not the date it left {upstreamName}.{' '}
          </>
        ) : null}
        Single posts that a moderator removed or their author deleted are shown as placeholders
        without their content.
      </p>
    </InfoBox>
  );
}

export default async function FaqPage() {
  const manifest = await getSnapshotManifest();
  return (
    <ThemeRoot theme={multiboardTheme}>
      <BoardsBar />
      <BoardHeader title="FAQ" subtitle={`Downloading ${siteName}, running your own copy, and what thread labels mean.`} />
      <article className={archive.page}>
        <Download manifest={manifest} />
        <RunYourOwn />
        <ArchivedOrGone />
      </article>
      <PageFooter />
    </ThemeRoot>
  );
}
