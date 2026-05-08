# Constable State Scribe

Internal research tool for the Fitzwilliam Museum. Designed for annotating and comparing ultra-high-resolution HIROX DeepZoom mezzotint print images across multiple states — documenting the iterative collaborative process between John Constable and David Lucas.

---

## Overview

Mezzotint print series like those produced by Constable and Lucas went through 20–25 distinct states as the plate was reworked over time. This tool allows researchers to:

- View any state at full HIROX tile resolution in the browser
- Annotate specific regions with notes and change-type tags
- Compare any two states side-by-side with synced pan/zoom
- Link annotations across states to document the same region across the collaboration
- Export all annotation data as CSV and a ZIP archive with thumbnail images

---

## Stack

| Layer | Technology |
|-------|------------|
| Backend | Python 3.11+ · FastAPI · Uvicorn |
| Frontend | Vanilla JS ES Modules (no build step) |
| Tile rendering | OpenSeadragon 4.x (vendored) — DeepZoom `.dzi` tile streaming |
| Annotation drawing | Annotorious 3.x OSD plugin (vendored) |
| Data | JSON files on disk alongside image pyramids |

---

## Prerequisites

- Python 3.11 or later
- HIROX DeepZoom image pyramids (`.dzi` + `_files/` tile directories) on local disk

---

## Setup

### 1. Clone the repository

```bash
git clone https://github.com/TAHPaul/constable-state-scribe.git
cd constable-state-scribe
```

### 2. Create and activate a virtual environment

```bash
python3 -m venv .venv
source .venv/bin/activate      # macOS / Linux
# .venv\Scripts\activate       # Windows
```

### 3. Install dependencies

```bash
pip install -r requirements.txt
```

### 4. Configure the image root

Copy the example config and edit it to point at your images:

```bash
cp config.toml.example config.toml   # if example exists, otherwise create config.toml
```

`config.toml`:

```toml
image_root = "/absolute/path/to/your/hirox/images"
port = 8000
```

`image_root` must point to the directory that contains your print series folders. The server will refuse to start if it does not exist.

### 5. Organise your image directory

The server auto-discovers series and states from the directory structure:

```
image_root/
├── series-name-1/                  ← one directory per print series
│   ├── state-01/                   ← one directory per state
│   │   ├── image.dzi               ← DeepZoom descriptor
│   │   └── image_files/            ← tile pyramid
│   │       ├── 0/
│   │       ├── 1/
│   │       └── ...
│   ├── state-02/
│   │   └── ...
│   └── annotations.json            ← created automatically on first annotation
├── series-name-2/
│   └── ...
└── project.json                    ← created automatically; stores state order + vocabulary
```

- A directory is treated as a **series** if it is a non-hidden immediate subdirectory of `image_root`.
- A directory is treated as a **state** if it is an immediate subdirectory of a series directory that contains at least one `.dzi` file.
- Directory names become the series/state IDs displayed in the UI.

### 6. Start the server

```bash
uvicorn server.main:app --reload --port 8000
```

Then open **http://localhost:8000** in your browser.

---

## Using the Tool

### Series and state navigation

- The **series dropdown** in the top bar lists all discovered series. Select one to load it.
- The **filmstrip** at the bottom shows thumbnail images of every state in the series in order.
- Click a filmstrip thumbnail to load that state in the main viewer.
- The **state label** in the top bar shows the currently open state.

### Viewing images

- **Pan**: click and drag anywhere on the image.
- **Zoom**: scroll wheel, or pinch on a trackpad.
- **Reset**: click the **⌂ Reset** button (top-right of viewer) to return to fit-to-viewer.

### Reordering states

If the sequence of states is not yet established, you can reorder them:

1. Click **Reorder States** in the top bar.
2. Drag the state rows into the correct order.
3. Close the modal — the new order is saved automatically and the filmstrip updates immediately.

The order is persisted to `project.json` in `image_root`.

---

## Annotations

### Placing an annotation

1. Click the **rectangle tool** button (□) in the toolbar.
2. Draw a rectangle over the region of interest on the image. Navigation (pan/zoom) is disabled while the tool is active.
3. The **annotation form** slides open in the sidebar.
4. Fill in any combination of:
   - **Title** — short label for sidebar scanning (auto-assigned as `IA001`, `IA002`… if left blank)
   - **Note** — free-text observation
   - **Change type** — one or more tags from the vocabulary (e.g. *burnishing*, *reworking*, *degradation*). Type a new tag and press Enter to add it to the vocabulary.
5. Click **Save Annotation**.

### Editing and deleting annotations

- Click any annotation shape on the image, or click its entry in the **sidebar list**, to open the edit form.
- Edit the title, note, or tags and click **Save Annotation**.
- To delete, click **Delete** in the form footer and confirm.
- Annotations can also be **moved or resized** by dragging the shape on the image — changes persist automatically.

### Sidebar

The **right-hand sidebar** always shows all annotations for the current state.

- Click any item in the list to **jump the viewer** to that annotation's location.
- Click **⤢** (top-right of sidebar) to **pop the sidebar out** into a separate window — useful when working with a second monitor so the full-width tile view is kept on the primary screen. The pop-out stays in sync via the browser's `BroadcastChannel` API.

---

## Comparison Mode

### Entering comparison mode

Click the **Compare** button in the top bar. The viewer splits into two equal panes. The left pane already shows the current state.

### Loading a state into the right pane

**Ctrl+click** (or **Cmd+click** on macOS) a filmstrip thumbnail to load that state into the right pane. The top bar label updates to show both states (e.g. `state-01 | state-03`).

### Synced viewport

Panning or zooming in either pane mirrors instantly to the other. The sync uses a flag-guard to prevent feedback loops.

### Active pane

Click anywhere in a pane to make it **active** (highlighted border). The sidebar shows annotations for both panes simultaneously in comparison mode, divided into left and right sections.

### Linked annotations

When both panes have a state loaded, drawing a rectangle creates a **linked annotation pair** — one annotation record on each state at the same image-space coordinates.

- Both records share the same label (`LA001`, `LA002`…).
- The annotation form opens for the left record immediately after drawing. The right record can be edited separately by clicking its shape.
- Editing the title of one linked record syncs the title to its partner automatically.
- Moving or resizing a linked shape syncs the coordinates to its partner.
- Linked annotations in the sidebar show the partner's title and state name.

### Independent annotations in comparison mode

If only the left pane has a state loaded (no Ctrl+click yet), annotations placed are independent (`IA`-prefixed) and belong only to the left state.

### Exiting comparison mode

Click **Compare** again to return to single-view. The right pane and its viewer are destroyed; the left pane remains.

---

## Annotation Data

Annotations are stored in `annotations.json` alongside the series images:

```json
[
  {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "type": "rectangle",
    "state_id": "state-03",
    "series_id": "spring",
    "coords": { "x": 1240, "y": 880, "w": 320, "h": 180 },
    "linked_annotation_id": "6ba7b810-9dad-11d1-80b4-00c04fd430c8",
    "fields": {
      "title": "LA001",
      "note": "Subtle tone shift in foreground — plate reworked between these states",
      "tags": ["burnishing", "reworking"]
    },
    "created": "2026-05-07T14:32:11.421Z",
    "modified": "2026-05-07T14:45:02.017Z"
  }
]
```

- Coordinates are stored in **image pixel space** — independent of zoom level or screen resolution.
- Writes are atomic (`annotations.json.tmp` → `os.replace()` — no partial writes).
- One `annotations.json` per series directory; contains annotations for all states in that series.

---

## Vocabulary and Custom Fields

The **change-type tag vocabulary** is stored in `project.json` at `image_root/project.json`. It ships with defaults (`burnishing`, `reworking`, `degradation`) and grows automatically when you add custom tags inline during annotation.

Annotation fields (title, note, tags) are defined in `project.json`'s `annotation_fields` array. New fields can be added to that array without any code change — the form renders them dynamically.

---

## Debug Overlay

A coordinate debug overlay is available for validating that annotations are stored in correct image-space coordinates:

- **URL parameter:** add `?debug=coords` to the URL
- **Keyboard:** `Ctrl+Shift+D` toggles the overlay on/off

The overlay shows the current viewport coordinates as you move the mouse.

---

## API Reference

The FastAPI backend exposes the following endpoints:

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/series` | List all series |
| `GET` | `/api/series/{id}/states` | List states for a series (in saved order) |
| `GET` | `/thumbnail/{series_id}/{state_id}` | Serve a thumbnail JPEG for a state |
| `GET` | `/api/series/{id}/annotations` | Get all annotations for a series |
| `POST` | `/api/series/{id}/annotations` | Create a new annotation |
| `PUT` | `/api/series/{id}/annotations/{annotation_id}` | Update an annotation |
| `DELETE` | `/api/series/{id}/annotations/{annotation_id}` | Delete an annotation |
| `GET` | `/api/project` | Get project.json |
| `PUT` | `/api/project` | Update project.json |

Tile files are served directly from `image_root` via the `/tiles` static mount.

Interactive API docs (Swagger UI) are available at **http://localhost:8000/docs** while the server is running.

---

## Project Structure

```
constable-state-scribe/
├── config.toml              ← local config (gitignored — copy from example)
├── requirements.txt
├── server/
│   ├── main.py              ← FastAPI app, lifespan, route registration
│   ├── config.py            ← settings loaded from config.toml
│   ├── models.py            ← Pydantic models
│   └── routes/
│       ├── series.py        ← series/state listing, thumbnail serving
│       ├── project.py       ← project.json CRUD
│       └── annotations.py   ← annotation CRUD, auto-numbering
└── frontend/
    ├── index.html
    ├── vendor/
    │   ├── openseadragon.min.js
    │   ├── annotorious-openseadragon.js
    │   └── annotorious-openseadragon.css
    └── src/
        ├── main.js          ← app entry point, wires everything together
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
        │   ├── overlay.js   ← Annotorious integration, shape drawing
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
            └── debug.css
```

---

## Roadmap

| Phase | Status | Description |
|-------|--------|-------------|
| 1 — Foundation | Complete | FastAPI server, tile serving, OSD viewer, series/state browser, filmstrip, state reordering |
| 2 — Annotation and Comparison | Complete | Annotation CRUD, sidebar, comparison mode, viewport sync, linked annotations, pop-out sidebar |
| 3 — Export | Planned | CSV export, ZIP archive (thumbnails + CSV + README) |

Export (Phase 3) will add:
- **CSV export** — one row per annotation with columns: ID, type, state(s), tags, note, x/y/width/height, created, modified
- **ZIP archive** — thumbnails cropped from the tile pyramid alongside the CSV, packaged as `{series-id}_{date}.zip`

---

## Notes for Developers

- `config.toml` is gitignored. Never hardcode `image_root`; always use `get_settings().image_root`.
- All annotation coordinates are stored in **image pixel space**. Use `viewerElementToImageCoordinates()` at capture and `imageToViewerElementCoordinates()` at display — never store screen/viewport coordinates.
- All JSON writes use `os.replace()` for atomicity (write `.tmp` → rename).
- The `safe_path()` function in `server/routes/series.py` guards all file access against path traversal (raises HTTP 400).
- API routers must be registered before `app.mount()` calls in `server/main.py` — the root static mount intercepts everything if registered first.
- A clean integration seam is reserved for a future image registration algorithm (applied mathematics department collaboration). Do not build registration in any phase.
