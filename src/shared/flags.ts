// Feature flags (plan §I.4). Spike-dependent paths stay off until VERIFY-LOG records a PASS.
export const FLAGS = {
  agentIntake: true,
  batchAccept: true,
  /** Path A (own inline-comment marker) is used whenever a marker ref was stored. ⚠ S4. */
  markerAnchor: true,
  /** Refuse with DRAFT_IN_PROGRESS when an unpublished draft differs. ⚠ S3 — off until the draft API is observed. */
  draftCheck: false,
  /** Re-read the written version and compare hashes (detect-after-write, D-07b). ⚠ S2. */
  postWriteVerify: true,
  /** Reply on the highlight thread when a suggestion is accepted, rejected or withdrawn (author gets notified). */
  decisionReplies: true,
  /** Open the composer in a modal instead of the context-menu popup, which Confluence can place under the sidebar (glitch 1). Verified live: V-036. */
  composerModal: true,
} as const;
