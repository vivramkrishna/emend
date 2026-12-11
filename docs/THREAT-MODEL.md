# Emend threat model

What Emend protects: **a Confluence page changes only when an authorized person applies exactly the change they previewed, and nothing else on the page changes.** Everything below is about keeping that promise against mistakes, races and hostile input from people and agents.

## Actors and trust

| Actor | Can | Cannot |
|---|---|---|
| Viewer (licensed, can view the page) | Suggest, withdraw own suggestions, see the queue | Apply or reject (needs edit permission; V-015) |
| Page editor (or owner, under the owner-only policy) | Preview, apply, reject, bulk reject | Apply something different from the preview |
| AI agent (Rovo, MCP client) | Read page text as the invoking user, suggest, list, check status | Accept, reject, apply: no such tool, and no import path to the writer |
| Site admin | Settings: policy, demo, live check | Bypass Confluence permissions: every call runs as them |
| Emend itself (`asApp`) | Hourly maintenance: reconcile, close highlights, retention | Write a page body (reconcile only reads) |

## Threats and controls

| # | Threat | Control | Evidence |
|---|---|---|---|
| T1 | A caller forges identity or page in the payload | Identity and page come only from the Forge resolver context (`src/resolvers/context.ts`); identity-like payload fields are logged, never used | `test/service/flows.test.ts`, A-2 |
| T2 | A viewer applies a change | `canReview` calls Confluence `canUpdate` on every apply; the PUT runs as the reviewer, so Confluence checks again | V-015 |
| T3 | An agent applies its own suggestion | No accept/reject/apply action exists (`test/manifest.test.ts`); agent code can't import `review.ts`, `decide.ts`, `capability.ts` or `write.ts` (`test/boundary/imports.test.ts`); the writer requires a capability minted only for the human review channel | tests; V-019–V-021 |
| T4 | Prompt injection in page text tells an agent to approve | Agents can't approve (T3); `get-page-text` wraps page text as untrusted content | V-022 |
| T5 | The applied result differs from what was previewed | Single-use preview token bound to reviewer, page, version and planned-body hash; re-read and re-plan before writing; any difference → "Preview again" | V-031 |
| T6 | Bytes outside the edit change (formatting, macros, other text) | Engine edits text nodes only and checks invariant I-1 before every write; canonical hash ignores only Confluence's own attribute reordering (D-30) | holdout 0/100 incorrect edits; V-002 |
| T7 | Double click or retry writes twice | Idempotency key replay, conditional `PENDING → APPLYING` claim, per-page lease; unknown outcomes reconciled by hash, never re-sent | V-014; maintenance tests |
| T8 | A colleague's concurrent edit is overwritten | Re-read at the previewed version before writing; post-write version check flags a concurrent edit (D-21) | V-031; S2 (stale-version rejection) **not tested live**: detect, not prevent |
| T9 | Edit lands on the wrong copy of repeated text | The author picks the copy; the highlight is checked to wrap that copy (D-24); repeated text with no clear original → Ambiguous, no write | V-012, V-005 |
| T10 | Hidden characters smuggled into replacements (bidi, tag characters, controls) | Server-side validation refuses them for people and agents (`src/shared/validate.ts`) | `test/shared-validate.test.ts` |
| T11 | Evidence links used for SSRF or script injection | Links are stored and shown, never fetched; only http(s), no credentials in the URL | `test/shared-validate.test.ts`, V-030 |
| T12 | Flooding a page with suggestions | 200 pending per page, 30 creates per user per 10 minutes | `src/shared/validate.ts` LIMITS |
| T13 | Admin-only operations reached by a non-admin | Settings handlers live in their own resolver function; demo and live-check calls run as the caller, so Confluence enforces their permissions; demo removal touches only pages the seed recorded; the live check finishes only on a page with its own title and its own throwaway suggestions | `test/service/livecheck.test.ts` |
| T14 | Data exfiltration through the app | No `permissions.external`, no LLM module; nothing leaves Atlassian | `test/boundary/imports.test.ts`, manifest |
| T15 | Logs leak content | SQL errors log a statement prefix and error code, never parameter values (D-29); no page bodies logged | code review |

## Residual risks

- Emend guards only edits made through Emend; direct edits by people, other apps or Rovo are out of scope.
- S2 (does Confluence reject a stale `version.number`?) is untested, so a write racing a native edit is detected afterwards, not prevented.
- Unpublished drafts (S3) are not checked (`FLAGS.draftCheck` is off).
- Agent labels are self-declared; only the invoking person's identity is verified.
- The benchmark is synthetic and self-authored.
