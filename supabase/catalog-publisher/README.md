# Public catalogue publishing and client loading

Supabase remains authoritative for existing admin CRUD, accounts, permissions, and personal learning state. Published public browsing snapshots are served from R2 at `data/public-catalog/v1/`. User-facing readers on main prefer these snapshots, validate their envelopes, and fall back to the existing database reads if unavailable. The publisher never overwrites the Actions-owned video-study catalog-v2.json or Little Fox resources.

## Snapshot groups

| Group | Contents |
| --- | --- |
| movies-animated, movies-kids, movies-documentary, movies-animation | Public film or series browse summaries, not full episode/source payloads |
| books, magazines | Public book rows and shelf ordering/tombstones, without owner UUIDs |
| video-study-legacy | Published legacy course index only |
| playback-config | Existing public playback configuration; real playback rechecks live settings |

Database statement triggers mark affected groups dirty, with a 60-second debounce. The cron dispatcher checks once per minute and invokes the worker only when a group is due. A single worker lease prevents concurrent writes, and a failed job retries after five minutes. Dispatch authentication uses a private one-time ticket that expires after two minutes and is consumed by the service-only claim RPC. R2 keys stay in server-side Edge Function secrets. Each upload is verified using signed and public readback. A successful publish records the revision and content version.

Configure `R2_ENDPOINT`, `R2_BUCKET`, `R2_WRITE_ACCESS_KEY_ID`, and `R2_WRITE_SECRET_ACCESS_KEY` in Supabase Edge Function secrets (bucket-scoped access). Never commit or paste credential values. Existing `R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY` are supported as fallback names.

## Live rollout status — 2026-12-09

- DB migrations 20261209093831 and 20261209093859 installed the publisher and dispatcher. The initial attempt correctly recorded missing R2 configuration. After the owner configured secrets, all eight snapshots were successfully published and read back; cron is active.
- Migration 20261209124129 replaced static dispatch credentials with expiring single-use tickets. A controlled republication of the empty legacy video-study group completed HTTP 200, revision 2/2, no errors, and zero remaining tickets. All 8 groups were current. Idle dispatcher returned null. The claim RPC remains executable by service_role only; the new private ticket table has RLS.
- GPT R2 resource bridge separately completed a test JSON write and readback hash verification in its restricted prefix. No real course was replaced by that probe.
- Main branch frontend changes: public film/course/reading catalogues prefer R2; public snapshots are validated and cached with a 60-second freshness window; small snapshots survive app restart; admin writes invalidate same-device cached public groups and temporarily use live DB; personal and admin data remain live where needed. Playback configuration uses R2 during browse and live settings during playback. A missing live published title cannot be opened solely from an old browse snapshot.
- Home shelves load independently; personal state is not on the public shelf's critical path. Cloud sync avoids full rerenders of active learning pages. The ordinary magazine shelf and mobile home avoid an unrelated Little Fox episode-PDF index request.
- JavaScript syntax and targeted mocked behavior were verified for these changes. Full browser/Android integration testing and real-device timings are outstanding. Production Netlify deploy and APK build were not started; changes are in main, not yet installed on user devices.

The existing manual sync-movie-library-r2.yml workflow exports a different path, `data/movie-library-published.json`, and is not the automatic writer for these eight groups. Do not wire multiple writers to the same keys. No Netlify deployment or APK build is needed for later resource-only updates once the new reader has been deployed or installed.
