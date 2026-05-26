# State Scribe — User Guide

**State Scribe** is a research tool for viewing and annotating HIROX mezzotint images in your browser.

---

## Table of Contents

- [Starting the App](#starting-the-app)
- [Choosing a Series](#choosing-a-series)
- [Viewing States](#viewing-states)
- [Adding Annotations](#adding-annotations)
- [Editing / Deleting Annotations](#editing--deleting-annotations)
- [Reordering States](#reordering-states)
- [Comparing Two States](#comparing-two-states)
- [Annotation Visual Settings](#annotation-visual-settings)
- [State and Series Notes](#state-and-series-notes)
- [Exporting Annotations](#exporting-annotations)
- [Troubleshooting](#troubleshooting)

---

## Starting the App

| Action | How |
|--------|-----|
| Launch app | Double-click **start-mac.sh** (Mac) or **start-windows.bat** (Windows) in the State Scribe folder — a server window opens; keep it open while you work; your browser opens automatically at `http://localhost:8000` |
| Stop the app | Close the **State Scribe server window** that opened at startup — annotations are saved automatically |
| Change port | Edit `port = 8001` (or any free port) in `config.toml` and re-launch |

> If the browser does not open, type `http://localhost:8000` into Chrome or Edge.

---

## Choosing a Series

| Action | How |
|--------|-----|
| Load a series | Select a series from the **Series** dropdown at the top of the page |

---

## Viewing States

| Action | How |
|--------|-----|
| Load a state | Click its thumbnail in the **filmstrip** at the bottom |
| Pan | Click and drag on the image |
| Zoom | Scroll wheel, or pinch on a trackpad |
| Reset view | Click the **⌂** (Home) button |

---

## Adding Annotations

| Action | How |
|--------|-----|
| Draw an annotation | Click the **□ rectangle** button in the toolbar; draw a box over the area of interest; fill in **Title**, **Note**, and **Change type** in the panel that opens; click **Save Annotation** |
| Create a linked annotation pair | Enter Compare mode; load a second state in the right pane (Ctrl+click on Windows, Cmd+click on Mac); draw a rectangle — State Scribe creates a linked annotation (LA) pair on both states simultaneously at the same image location |
| Auto-numbered IDs | The server assigns IDs automatically in the form LA001, LA002 … (linked) and IA001, IA002 … (independent) — IDs are unique within a series and never repeat |
| Resize a linked annotation | Drag any handle on the annotation in either state — the partner box on the other state updates automatically |

The annotation appears in the **sidebar** on the right. Click any sidebar entry to jump back to it.

---

## Editing / Deleting Annotations

| Action | How |
|--------|-----|
| Edit an annotation | Click the annotation shape on the image, or click its entry in the sidebar; edit the fields and click **Save Annotation** |
| Delete an annotation | Click the annotation shape or sidebar entry; click **Delete** |

---

## Reordering States

| Action | How |
|--------|-----|
| Open reorder modal | Click **Reorder States** in the top bar |
| Move a state | Drag the ⣿ handle to the new position — the order saves automatically |
| Close modal | Click **Done** or press **Escape** |

> Annotations always stay linked to their original image — reordering only changes the display sequence.

---

## Comparing Two States

| Action | How |
|--------|-----|
| Enter comparison mode | Click **Compare** in the top bar — the screen splits into two panes |
| Load right pane | Ctrl+click (Windows) or Cmd+click (Mac) a filmstrip thumbnail to load it in the right pane |
| Sync zoom and pan | Automatic — both panes stay in sync as you pan or zoom either pane |
| Exit comparison mode | Click **Compare** again to return to single-view |
| Create a linked annotation pair | When both panes are loaded, draw a rectangle — State Scribe creates a linked annotation pair at the same image location on both states |

---

## Annotation Visual Settings

| Action | How |
|--------|-----|
| Open settings panel | Click the **⚙** button in the top bar |
| Adjust opacity | Drag the **Opacity** slider — controls how transparent annotation fills appear |
| Outline-only mode | Toggle **Outline only** — fills disappear; only stroke borders remain |
| Colour by change type | Set **Colour mode → By type** — each change-type tag group receives a distinct colour automatically |
| Colour by tag | Set **Colour mode → By tag** — click a tag swatch to open a colour picker and choose a colour for that tag |
| Hide linked annotations | Uncheck **Linked** in the Visibility section — linked annotation shapes are hidden on the canvas |
| Hide independent annotations | Uncheck **Independent** in the Visibility section — independent annotation shapes are hidden on the canvas |
| Filter to current state | Toggle **Current state only** — annotations from other states are hidden; only the loaded state's annotations are shown |
| Settings persist | Preferences are saved to browser localStorage — they are restored automatically on the next visit |

---

## State and Series Notes

| Action | How |
|--------|-----|
| Open notes panel | Click the **📝 notes icon** (notebook icon) in the top bar |
| State structured metadata | Fill in the **Shirley catalogue ref**, **paper type**, **condition**, **inking**, **watermark**, and **edition / proof** fields; click **Save** |
| State free-text notes | Click the **Notes** tab; type observations; click **Save** |
| Series-level notes | Click the **Series** tab; type notes that apply to the whole print series; click **Save** |
| Notes follow state | The panel updates automatically when you click a new filmstrip thumbnail |

---

## Exporting Annotations

The export panel is in the **sidebar** (scroll down if needed).

| Action | How |
|--------|-----|
| Choose scope | Click **Whole series** to export all states, or **This state** to export only the current state |
| Choose quality | Click **Low**, **Medium**, or **High** — selects the JPEG crop quality preset; High produces the largest, most detailed crop images |
| Download as spreadsheet | Click **Export CSV** to download annotations as a CSV file |
| Download full archive | Click **Export ZIP** to download a ZIP archive with annotations, crops, and metadata |

The ZIP archive has the following structure:

```
export.zip
├── csv/
│   └── annotations.csv       (all annotations; crop filenames cross-referenced by ID)
├── crops/
│   └── {title}.jpg           (linked pair crops: one per state; IA crops: {state_id}_{title}.jpg)
├── metadata/
│   ├── states.csv            (structured metadata and notes per state)
│   └── series_notes.txt      (series-level free-text notes)
├── README.txt                (series name, export date, state list, quality setting)
└── manifest.txt              (SHA-256 checksum for every file — verify with sha256sum)
```

To verify archive integrity: `sha256sum -c manifest.txt` (Linux), `shasum -a 256 -c manifest.txt` (macOS), or `Get-FileHash` (Windows PowerShell).

---

## Troubleshooting

| Problem | Fix |
|---------|-----|
| Browser shows "This site can't be reached" | The server window may have closed — re-launch with **start-mac.sh** or **start-windows.bat** |
| App starts but shows no series | Check that `image_root` in `config.toml` points to the correct folder |
| Port 8000 already in use | Change `port = 8001` in `config.toml` and re-launch |
| Annotations appear in wrong colours | Open the **⚙** settings panel → confirm **Colour mode** is set to the expected option |

---

*For setup and installation, see `install-windows.bat` / `install-mac.sh` and `config.toml.example`.*
