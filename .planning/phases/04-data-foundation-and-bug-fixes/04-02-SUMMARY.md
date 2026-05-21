# Plan 04-02 Summary — BUG-03 Resize Sync

**Status:** complete

## What was changed

Both annotation update handlers in `frontend/src/main.js` were rewritten to use optimistic store updates and fire-and-forget PUT chains, eliminating the async/await pattern that caused unreliable resize sync for linked annotation pairs in comparison mode.

### `onAnnotationUpdate` (left pane, ~line 600)
- Signature changed from `async (newAnnot) =>` to `(newAnnot) =>`
- `updateAnnotation(updated)` is now called optimistically before any network request
- Self-PUT uses `.then(saved => updateAnnotation(saved)).catch(...)` fire-and-forget
- Partner-PUT uses a separate `.then(partnerSaved => { ... }).catch(...)` chain
- P11 guard added: `annoRight && currentRightStateId === partnerSaved.state_id` — right-viewer shape only updated when its currently displayed state matches the partner's state
- Comment labels preserved: Gap 13, Gap 15, CR-02

### `_rightUpdateHandler` (right pane, ~line 288)
- Signature changed from `const _rightUpdateHandler = async (newAnnot) =>` to `const _rightUpdateHandler = (newAnnot) =>`
- `updateAnnotation(updated)` called optimistically before any network request
- Self-PUT and partner-PUT converted to fire-and-forget `.then/.catch` chains
- P11 guard for left viewer: `currentLeftStateId === partnerSaved.state_id`
- Named reference lines `annoRight.on("updateAnnotation", _rightUpdateHandler)` and `annoRight._rightUpdateHandler = _rightUpdateHandler` left unchanged
- Comment labels preserved: Gap 13, CR-03, CR-02

## Verification results

All checks passed:

| Check | Result |
|---|---|
| Task 1 inline verify (onAnnotationUpdate: no async, optimistic call, P11 guard) | PASS |
| Task 2 inline verify (_rightUpdateHandler: no async, left-viewer P11 guard, named ref intact) | PASS |
| `node --check frontend/src/main.js` | PASS (exit 0) |
| `grep -n "async (newAnnot)"` | EMPTY (expected) |
| `grep -c "updateAnnotation(updated)"` | 2 (expected) |
| `grep -n "await putAnnotation"` in update handlers | None in update handlers (one unrelated `await putAnnotation` at line 422 is inside `createLinkedAnnotationPair`, a separate async function — correct and unchanged) |

## Commit hash

7e5e535
