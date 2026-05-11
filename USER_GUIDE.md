# State Scribe — User Guide

**State Scribe** is a research tool for viewing and annotating HIROX mezzotint images in your browser.

---

## Starting the App

1. Double-click **Start State Scribe** on your desktop.
2. A small server window opens — **keep it open** while you work.
3. Your browser opens automatically at `http://localhost:8000`.

> If the browser does not open, type `http://localhost:8000` into Chrome or Edge.

---

## Choosing a Print Series

Select a series from the **Series** dropdown at the top of the page.

---

## Viewing States

| Action | How |
|--------|-----|
| Load a state | Click its thumbnail in the **filmstrip** at the bottom |
| Pan | Click and drag on the image |
| Zoom | Scroll wheel, or pinch on a trackpad |
| Reset view | Click the **⌂** (Home) button |

---

## Adding an Annotation

1. Click the **□ rectangle** button in the toolbar.
2. Draw a box over the area of interest.
3. Fill in the **Title**, **Note**, and **Change type** in the panel that opens.
4. Click **Save Annotation**.

The annotation appears in the **sidebar** on the right. Click any sidebar entry to jump back to it.

---

## Editing or Deleting an Annotation

- Click the annotation shape on the image, or click its entry in the sidebar.
- Edit the fields and click **Save Annotation** — or click **Delete** to remove it.

---

## Comparing Two States

1. Click **Compare** in the top bar — the screen splits into two panes.
2. **Ctrl+click** (Windows) or **Cmd+click** (Mac) a filmstrip thumbnail to load it in the right pane.
3. Pan or zoom in either pane — both stay in sync automatically.
4. Click **Compare** again to return to single-view.

When both panes are loaded, drawing a rectangle creates a **linked annotation pair** — one record on each state at the same location.

---

## Reordering States

If states appear in the wrong sequence:

1. Click **Reorder States** in the top bar.
2. Drag the rows into the correct order.
3. Close the modal — the new order saves automatically.

---

## Exporting Annotations

Click **Export** to download a ZIP archive containing:
- A CSV file with all annotations for the current series
- Cropped thumbnail images of each annotated region

---

## Stopping the App

Close the **State Scribe server window** that opened at startup.  
Your annotations are saved automatically — there is nothing to manually save.

---

## Troubleshooting

| Problem | Fix |
|---------|-----|
| Browser shows "This site can't be reached" | The server window may have closed — re-launch with the Start shortcut |
| App starts but shows no series | Check that `image_root` in `config.toml` points to the correct folder |
| Port 8000 already in use | Change `port = 8001` in `config.toml` and re-launch |

---

*For setup and installation, see `install-windows.bat` / `install-mac.sh` and `config.toml.example`.*
