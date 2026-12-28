# 5archive deployment runbook

Two deployments: the **API/crawler** on the VPS `91.234.199.189` (same host as
the 5chan `bitsocial-cli` daemon) and the **web UI** on Vercel. DNS on
Cloudflare.

Prereqs: SSH access to `root@91.234.199.189`, Cloudflare access for the
`5archive.org` zone, a Vercel account with the `vercel` CLI logged in.

---

## 1. VPS — API + crawler (api.5archive.org)

The production checkout uses `scp` for its small operational surface; no
GitHub credential is required. The indexer engine is pulled as a public image
from GHCR (`ghcr.io/bitsocialnet/bitsocial-indexer`), pinned by release tag and digest
in `docker-compose.yml` — the VPS never clones or builds the engine, and no
registry login is needed.

```bash
# From this repo on your machine:
ssh root@91.234.199.189 'mkdir -p /opt/5archive'
scp docker-compose.yml root@91.234.199.189:/opt/5archive/
scp -r config root@91.234.199.189:/opt/5archive/
```

Create the env file **on the VPS**:

```bash
ssh root@91.234.199.189
cat > /opt/5archive/.env <<'EOF'
PKC_RPC_URL=ws://localhost:9138
SITE_URL=https://5archive.org
ALLOWED_ORIGINS=https://5archive.org,https://5chan.app,https://5chan.localhost
DIRECTORY_DEFAULTS_SOURCE=https://raw.githubusercontent.com/bitsocialnet/lists/master/5chan-directories/5chan-directories-defaults.json
NSFW_OVERRIDES_SOURCE=/config/nsfw-overrides.json
CRAWL_INTERVAL_MS=5000
CRAWL_CONCURRENCY=8
CRAWL_TIMEOUT_MS=30000
CRAWL_MAX_PAGES=20
EOF
chmod 600 /opt/5archive/.env
```

Because 5archive runs with host networking, `localhost` reaches the daemon as
a local connection. Do **not** copy the daemon's remote auth key into this env
file: it is unnecessary and dependency logs must never receive it.

The two `*_SOURCE` values feed the engine's NSFW resolution. It decides per
board, highest precedence first: the operator override in
`config/nsfw-overrides.json` → the board's own `features.safeForWork` → its
5chan directory's verdict (`DIRECTORY_DEFAULTS_SOURCE`, the directories-defaults
list keyed by directory code) → inference from flagged content. The overrides
file is a JSON array (`[]` when empty) of bare addresses or
`{ "address": "…", "nsfw": false, "reason": "…" }` objects; the engine watches
it like the blocklist, so a copied file applies within about a minute with no
restart.

Pull the pinned engine image and start:

```bash
cd /opt/5archive
docker compose pull && docker compose up -d
```

Verify:

```bash
docker compose logs -f server        # crawler should connect to the daemon
curl -s http://127.0.0.1:4000/api/health

# CORS allowlist: the first three origins must be echoed back; the last must not.
# The engine defaults to `*` when ALLOWED_ORIGINS is unset, so this is the check
# that catches a missing, misspelled, or unexported env var — without it, an
# open API looks identical to a correctly configured one.
for o in https://5chan.app https://5archive.org https://5chan.localhost https://unlisted.example; do
  printf '%s -> ' "$o"
  curl -sS -D - -o /dev/null -H "Origin: $o" \
    'https://api.5archive.org/api/search?q=test&limit=1' \
    | grep -i '^access-control-allow-origin:' || echo '(none — correctly blocked)'
done
```

Notes:

- The container uses **host networking** (`network_mode: host`) so
  `ws://localhost:9138` reaches the daemon on the host's loopback; the API
  itself binds `127.0.0.1:4000` only (`HOST=127.0.0.1`).
- Docker selects the engine by the digest in `docker-compose.yml`. Changing
  only the tag leaves the old image in service. See §5 to check the running image.
- `config/` is bind-mounted read-only into the container and is **not** part of
  the image: an image upgrade never changes it, and a changed config file must
  be `scp`'d to `/opt/5archive/config/` on its own. `communities.json` needs
  `docker compose restart server` afterwards; the blocklist and NSFW overrides
  are picked up live.
- SQLite data persists in the `5archive_data` Docker volume.

## 2. Caddy vhost (on the same VPS)

The host runs Caddy as the systemd `caddy` service with `/etc/caddy/Caddyfile`.
Back it up, add one vhost (matching the style of the existing site blocks),
validate, then reload:

```caddy
# 5archive — 5chan archiver API/crawler (-> 127.0.0.1:4000)
api.5archive.org {
	encode zstd gzip
	# Public snapshots (DEPLOY.md §6)
	redir /snapshots /snapshots/
	handle_path /snapshots/* {
		root * /srv/5archive-snapshots
		file_server browse {
			hide .*
		}
	}
	handle {
		reverse_proxy 127.0.0.1:4000
	}
}
```

```bash
cp /etc/caddy/Caddyfile /etc/caddy/Caddyfile.bak-5archive
# …edit…
caddy validate --config /etc/caddy/Caddyfile
systemctl reload caddy    # reload, never restart — other sites run here
```

Caddy fetches the TLS cert automatically once the DNS record below exists
(the record must be DNS-only/grey-cloud so the ACME challenge reaches Caddy).

## 3. Cloudflare DNS (zone: 5archive.org)

| Type | Name | Value | Proxy |
|------|------|-------|-------|
| A | `api` | `91.234.199.189` | **DNS only (grey cloud)** — Caddy does TLS |
| A | `@` | `76.76.21.21` | DNS only (standard Vercel apex) |
| CNAME | `www` | `cname.vercel-dns.com` | DNS only |

## 4. Vercel — web UI (5archive.org)

The web UI is **this repo's `webui/`** — a vendored fork of the engine's
webui (see `webui/README.md` for provenance). Deploy it with the Vercel CLI;
no cloning the engine repo.

The live project is `toms-projects-2188af94/5archive` (tomcasaburi's Vercel
account). It is connected to `bitsocialforge/5archive`, with `webui/` as the
project root and `master` as the production branch. Pushing `master` triggers a
production deployment. The CLI remains available for manual fallback deploys.

```bash
cd webui
vercel link --yes --project 5archive    # root = this dir
vercel deploy --prod --yes
```

Set the environment variables (production). These are the **actual names the
webui reads** (`webui/lib/api.ts`, `webui/lib/site.ts`):

| Var | Value | Meaning |
|-----|-------|---------|
| `INDEXER_API` | `https://api.5archive.org` | API base URL (SSR fetches) |
| `SITE_NAME` | `5archive` | Site name in titles and footer |
| `SITE_BADGE` | *(empty string)* | No badge — title is just "5archive" |
| `SITE_URL` | `https://5archive.org` | Canonicals, OpenGraph, robots, sitemaps |
| `BRAND_TEXT` | `A Bitsocial Forge product` | Footer attribution line |
| `BRAND_URL` | `https://bitsocialforge.com` | Footer attribution link |
| `CONTACT_EMAIL` | `abuse@5archive.org` | Takedown/abuse contact on the `/legal` page (content policy + takedown instructions, linked from the footer). |
| `SNAPSHOTS_URL` | `https://api.5archive.org/snapshots/latest/` | Downloadable snapshot (§6). Adds the Snapshots section to `/legal` and a footer link; unset hides both. |
| `SHOW_NSFW` | `true` | Search includes NSFW results. The UI sends this on every query; unset (= `false`, the code default) inherits the API's safe default and hides the boards that are NSFW by design (`/b/`, `/pol/`, `/wg/`…), which on an imageboard archive is a regression, not a safeguard. |
| `UPSTREAM_NAME` | `5chan` | The live network this archive mirrors. Both `UPSTREAM_*` vars must be set or no links back to 5chan render at all. |
| `UPSTREAM_URL` | `https://5chan.app` | Origin used to build those links (`#/<board>/thread/<cid>`). |

```bash
printf '%s' "https://api.5archive.org" | vercel env add INDEXER_API production
# …same pattern for the rest; for the empty SITE_BADGE use:
echo '' | vercel env add SITE_BADGE production
```

Deploy and attach the domains:

```bash
vercel deploy --prod --yes
vercel domains add 5archive.org
vercel domains add www.5archive.org
```

Verify: `https://5archive.org` renders board list and search results (SSR —
view-source should contain post content), `/robots.txt` and `/sitemap.xml`
respond, and browser calls to `https://api.5archive.org` pass CORS.

## 5. Updates

`config/` is a bind mount, not part of the image: an image upgrade never ships a
config change, and a config change never needs an image pull — copy the file
and, where noted, restart.

| What changed | Do |
|--------------|----|
| Board list (5chan directories) | `node --experimental-strip-types scripts/build-communities.mts`, `scp -r config root@91.234.199.189:/opt/5archive/`, then `ssh root@91.234.199.189 'cd /opt/5archive && docker compose restart server'`. The same run rewrites `webui/lib/directories.json` (the directory-code URL map) — commit it and redeploy the web UI |
| Takedown blocklist | Edit `config/blocklist.json` (see README), then `scp config/blocklist.json root@91.234.199.189:/opt/5archive/config/` — the engine watches the file and applies it within ~a minute, **no restart**. The copy also unpublishes and regenerates the snapshot (§6); check with `journalctl -u 5archive-snapshot.service -n 20` |
| Snapshot job | `scp -r ops/snapshot root@91.234.199.189:/opt/5archive/ops/`; if a unit file changed, copy it to `/etc/systemd/system/` and `systemctl daemon-reload` |
| NSFW overrides | Edit `config/nsfw-overrides.json` (JSON array, `[]` when empty), then `scp config/nsfw-overrides.json root@91.234.199.189:/opt/5archive/config/` — watched like the blocklist, **no restart** |
| Engine (server) | Update both the tag and digest as described below, commit, `scp docker-compose.yml root@91.234.199.189:/opt/5archive/`, then `ssh root@91.234.199.189 'cd /opt/5archive && docker compose pull && docker compose up -d'`. Verify the running image as shown below. |
| Web UI | Edit `webui/` in this repo and push `master` for the normal Git-triggered production deployment. For a manual fallback, run `vercel deploy --prod` from `webui/`. Engine-webui upstream improvements are ported into `webui/` manually — there is no automatic sync. |
| This repo's compose/env conventions | `scp docker-compose.yml` to `/opt/5archive/` and `docker compose up -d` |

### Verify the engine image

Before copying the Compose file, select a [release](https://github.com/bitsocialnet/bitsocial-indexer/releases)
and inspect its tag. Use the top-level `Digest` of the index. Check it against
the digest printed by that tag's successful `build-and-push` workflow. Replace
both parts of `image:` with `ghcr.io/bitsocialnet/bitsocial-indexer:vX.Y.Z@sha256:…`.

```bash
docker buildx imagetools inspect ghcr.io/bitsocialnet/bitsocial-indexer:vX.Y.Z
```

After pulling and starting the service, compare the running container's image
ID with the local image selected by the pinned digest. Run this from
`/opt/5archive` on the VPS. A failed command or unequal IDs means the
deployment has not been verified.

```bash
(
  set -e
  ref=$(docker compose config --images server)
  expected=$(docker image inspect --format '{{.Id}}' "$ref")
  running=$(docker inspect --format '{{.Image}}' "$(docker compose ps -q server)")
  test -n "$expected" && test "$running" = "$expected"
)
```

## 6. Snapshots (api.5archive.org/snapshots/)

A downloadable copy of the archive, produced by the engine's snapshot export
(engine README, "Snapshots"): `comments.jsonl.gz`, `communities.jsonl.gz` and
`manifest.json`, holding exactly what the API serves. `ops/snapshot/` runs it:

- `5archive-snapshot.sh` runs the export in a one-off container of the pinned
  server image (`docker compose run`), so it uses the live database and
  `config/blocklist.json` with the same engine version as the server. The new
  snapshot becomes `/srv/5archive-snapshots/latest` and every older one is
  deleted. If the blocklist changed since the published snapshot, that snapshot
  is unpublished **before** regenerating, so a failed run leaves no snapshot
  rather than one with taken-down content in it.
- `5archive-snapshot.timer` runs it daily at 04:20 UTC (plus up to 15 min).
- `5archive-snapshot.path` runs it whenever `config/blocklist.json` changes, so
  a takedown reaches the download within seconds of the `scp`.
- Caddy serves `/srv/5archive-snapshots` under `/snapshots/` (vhost in §2).

Install:

```bash
scp -r ops/snapshot root@91.234.199.189:/opt/5archive/ops/
ssh root@91.234.199.189
cp /opt/5archive/ops/snapshot/5archive-snapshot.{service,timer,path} /etc/systemd/system/
systemctl daemon-reload
systemctl start 5archive-snapshot.service      # first snapshot, ~5 s
systemctl enable --now 5archive-snapshot.timer 5archive-snapshot.path
```

Verify:

```bash
journalctl -u 5archive-snapshot.service -n 20
curl -s https://api.5archive.org/snapshots/latest/manifest.json
systemctl list-timers 5archive-snapshot.timer
```

Content taken down after someone downloaded a snapshot stays in their copy;
the `/legal` page says so.
