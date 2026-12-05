# Redline (working name)

Reviewed text edits for Confluence Cloud. People and AI agents **propose** a replacement for exact text on a page, with a reason and an evidence link. A page editor previews the exact result and **accepts** or **rejects** it. Accept applies only that change, as the reviewer, and refuses when it can't be done safely.

> The name "Redline" is a working name and will change before release (see `docs/DECISIONS.md` D-18).

## What it does

1. **Suggest edit.** Select text in a published page → context menu → *Suggest edit*. If the text appears more than once, you pick which one. Enter the replacement, a reason and an optional evidence link. The original text gets an inline-comment highlight.
2. **Review queue.** The page byline shows *Redline · 3*. Reviewers see each suggestion with a live verdict, the author (or "via *agent* (declared by agent) for *person*"), the reason and the evidence.
3. **Preview, then apply.** Preview shows the paragraph before and after. *Apply to page* writes exactly that change as a new page version authored by the reviewer, then closes the highlight. Several suggestions can be applied in one version.
4. **Refuse instead of guess.** If the text changed (**Conflict**), now appears in several places (**Ambiguous**), or sits inside a macro, code block, link edge or mention (**Not supported**), Redline refuses and says why. Nothing is written.
5. **Fix or undo through review.** When pasted text makes a suggestion's place unclear, its author or a reviewer can *Choose the place* again (the highlight moves). An accepted change can be undone with *Suggest a revert*: a new suggestion that swaps the text back and is reviewed like any other, so later edits are never lost.
6. **The author hears back.** Accept and reject post a reply on the suggestion's highlight thread ("✔ Accepted by … in version 8", "✖ Rejected by … Note: …") before closing it, so Confluence's own notifications reach the author. Reviewers can reject everything that can no longer be applied in one step.
7. **Admin overview.** The settings page lists pages with suggestions waiting (oldest first) and totals: pending, accepted, rejected, from people, from agents, accept rate.
8. **Self-healing.** An hourly job reconciles interrupted applies (never re-sending a write) and retries highlights that couldn't be closed.
9. **Agents only propose.** Rovo ("Redline Copy Editor") and MCP clients get four tools: `get-page-text`, `suggest-page-edit`, `list-page-suggestions`, `get-suggestion-status`. There is no accept, reject or apply tool.

## Safety properties (and their limits)

| Property | How |
|---|---|
| Only the previewed result is written | Accept needs a single-use preview token (5 min) bound to the reviewer, page, version and the SHA-256 of the planned body. The body is re-read and re-planned; any difference → "preview again". |
| Unrelated content is untouched | The engine splices text inside existing text nodes only. Before every write it checks that every byte outside the edited spans, and every tag, is identical (invariant I-1). |
| Applied at most once | Idempotency key per click, a conditional PENDING → APPLYING claim, and a per-page lease. A write with an unknown outcome is reconciled by comparing the page version's hash, never re-sent. |
| Server-side authorization | Identity and page come from the Forge resolver context, never the request payload. Accept requires Confluence's own "can update" check (or page owner, if the admin chose that policy). The write runs as the reviewer, so Confluence checks again. |
| Agents can't write | Agent handlers live in `src/agent/` and a test proves no import path reaches the page writer. The writer also requires a capability object only the accept handler can mint. |
| No egress, no AI on the write path | No `permissions.external`, no `llm` module. Evidence links are shown, never fetched. |

**Limits, stated plainly:**
- Redline only guards edits made **through Redline**. People, other apps and Rovo can still edit pages directly.
- If Confluence does not reject a stale page version (spike S2, not yet run), Redline **detects** a concurrent edit after writing and says so; it cannot prevent it.
- Edits stay inside one paragraph, list item, heading or table cell. Structural edits, macros, code blocks, mentions and text that crosses a link edge are refused.
- The inline highlight can fail near links and macros; the suggestion is kept and marked "Not highlighted".
- No one-click undo. *Suggest a revert* proposes the reverse change for review; a deletion can't be reverted that way (there is no text left to select), so use page history.
- Blog posts and live docs aren't supported.

## Status

Deployed to a development site and exercised live; every live claim is in `docs/VERIFY-LOG.md` with its date and page version. Rows still marked pending there (second-user and fresh-site tests) have no live evidence. A green offline test is not live evidence.

## Architecture

```
src/
  engine/       pure TypeScript: tokenizer, flatten with source map, normalization, locate + verdicts,
                minimal edits, splice, invariant I-1, batch plan
  service/      create, queue, preview/accept/reconcile, reject/withdraw, demo, authz, write capability
  confluence/   REST adapters (v2 pages, inline comments); write.ts is the only page writer
  store/        Store interface, Forge SQL implementation, in-memory implementation, migrations
  platform/     ports + the single Forge runtime binding
  resolvers/    UI resolver handlers (trusted context → services)
  agent/        Rovo action / MCP handlers (proposal-only)
  frontend/     UI Kit screens: composer, review queue, admin settings
test/           engine, property (fast-check), service (fake Confluence), boundary, manifest
bench/          offline synthetic engine benchmark with a frozen holdout
```

## Scopes

| Scope | Why |
|---|---|
| `read:page:confluence` | Read the published body and version as the user |
| `write:page:confluence` | Apply an accepted suggestion as the reviewer; create the demo page |
| `delete:page:confluence` | "Remove demo data" moves the seeded demo page to the trash |
| `read:comment:confluence`, `write:comment:confluence` | Create and resolve the highlight comment |
| `read:space:confluence` | Space picker for the demo page |
| `read:confluence-content.permission` | Confluence's "can this user update this page" check |

## Develop

```bash
npm ci
npm run typecheck && npm test && npm run lint
npm run bench            # offline engine benchmark, dev split
npm run bench:holdout    # frozen holdout gate
```

Deploying needs a registered Forge app (`forge register`), then `npm run deploy:dev` and `forge install --site <site>.atlassian.net --product confluence -e development`. See `docs/JUDGES.md` to try it and `docs/HUMAN-TODO.md` for the steps that need a person.

## Docs

`docs/DECISIONS.md` · `docs/VERIFY-LOG.md` · `docs/MANUAL-TESTS.md` · `docs/BENCHMARK.md` · `docs/JUDGES.md` · `docs/PRIVACY.md` · `docs/HUMAN-TODO.md` · `docs/VIDEO-SCRIPT.md` · `skills/redline/SKILL.md`

## License

MIT (if published; see `docs/HUMAN-TODO.md`).
