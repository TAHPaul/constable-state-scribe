---
status: partial
phase: 07-export-restructure
source: [07-VERIFICATION.md]
started: 2026-05-23T00:00:00Z
updated: 2026-05-23T00:00:00Z
---

## Current Test

[awaiting human testing]

## Tests

### 1. Quality button active styling renders correctly
expected: In the export panel, clicking Low/Medium/High activates the clicked button (accent background/border) and deactivates the others; Medium is active by default on page load
result: [pending]

### 2. SHA-256 manifest integrity
expected: After downloading and extracting a ZIP, running `sha256sum -c manifest.txt` inside the extracted directory reports all files OK with no failures
result: [pending]

### 3. Quality parameter affects crop file sizes
expected: Downloading with quality=75 vs quality=95 produces noticeably different crop JPEG file sizes in the /crops/ directory
result: [pending]

### 4. D-11 ZIP folder hierarchy confirmed with real data
expected: Running `unzip -l <archive>.zip` shows all files under csv/, crops/, metadata/ subdirectories; only README.txt and manifest.txt appear at the root; no unexpected root-level files
result: [pending]

## Summary

total: 4
passed: 0
issues: 0
pending: 4
skipped: 0
blocked: 0

## Gaps
