# Constable State Scribe

Internal research tool for the Fitzwilliam Museum. Designed for annotating and comparing ultra-high-resolution HIROX DeepZoom mezzotint print images across multiple states — documenting the iterative collaborative process between John Constable and David Lucas.

---

## Overview

Mezzotint print series like those produced by Constable and Lucas went through 20–25 distinct states as the plate was reworked over time. This tool allows researchers to:

- View any state at full HIROX tile resolution in the browser
- Annotate specific regions with notes and change-type tags
- Create **linked annotation pairs** across two states to document the same region in both (auto-numbered `LA001`, `LA002`…)
- Compare any two states side-by-side with synced pan/zoom
- Customise **annotation visual settings** — opacity, outline-only mode, colour by change type or tag, visibility filters
- Record **structured metadata and free-text notes** per state and per series
- Export all annotation data as CSV and a ZIP archive with JPEG crops, metadata, and a SHA-256 manifest

---

## Stack

| Layer | Technology |
|-------|------------|
| Backend | Python 3.11+ · FastAPI · Uvicorn · Pillow |
| Frontend | Vanilla JS ES Modules (no build step) |
| Tile rendering | OpenSeadragon 6.x (vendored 6.0.2) — DeepZoom `.dzi` tile streaming |
| Annotation drawing | Annotorious 3.x OSD plugin (vendored) |
| Data | JSON files on disk alongside image pyramids |

---

## Prerequisites

- Python 3.11 or later
- A Windows or macOS desktop with an internet connection (used only to check for updates — the tool works offline once installed)
- HIROX DeepZoom image pyramids (`.dzi` + `_files/` tile directories), either on local disk or on a mapped network drive

The Fitzwilliam deployment reads pyramids over SMB from the University research file store, not from local disk. Network drives work, but per-tile read latency is the bottleneck — see the `tile_cache` setting in `config.toml.example`, which re-serves each tile from local temp storage after its first read.

---

## Setup

Museum staff should download the latest version from the
[Releases page](https://github.com/TAHPaul/constable-state-scribe/releases/latest)
("Source code (zip)") and unzip it somewhere permanent — not from the green "Code" button,
which gives unreleased work in progress.

### Museum staff (Windows)

1. Double-click **`install-windows.bat`** — creates the `.venv` and installs dependencies once.
2. Copy `config.toml.example` to `config.toml` and set `image_root` to the path of your HIROX images.
3. Double-click **`start-windows.bat`** to launch. Your browser opens automatically at `http://localhost:8000`.

### Museum staff (macOS)

1. Run **`./install-mac.sh`** in Terminal — creates the `.venv` and installs dependencies once.
2. Copy `config.toml.example` to `config.toml` and set `image_root`.
3. Double-click **`start-mac.sh`** (or run it from Terminal) to launch.

### Developers

```bash
git clone https://github.com/TAHPaul/constable-state-scribe.git
cd constable-state-scribe
python3 -m venv .venv
source .venv/bin/activate          # macOS / Linux
# .venv\Scripts\activate           # Windows
pip install -r requirements.txt
cp config.toml.example config.toml  # then edit image_root
uvicorn server.main:app --reload --port 8000
```

Then open **http://localhost:8000** in your browser.

---

## Updating

### For museum staff — nothing to do

The tool updates itself. Each time you start it, it checks for a newer published version and installs it before opening. You will see a line like `Updating to v2.1...` in the black window. Your `config.toml` and your annotations are never touched.

If there is no internet, or GitHub cannot be reached, it says so and starts the version you already have. **You can always keep working.**

**If the tool breaks right after it updated:** double-click **`rollback-windows.bat`** (or run `./rollback-mac.sh`). That puts the previous version back. It will not re-install the broken version — it waits for a newer one.

### For the maintainer — publishing an update

Pushing to `main` changes nothing on curators' machines. That is deliberate: you can commit freely, and nothing reaches a desk until you publish a release.

```bash
gh release create v2.1 --notes "What changed"
```

Curators pick it up the next time they start the tool.

Notes on how this works:

- Updates come from the **latest GitHub release**, never from `main`.
- If a `.git` directory is present, the updater does nothing — so a developer clone never overwrites itself. There is no flag to set.
- The updater backs up the current install to `.backup-previous/` before replacing anything, verifies the download contains `server/main.py` and `frontend/index.html` before touching the install, and restores the backup if the result looks wrong.
- `requirements.txt` is hashed before and after; dependencies are reinstalled only when it actually changed.
- `server/`, `frontend/` and `tests/` are replaced wholesale rather than copied over, so files you delete upstream also disappear on curators' machines.

Since curators run releases rather than `main`, test a release candidate before announcing it — a broken release reaches everyone at once, which is the flip side of no longer having to visit each machine.

To exercise the update logic without publishing anything, run:

```bash
./tests/test_updater.sh
```

It serves a fake GitHub API and release zipball locally and checks that an update applies, that `config.toml` survives, that upstream-deleted files disappear, that corrupt or incomplete downloads leave the install untouched, that rollback restores rather than merges, that an unreachable API still launches the tool, and that a git clone never self-updates. macOS/Linux only — it covers `launch.sh`, not `launch.ps1`, so the Windows launcher still needs the manual checks above.

---

## Organising Your Image Directory

The server auto-discovers series and states from the directory structure:

```
image_root/
├── series-name-1/                  ← one directory per print series
│   ├── state-01/                   ← one directory per state
│   │   ├── image.dzi               ← DeepZoom descriptor
│   │   └── image_files/            ← tile pyramid
│   ├── state-02/
│   │   └── ...
│   └── annotations.json            ← created automatically on first annotation
├── series-name-2/
│   └── ...
└── project.json                    ← created automatically; stores state order + vocabulary
```

- A directory is a **series** if it is a non-hidden immediate subdirectory of `image_root`.
- A directory is a **state** if it is an immediate subdirectory of a series directory that contains at least one `.dzi` file.
- Directory names become the series/state IDs displayed in the UI.

---

## Using the Tool

### Series and state navigation

- The **series dropdown** in the top bar lists all discovered series.
- The **filmstrip** at the bottom shows thumbnails of every state in order. Click one to load it.
- Click **Reorder States** to drag states into the correct sequence — annotations always stay linked to their original state regardless of display order.

### Annotations

- Click the **□ rectangle** button and draw a box to place an independent annotation (`IA`-prefixed).
- In comparison mode, drawing a rectangle when both panes are loaded creates a **linked annotation pair** (`LA`-prefixed) on both states simultaneously.
- Resize or move a linked shape — the partner box syncs automatically.
- Titles are auto-assigned (`LA001`, `IA001`…) if left blank; unique within a series.

### Comparison mode

Click **Compare** to split the view. **Ctrl+click** (or **Cmd+click** on macOS) a filmstrip thumbnail to load it in the right pane. Both panes stay in sync as you pan or zoom.

### Annotation visual settings

Click the **⚙** button to open the settings panel:

- **Opacity** slider, **Outline only** toggle
- **Colour mode** — by change type (each tag group gets a distinct colour) or by tag (click a swatch to open a colour picker)
- **Visibility** toggles — show/hide linked or independent annotations, filter to current state only
- Settings persist to `localStorage` across sessions.

### State and series notes

Click the **📝 notes icon** to open the notes panel:

- **Metadata tab** — structured fields (Shirley catalogue ref, paper type, condition, inking, watermark, edition/proof)
- **Notes tab** — free-text observations for the current state
- **Series tab** — notes that apply to the whole print series
- The panel updates automatically when you switch states.

### Export

The export panel is in the **sidebar** (scroll down if needed):

- Choose scope: **Whole series** or **This state**
- Choose quality: **Low / Medium / High** (affects JPEG crop file size)
- **Export CSV** — annotations spreadsheet
- **Export ZIP** — full archive: annotations CSV, JPEG crops, structured metadata, `README.txt`, and a SHA-256 `manifest.txt`

---

## Annotation Data

Annotations are stored in `annotations.json` alongside the series images. The v2 format wraps records in a keyed object alongside notes and metadata:

```json
{
  "_version": 2,
  "annotations": [
    {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "type": "rectangle",
      "state_id": "state-03",
      "series_id": "spring",
      "coords": { "x": 1240, "y": 880, "w": 320, "h": 180 },
      "linked_annotation_id": "6ba7b810-9dad-11d1-80b4-00c04fd430c8",
      "fields": {
        "title": "LA001",
        "note": "Subtle tone shift in foreground",
        "tags": ["burnishing", "reworking"]
      },
      "created": "2026-05-07T14:32:11.421Z",
      "modified": "2026-05-07T14:45:02.017Z"
    }
  ],
  "state_notes": {},
  "series_notes": ""
}
```

- Coordinates are stored in **image pixel space** — independent of zoom level or screen resolution.
- Writes are atomic (`annotations.json.tmp` → `os.replace()`).
- Old v1 flat-list files are auto-migrated to v2 format on first save — no manual conversion needed.

---

## API Reference

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/series` | List all series |
| `GET` | `/api/series/{id}/states` | List states in saved order |
| `GET` | `/thumbnail/{series_id}/{state_id}` | Serve a thumbnail JPEG |
| `GET` | `/api/series/{id}/annotations` | Get all annotations for a series |
| `POST` | `/api/series/{id}/annotations` | Create an annotation |
| `PUT` | `/api/series/{id}/annotations/{annotation_id}` | Update an annotation |
| `DELETE` | `/api/series/{id}/annotations/{annotation_id}` | Delete an annotation |
| `GET` | `/api/series/{id}/notes` | Get state and series notes |
| `PUT` | `/api/series/{id}/notes` | Save state or series notes |
| `GET` | `/api/project-json` | Get project.json (vocabulary, settings, state order) |
| `PUT` | `/api/project-json` | Update project.json |
| `GET` | `/api/export/csv/{series_id}` | Download annotations CSV |
| `GET` | `/api/export/zip/{series_id}` | Download full ZIP archive |

Tile files are served from `image_root` via the `/tiles` static mount. Interactive API docs at **http://localhost:8000/docs**.

---

## Project Structure

```
constable-state-scribe/
├── config.toml              ← local config (gitignored — copy from example)
├── config.toml.example
├── requirements.txt
├── install-mac.sh           ← one-time setup (macOS)
├── install-windows.bat      ← one-time setup (Windows)
├── start-mac.sh             ← launch server (macOS)
├── start-windows.bat        ← launch server (Windows)
├── USER_GUIDE.md            ← end-user reference guide
├── server/
│   ├── main.py              ← FastAPI app, lifespan, route registration
│   ├── config.py            ← settings loaded from config.toml
│   ├── models.py            ← Pydantic models
│   └── routes/
│       ├── series.py        ← series/state listing, thumbnail serving
│       ├── project.py       ← project.json CRUD
│       ├── annotations.py   ← annotation CRUD, auto-numbering, v2 migration
│       └── export.py        ← CSV and ZIP export with JPEG tile crops
├── tests/
│   └── test_export_helpers.py
└── frontend/
    ├── index.html
    ├── vendor/
    │   ├── openseadragon.min.js
    │   ├── annotorious-openseadragon.js
    │   └── annotorious-openseadragon.css
    └── src/
        ├── main.js          ← app entry point, wires everything together
        ├── vis-settings.js  ← annotation visual settings (opacity, colour, visibility)
        ├── notes.js         ← state and series notes panel
        ├── export.js        ← export panel (scope, quality, download triggers)
        ├── api/
        │   └── client.js    ← fetch wrappers for all API endpoints
        ├── viewer/
        │   ├── single.js    ← OSD viewer creation, coordinate validation
        │   └── sync.js      ← comparison mode viewport sync (flag-guard)
        ├── series/
        │   ├── browser.js   ← series dropdown
        │   ├── filmstrip.js ← thumbnail filmstrip
        │   └── reorder.js   ← drag-and-drop state reorder modal
        ├── annotations/
        │   ├── store.js     ← in-memory annotation cache
        │   ├── overlay.js   ← Annotorious integration, shape drawing, style
        │   ├── form.js      ← annotation placement/edit form panel
        │   ├── sidebar.js   ← annotation list sidebar
        │   └── undo.js      ← session undo/redo command stack
        └── styles/
            ├── tokens.css
            ├── layout.css
            ├── filmstrip.css
            ├── reorder.css
            ├── annotation.css
            ├── sidebar.css
            ├── comparison.css
            ├── vis-settings.css
            ├── notes.css
            ├── export.css
            └── debug.css
```

---

## Roadmap

| Phase | Status | Description |
|-------|--------|-------------|
| 1 — Foundation | ✓ Complete | FastAPI server, tile serving, OSD viewer, series/state browser, filmstrip, reordering |
| 2 — Annotation and Comparison | ✓ Complete | Annotation CRUD, sidebar, comparison mode, viewport sync, linked annotations, pop-out sidebar |
| 3 — Export | ✓ Complete | CSV export, ZIP archive with JPEG tile crops, scope toggle, README.txt |
| 4 — Data Foundation | ✓ Complete | Annotation ID deduplication, linked-pair title repair, resize sync, OSD tuning |
| 5 — Annotation Visual Settings | ✓ Complete | Opacity, outline-only, colour-by-type/tag, visibility filters, localStorage persistence |
| 6 — State and Series Notes | ✓ Complete | Structured metadata fields, free-text state notes, series notes, dirty-state guard |
| 7 — Export Restructure | ✓ Complete | Quality selector, structured metadata CSV, SHA-256 manifest, corrected tile-overlap stitching |
| 8 — Verification and Documentation | ✓ Complete | Code-proof audit (VER-01/02), USER_GUIDE.md v2 restructure (VER-03) |

---

## Notes for Developers

- `config.toml` is gitignored. Never hardcode `image_root`; always use `get_settings().image_root`.
- All annotation coordinates are stored in **image pixel space**. Use `viewerElementToImageCoordinates()` at capture and `imageToViewerElementCoordinates()` at display.
- All JSON writes use `os.replace()` for atomicity (write `.tmp` → rename).
- The `safe_path()` function in `server/routes/series.py` guards all file access against path traversal (raises HTTP 400).
- API routers must be registered before `app.mount()` calls in `server/main.py` — the root static mount intercepts everything if registered first.
- `setStyle` must reach both Annotorious instances (`_anno` in `overlay.js` and `annoRight` in `main.js`) when visual settings change — never replace the style function closure, mutate the shared params object.
- A clean integration seam is reserved for a future image registration algorithm (applied mathematics department collaboration). Do not build registration in any phase.
