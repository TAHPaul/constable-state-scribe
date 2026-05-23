---
status: complete
phase: 07-export-restructure
source: [07-01-SUMMARY.md, 07-02-SUMMARY.md]
started: 2026-05-23T12:00:00Z
updated: 2026-05-23T14:30:00Z
---

## Current Test

[testing complete]

## Tests

### 1. Quality toggle renders with correct default
expected: Open the export panel. Three buttons appear: Low, Medium, High. Medium has the active/highlighted style on page load. Low and High are unstyled.
result: pass

### 2. Quality button toggle switches active state
expected: Click Low — Low becomes active, Medium deactivates. Click High — High becomes active, Low deactivates. Only one button is ever active at a time.
result: pass

### 3. Scope toggle still works correctly alongside quality toggle
expected: With scope on "This state", click a quality button (e.g. Low). The scope remains on "This state" — clicking a quality button does NOT reset scope to "Whole series".
result: pass

### 4. ZIP download URL carries quality parameter
expected: With Medium selected, click Export ZIP. In the browser's network tab (or by inspecting the triggered request), the URL contains &quality=85. With Low selected it contains &quality=75. With High it contains &quality=95.
result: pass

### 5. CSV download URL has no quality parameter
expected: Click Export CSV. The download URL does NOT include any quality= parameter (only scope and state_id if applicable).
result: pass

### 6. ZIP folder hierarchy (D-11)
expected: Download and extract a ZIP. The archive contains: csv/annotations.csv, crops/ folder, metadata/states.csv, metadata/series_notes.txt, README.txt, manifest.txt. No other files appear directly at the root level.
result: pass

### 7. Per-annotation crops present and named correctly
expected: Open the crops/ folder from an extracted ZIP. Each annotation has a JPEG file. Linked annotations have two files named {annotation_id}_{state_id}.jpg (one per state). Independent annotations have one file named {state_id}_{title}.jpg.
result: pass

### 8. annotations.csv has crop_filename as last column
expected: Open csv/annotations.csv. The last column header is crop_filename. Linked annotation rows list two filenames separated by "; ". Independent annotation rows list one filename.
result: pass

### 9. metadata/states.csv column order
expected: Open metadata/states.csv. Column order is: state_id, then the metadata field columns (e.g. shirley_ref, paper_type, condition, inking, watermark, edition_proof), then notes. One row per state in series order.
result: pass

### 10. metadata/series_notes.txt present
expected: The extracted ZIP contains metadata/series_notes.txt. If you've entered series notes, they appear here. If not, the file is empty but present.
result: pass

### 11. README.txt describes the archive structure
expected: Open README.txt. It describes the folder layout (csv/, crops/, metadata/), mentions crop naming conventions, and includes the sha256sum -c verification command.
result: pass

### 12. SHA-256 manifest integrity
expected: Open a terminal, cd into the extracted ZIP directory, run: sha256sum -c manifest.txt. All files are listed as OK. No failures.
result: issue
reported: "zsh: command not found: sha256sum — command does not exist on macOS (requires shasum -a 256 -c manifest.txt instead)"
severity: major

### 13. Quality setting affects crop file sizes
expected: Download two ZIPs from the same series — one with Low (75) selected, one with High (95). The crop JPEG files in the High-quality ZIP are visibly larger in file size than those in the Low-quality ZIP.
result: pass
reported: "Noticeable difference confirmed: 42, 55, 86 KB for low/medium/high."

## Summary

total: 13
passed: 12
issues: 1
pending: 0
skipped: 0
blocked: 0

## Gaps

- truth: "sha256sum -c manifest.txt runs without error and all files verify as OK"
  status: fixed
  reason: "User reported: zsh: command not found: sha256sum — command does not exist on macOS (requires shasum -a 256 -c manifest.txt instead)"
  severity: major
  test: 12
  root_cause: "README.txt generation in server/routes/export.py:383 hardcoded Linux-only sha256sum command; macOS ships shasum instead"
  artifacts:
    - path: "server/routes/export.py"
      issue: "Line 383 — single sha256sum command, not cross-platform"
  missing:
    - "Show both Linux and macOS verification commands in README.txt"
  debug_session: ""
