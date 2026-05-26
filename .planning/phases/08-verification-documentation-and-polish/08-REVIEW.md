---
phase: 08-verification-documentation-and-polish
reviewed: 2026-05-26T00:00:00Z
depth: standard
files_reviewed: 1
files_reviewed_list:
  - USER_GUIDE.md
findings:
  critical: 2
  warning: 4
  info: 0
  total: 6
status: issues_found
---

# Phase 08: Code Review Report

**Reviewed:** 2026-05-26
**Depth:** standard
**Files Reviewed:** 1
**Status:** issues_found

---

## Summary

`USER_GUIDE.md` has been restructured with a Table of Contents, 11 sections in consistent
action-table format, the required D-06 reassurance note, and coverage of all seven D-07 v2
feature areas. The structural requirements of the plan (D-04, D-05, D-06, D-07) are satisfied.

However, two critical accuracy defects were found by cross-referencing the guide text against
the actual HTML and source code: the export panel has no top-bar trigger button, and the
export download buttons are named differently from what the guide describes. These will cause
researchers to be unable to follow the export instructions as written. Four additional warnings
cover a missing desktop shortcut, an incomplete platform-specific integrity-verification command,
a notes button whose visible label is an icon (not text), and an imprecise colour-picker
interaction description.

---

## Critical Issues

### CR-01: Export panel has no "Export" button in the top bar

**File:** `USER_GUIDE.md:132`
**Issue:** The guide instructs: "Open export panel | Click **Export** in the top bar". There
is no "Export" button in `<header id="topbar">`. The top bar contains only: the series
dropdown, state label, annotation tools toolbar, Compare, Reorder States, the ⚙
(vis-settings) icon button, and the notepad icon (notes). The export panel
(`#export-panel`) is a permanently-visible section inside the sidebar `<aside>`, requiring
no button to open it. A researcher following this instruction will search the top bar
fruitlessly.

**Fix:** Replace the row with an accurate description:

```markdown
| Open export panel | Scroll to the bottom of the **Annotations** sidebar — the export controls are always visible there |
```

---

### CR-02: Export download buttons are named "Export CSV" and "Export ZIP", not "Export Series" / "Export State"

**File:** `USER_GUIDE.md:134-135`
**Issue:** The guide says:

- "Export current series | Click **Export Series** to download a ZIP archive…"
- "Export current state only | Click **Export State** to download a single-state ZIP archive"

The actual HTML buttons (`index.html:112-113`) are:

```html
<button id="export-csv-btn">Export CSV</button>
<button id="export-zip-btn">Export ZIP</button>
```

Scope (whole series vs. single state) is controlled by a separate toggle group ("Whole
series" / "This state"), not by different named download buttons. No button labelled
"Export Series" or "Export State" exists in the application. Researchers will be unable to
locate the described buttons.

**Fix:** Replace the two rows with accurate descriptions:

```markdown
| Set export scope | Click **Whole series** or **This state** in the export scope toggle |
| Download ZIP archive | Click **Export ZIP** — downloads a ZIP for the selected scope and quality |
| Download CSV only | Click **Export CSV** — downloads a CSV of annotations for the selected scope |
```

---

## Warnings

### WR-01: "Launch app" instruction references a desktop shortcut that does not exist

**File:** `USER_GUIDE.md:27`
**Issue:** The guide says: "Double-click **Start State Scribe** on your desktop — a server
window opens…". Neither `install-mac.sh` nor `install-windows.bat` creates a desktop
shortcut or any file named "Start State Scribe". The installers produce `start-mac.sh` and
`start-windows.bat` in the repository directory. A researcher who has just installed the
application will find no such icon on their desktop.

**Fix:** Update the row to reference the actual launch scripts:

```markdown
| Launch app | Double-click **start-windows.bat** (Windows) or **start-mac.sh** (Mac) in the State Scribe folder — a terminal window opens; keep it open while you work; your browser opens automatically at `http://localhost:8000` |
```

---

### WR-02: macOS sha256 verification command is missing; Windows command is vague

**File:** `USER_GUIDE.md:152`
**Issue:** The guide says: "To verify archive integrity: `sha256sum -c manifest.txt`
(Linux) or `Get-FileHash` (Windows PowerShell)."

The server's `export.py` writes the following into `README.txt` inside every ZIP
(lines 384-385):

```
Linux:  sha256sum -c manifest.txt
macOS:  shasum -a 256 -c manifest.txt
```

The guide omits the macOS command entirely. `sha256sum` is not available by default on
macOS; researchers on Mac (the primary platform for Fitzwilliam Museum staff) have no
correct command. The Windows `Get-FileHash` instruction is also incomplete — it cannot be
used directly against `manifest.txt` in the same way; a researcher following it will not
know how to proceed.

**Fix:** Replace the verification note with the commands that match README.txt:

```markdown
To verify archive integrity: `sha256sum -c manifest.txt` (Linux), `shasum -a 256 -c manifest.txt` (macOS), or `Get-FileHash` (Windows PowerShell — see README.txt inside the archive for full syntax).
```

---

### WR-03: Notes panel trigger is an icon button, not a button labelled "Notes"

**File:** `USER_GUIDE.md:120`
**Issue:** The guide says: "Open notes panel | Click the **Notes** button in the top bar".
In `index.html:45` the button renders `&#x1F5D2;` (a notebook/notepad emoji icon) with no
visible text label — only the `title` and `aria-label` attributes say "State and series
notes". A researcher scanning the top bar for a button labelled "Notes" will not find one.

**Fix:** Describe the button by its visual appearance:

```markdown
| Open notes panel | Click the **notepad icon** (&#x1F5D2;) in the top bar — tooltip reads "State and series notes" |
```

---

### WR-04: "Colour by tag" description implies a simple click assigns a colour; actual UI requires a colour picker interaction

**File:** `USER_GUIDE.md:108`
**Issue:** The guide says: "Colour by tag | Set **Colour mode → By tag** — click a tag
swatch to assign a custom colour to that tag". The tag swatches are `<input type="color">`
elements. Clicking one opens the browser's native colour picker dialog; the colour is not
assigned by a single click. The phrase "click a tag swatch to assign a custom colour"
understates the interaction and may cause researchers to think a single click should
complete the action when it instead opens a dialog they must interact with.

**Fix:**

```markdown
| Colour by tag | Set **Colour mode → By tag** — click a tag swatch to open the colour picker, then choose a colour to assign to that tag |
```

---

_Reviewed: 2026-05-26_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
