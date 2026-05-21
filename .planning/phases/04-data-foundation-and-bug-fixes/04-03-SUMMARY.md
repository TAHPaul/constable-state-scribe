# 04-03 SUMMARY — PERF-01: OSD Tile-Load Tuning

**Status:** complete

## What was done

Applied PERF-01 OSD tile-load tuning parameters to `frontend/src/viewer/single.js`.
The `createViewer()` factory is shared by both left and right viewer instances, so all
changes apply automatically to both viewers in comparison mode.

## Changes made

File: `frontend/src/viewer/single.js`

- `blendTime` changed from `0.1` to `0` — instant tile appearance; no crossfade delay for
  researchers stepping through states rapidly.
- Added six new constructor params after `showSequenceControl: false`:
  - `imageLoaderLimit: 4` — limits concurrent tile requests; prevents SMB stalls from many
    parallel file opens.
  - `maxImageCacheCount: 500` — holds more tiles in browser memory; reduces re-fetch when
    panning/zooming across 20+ states.
  - `immediateRender: true` — shows coarser tiles immediately while fine tiles load; critical
    on slow network/SMB paths.
  - `timeout: 60000` — 60 s per tile job; SMB latency spikes can exceed the 30 s OSD default.
  - `tileRetryMax: 2` — retries failed tiles twice; SMB transient errors typically recover.
  - `tileRetryDelay: 1000` — 1 s between retries.

## Verification results

```
ALL CHECKS PASSED
SYNTAX OK
```

Checks verified:
- imageLoaderLimit: 4 — PASS
- maxImageCacheCount: 500 — PASS
- immediateRender: true — PASS
- blendTime: 0, — PASS
- timeout: 60000 — PASS
- tileRetryMax: 2 — PASS
- tileRetryDelay: 1000 — PASS
- NOT blendTime: 0.1 — PASS
- NOT imageLoaderLimit: 0 — PASS
- node --check (syntax) — PASS

## Commit

fa88b87
