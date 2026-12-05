# Manual UI tests

Derived from plan §B.2, §H.2–H.4 and NFR-01. Run on the development site with an author, a reviewer and a viewer-only user. Capture date, build and evidence when run. A mocked state can check UI copy, but cannot prove live platform behavior. Record live results separately in VERIFY-LOG.

## MT-U1 — Composer states

**Steps:** Open Suggest edit from published text with zero, one and multiple matches. For multiple matches, choose an occurrence. Try missing required fields, oversized values and an invalid evidence URL. Submit valid input. Exercise loading, service failure and failed highlight creation.

**Expected result:** Loading has a label and disabled actions. Zero matches explains that the text is absent from the published page or unsupported. One match needs no picker. Multiple matches show context and require a choice. Validation errors are inline. Success names the saved result. An unanchored save explains that reviewers can still see it; it is not reported as lost.

**Status:** not run

## MT-U2 — Queue states

**Steps:** Open an empty queue, then a populated queue as reviewer and viewer. Exercise Ready, Conflict, Ambiguous, Not supported, Needs approval, Someone is editing and Not highlighted. Exercise loading, unavailable service, unknown write outcome and comment-resolution failure after apply.

**Expected result:** Empty state says “No pending suggestions on this page” and explains how to propose. Pending items are oldest first and show original, replacement, author, reason, evidence, time and anchor state. Agent labels say “declared by agent”. Verdicts have readable text. Viewers have an explanatory banner and no decision buttons. Conflict shows current versus original text and Reject/Copy replacement. Ambiguous and unsupported items cannot apply. Approval and draft states explain the next step. Unknown writes say “Checking whether the change was applied…”; they do not falsely say nothing changed. Comment failure says the edit applied and highlight closure will be retried. If batch is enabled, results are per item.

**Status:** not run

## MT-U3 — Preview and apply

**Steps:** Preview a Ready item, including a formatting-loss case. Read the paragraph diff and apply. Repeat after another user publishes a page change and after a preview expires. Try Enter immediately on opening the preview.

**Expected result:** Full before and after paragraphs and any warning are visible. Initial focus is the diff heading, not Apply. The button says “Apply to page as <your name>”. A stale or expired preview requires another preview. Successful confirmation names the applied version. No non-APPLY verdict can write.

**Status:** not run

## MT-U4 — Reject

**Steps:** As reviewer, reject a pending suggestion with no note, then another with a note. Try a note over 500 characters. Inspect the page version and comment afterward.

**Expected result:** An optional note form and confirmation appear. Oversized notes are rejected. Successful rejection records REJECTED, removes the pending item and resolves the comment without writing the page body. A comment failure is reported separately.

**Status:** not run

## MT-U5 — Withdraw

**Steps:** Open an author's pending suggestion as that author and as another user. Withdraw it as the author. Reopen the queue.

**Expected result:** Only the author sees Withdraw for their pending suggestion. Success records WITHDRAWN, removes it from pending and resolves its comment. Page text is unchanged.

**Status:** not run

## MT-U6 — Settings and demo data

**Steps:** Change the reviewer policy between Page editors and Page owner only. Reload. Seed a demo page in a chosen space, then seed again. Open the retention text and privacy link. Remove demo data, checking the confirmation and unrelated pages.

**Expected result:** Policy persists and never grants page edit permission. Seed is a no-op when its recorded demo page exists. Removal names the page and touches only recorded app-created demo data. Retention text and privacy link are readable. Settings exposure to a non-admin must not grant page-write authority.

**Status:** not run

## MT-U7 — Keyboard-only flow

**Steps:** Put the mouse aside. Open the composer, select an occurrence, fill fields and submit. Navigate the queue, preview, reject and withdraw. Use Escape and close buttons. Test Enter in a single-line composer field and immediately after opening preview.

**Expected result:** All actions are reachable with visible focus and no keyboard trap. Composer order is occurrence radios → Replace → Reason → Evidence → Suggest. Enter in a single-line field does not submit. Escape closes the composer. Preview starts at the diff heading; the user reaches Apply only after passing the diff. A stray Enter cannot apply.

**Status:** not run

## MT-U8 — Screen reader labels

**Steps:** With a screen reader, inspect composer inputs, occurrence radios, loading indicators, queue verdicts, preview, errors and confirmation messages. Check optional batch checkboxes if present.

**Expected result:** Every input has a meaningful label. Required and optional fields are distinguishable. Candidate context identifies each occurrence. Verdict meaning is available as text, not color alone. Loading, errors, formatting warnings and outcomes can be read. Buttons identify their action.

**Status:** not run

## MT-A1 — Accessibility acceptance

**Steps:** Complete J-1 through J-3 with keyboard navigation and a screen reader, using MT-U7 and MT-U8. Include settings and a permission-denied view. Record browser, screen reader, build and any inaccessible action.

**Expected result:** All actions are keyboard reachable. Every input is labelled. Verdicts remain understandable without color. Focus permits reading the preview before applying. UI Kit defaults alone do not count as a completed accessibility check.

**Status:** not run
