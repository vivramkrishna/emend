# Emend architecture

![Emend architecture](architecture.drawio.svg)

Emend is one Forge app for Confluence Cloud. It has three UI Kit screens, four agent actions, one scheduled trigger and a Forge SQL database. Nothing runs outside Atlassian: the manifest declares no external hosts and no LLM module.

## Modules (`manifest.yml`)

| Module | Key | What it is |
|---|---|---|
| `confluence:contextMenu` | `emend-suggest` | "Suggest edit" in the selection menu → composer (`src/frontend/composer`) |
| `confluence:contentBylineItem` | `emend-byline` | "Emend · 3" on the page → review queue (`src/frontend/queue`) |
| `confluence:globalSettings` | `emend-settings` | Admin settings: guide, live check, policy, overview, demo (`src/frontend/settings`) |
| `action` × 4 | `get-page-text`, `suggest-page-edit`, `list-page-suggestions`, `get-suggestion-status` | Agent tools (`src/agent`); none can accept, reject or apply |
| `rovo:agent` | `emend-copy-editor` | "Emend Copy Editor": proposes wording fixes, never edits |
| `rovo:mcp` | `emend-mcp` | The same four tools for external MCP clients |
| `scheduledTrigger` | `emend-maintenance` | Hourly: reconcile interrupted applies, retry highlight closes, retention purge |
| `sql` | `main` | Suggestions, apply attempts, preview tokens, leases, audit, settings |

UI resolvers (`ui-resolver`, `settings-resolver`) take identity and the page id only from the Forge context (`src/resolvers/context.ts`). The settings handlers are reachable only from the settings module's own function.

## Layers

```text
frontend (UI Kit)  →  resolvers  →  service  →  engine (pure)
agent actions      →  agent      →  service (create, list, status only)
                                      ↓
                          confluence adapters (REST v2)   store (Forge SQL / memory)
```

- **Engine** (`src/engine`): pure TypeScript. It tokenizes Confluence storage XHTML, flattens it into text blocks with a source map, normalizes text, finds occurrences, gives each suggestion a verdict, plans the minimal edit and splices it back. `test/boundary/imports.test.ts` fails the build if the engine imports Forge or any I/O module.
- **Service** (`src/service`): the use cases. `create.ts` (propose), `queue.ts` (list with live verdicts), `review.ts` (preview, accept, reconcile), `decide.ts` (reject, withdraw, bulk reject), `anchor-tools.ts` (re-anchor, revert, show highlight), `guide.ts`, `livecheck.ts`, `demo.ts`, `overview.ts`, `maintenance.ts`.
- **Confluence adapters** (`src/confluence`): `read.ts`, `comments.ts` (highlight, reply, resolve, reopen), `pages.ts` (demo and live-check pages only) and `write.ts`, **the only module that writes a page body**.
- **Store** (`src/store`): one interface, two implementations. `SqlStore` runs on Forge SQL; `MemoryStore` backs the tests, and both pass the same contract suite (`test/store/contract.test.ts`). Every state change is a conditional update that reports how many rows it changed, so callers can claim work atomically.
- **Platform** (`src/platform`): ports for `asUser`, `asApp`, clock and SQL. Forge SDKs are bound only in `forge-runtime.ts`.

## How a suggestion is created (`src/service/create.ts`)

1. Validate every field on the server (`src/shared/validate.ts`): length limits, single-line replacement, no control, bidi or invisible tag characters, http(s) evidence links only.
2. Read the published page **as the caller**. Live docs and non-pages are refused.
3. Find the quote. If it occurs more than once, the caller must say which copy (`AMBIGUOUS` with candidates otherwise). If the page moved on since the composer loaded, only a unique quote is re-anchored.
4. Refuse now if the change itself could never be applied (inside a macro, code block or mention, or across a link or highlight edge).
5. Store the suggestion as `PENDING` with the quote, its hash, 40 characters of context on each side, the copy index and the base version.
6. Ask Confluence for an inline-comment highlight on that copy, then re-read the page and check that the marker wraps the copy the author chose (D-24). If not, close the comment and keep the suggestion as "Not highlighted". The page version does not change.

## How a suggestion is applied (`src/service/review.ts`)

`preview` re-reads the page, plans every selected suggestion, and issues a single-use token (5 minutes) bound to the reviewer, page, version and the canonical hash of the planned body. `accept` then:

1. replays the stored outcome if the same click or retry arrives again (idempotency key);
2. checks authorization now: Confluence's `canUpdate` for this user and page, or page ownership under the owner-only policy;
3. consumes the preview token;
4. takes a per-page lease so Emend's own writers are serialized;
5. claims the suggestions `PENDING → APPLYING`, exactly the previewed ids;
6. re-reads the page, which must still be at the previewed version;
7. re-plans and requires exactly the previewed body hash; the engine has already checked invariant I-1 (every byte and tag outside the edited spans is unchanged);
8. records the apply attempt **before** writing, so an unknown outcome can be reconciled later;
9. writes once, as the reviewer, version + 1, never retried. A 200 is a confirmed write; a version other than n + 1 is recorded with a concurrent-edit flag (D-21). An unknown outcome is reconciled by comparing the page's canonical hash, never by writing again.

After the write, the highlight threads get a decision reply and are resolved. The write capability is minted only in step 9 and only for the human review channel (`src/service/capability.ts`).

## Verdicts

| Verdict | Meaning | Writes? |
|---|---|---|
| Ready (`APPLY`) | The quote is where it was, unchanged | Only on Apply |
| `CONFLICT` | The text changed or is gone | No |
| `AMBIGUOUS` | The quote now appears in several places and none is clearly the original | No; the author or a reviewer can choose the place again |
| `UNSUPPORTED` | Macro, code block, mention, link edge, cross-block, page too large | No |
| `NEEDS_APPROVAL`, `FORBIDDEN`, `PAGE_GONE` | Confluence refused or the page is gone | No |

## Data model (Forge SQL)

`suggestions` (state, anchor, replacement, reason, evidence, author and channel, verdict, decision), `apply_attempts`, `preview_tokens`, `page_leases`, `audit_events`, `rate_buckets`, `settings`. Migrations run in order on first use (`src/store/migrations.ts`). `LIMIT`/`OFFSET` are inlined as clamped integers, never bound (D-28).

## Judge path features

- **Demo seed** (`src/service/demo.ts`): one page with five suggestions. Two people propose different values for the same sentence, so accepting either turns the other into a real Conflict without a second user.
- **Try Emend in 3 minutes** (`src/service/guide.ts`): steps tick off from the demo page's stored suggestions; no UI state.
- **Live check** (`src/service/livecheck.ts`): on a scratch page, suggests, checks the Ambiguous and code-block refusals, previews, applies through the normal accept path, checks the surroundings are unchanged and the competing suggestion is refused, then trashes the page. Two resolver calls keep each one short.

## Decisions

Every non-obvious choice has a row in [DECISIONS.md](DECISIONS.md); live evidence is in [VERIFY-LOG.md](VERIFY-LOG.md).
