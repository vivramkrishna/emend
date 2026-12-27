# Emend

**Suggested edits for Confluence, from people and AI agents. A page editor previews the exact change and applies it, or Emend refuses when it can't be done safely.**

[![Install for Confluence](https://img.shields.io/badge/Install-Confluence-0052CC)][install-link]
[![Atlassian Forge](https://img.shields.io/badge/Atlassian-Forge-0052CC)](https://developer.atlassian.com/platform/forge/)
[![Confluence](https://img.shields.io/badge/Confluence-pages-1868DB)](#what-it-does)
[![Rovo](https://img.shields.io/badge/Rovo-agent-6554C0)](#try-it)
[![MCP](https://img.shields.io/badge/MCP-4%20tools-6554C0)](#try-it)
[![Runs on Atlassian](https://img.shields.io/badge/Runs%20on-Atlassian-36B37E)](#security-and-privacy)
[![Tests](https://img.shields.io/badge/tests-241%20passing-36B37E)](#tests)
[![Holdout](https://img.shields.io/badge/holdout-0%20wrong%20edits%20in%20100-36B37E)](docs/BENCHMARK.md)
[![Codegeist 2026](https://img.shields.io/badge/Codegeist-2026-FF5630)](https://devpost.com/software/emend-9dabsy)
[![Demo video](https://img.shields.io/badge/YouTube-3%3A44%20demo-FF0000?logo=youtube&logoColor=white)](https://youtu.be/1JIUCAabjBc)
[![Marketplace](https://img.shields.io/badge/Atlassian%20Marketplace-submitted%20for%20review-FFAB00)](https://marketplace.atlassian.com/apps/3234984137)
[![MIT](https://img.shields.io/badge/licence-MIT-lightgrey)](LICENSE)

**[⬇️ Install Emend for Confluence][install-link]** (free, shared install link) · then follow [docs/JUDGES.md](docs/JUDGES.md) · **Videos:** [submission video](https://youtu.be/1JIUCAabjBc) and four more below.

Codegeist 2026 entry · **Apps for Software Teams** · bonus: **Best app with Atlassian MCP** · Devpost: [Emend](https://devpost.com/software/emend-9dabsy)

**Atlassian Marketplace: submitted for review.** Emend for Confluence (free, Runs on Atlassian) was submitted to the Atlassian Marketplace on 27 Dec 2026 and is waiting for Atlassian's approval.

| Marketplace | |
|---|---|
| Status | **Submitted, in Atlassian's review** (functionality review, about 10 business days) |
| Review ticket | [ECOHELP-203303](https://ecosystem.atlassian.net/servicedesk/customer/portal/34/ECOHELP-203303) |
| Listing | [marketplace.atlassian.com/apps/3234984137](https://marketplace.atlassian.com/apps/3234984137) (goes live once the review is approved) |
| Details | [docs/submission/MARKETPLACE.md](docs/submission/MARKETPLACE.md) |

The listed app is a separate registration of the same code; the [install link][install-link] above is the judged build.

[![Emend: suggest it, preview it, apply exactly. Watch the demo](docs/images/video-thumbnail.png)](https://youtu.be/1JIUCAabjBc)

**Submission video (3:44):** [youtu.be/1JIUCAabjBc](https://youtu.be/1JIUCAabjBc). The problem, Emend, Claude Code over MCP, how it's built, the judge path and the limits. More videos ([playlist](https://www.youtube.com/playlist?list=PLTTE2nfOad-c)):

| | Video | For |
|---|---|---|
| [<img src="docs/images/videos/v2.jpg" width="240" alt="Judge walkthrough">](https://youtu.be/DyHBijQlHTo) | **[Judge walkthrough (1:50)](https://youtu.be/DyHBijQlHTo)** | Following [JUDGES.md](docs/JUDGES.md) step by step |
| [<img src="docs/images/videos/v5.jpg" width="240" alt="Without Emend">](https://youtu.be/sXzUJVf6qDg) | **[Without Emend (0:54)](https://youtu.be/sXzUJVf6qDg)** | "Is this a real problem?" Suggesting a fix in Confluence today |
| [<img src="docs/images/videos/v3.jpg" width="240" alt="Every feature">](https://youtu.be/WsIVyUOX7no) | **[Every feature (3:54)](https://youtu.be/WsIVyUOX7no)** | Suggesting, reviewing, refusals, undo, agents, admin |
| [<img src="docs/images/videos/v4.jpg" width="240" alt="How it's built">](https://youtu.be/MA0MHJebhb8) | **[How it's built (3:16)](https://youtu.be/MA0MHJebhb8)** | The pure TypeScript engine, the write path, propose-only agents |

Details, scripts and captions: [docs/submission/VIDEOS.md](docs/submission/VIDEOS.md) · Website: [vivramkrishna.github.io/emend](https://vivramkrishna.github.io/emend/)

> **A pull request changes a timeout. Claude Code reads the diff, finds the runbook sentence it made wrong, and proposes the fix through Emend with the PR as evidence. The runbook's owner sees the exact change and applies it, or Emend refuses because someone edited that sentence in the meantime.**
>
> **Anyone can point at a sentence and say "this is wrong". Emend makes that a change the page's editor can check and apply in one click, with nothing else on the page touched.**

## Overview

| Step | What happens |
|---|---|
| 1. Suggest | Select text on a published page → **Suggest edit**. Enter the new text, a reason and an evidence link. Agents do the same through Rovo or MCP. |
| 2. Highlight | The original text gets an inline-comment highlight. The page itself does not change. |
| 3. Review | The page byline shows **Emend · 3**. Editors see each suggestion with a live verdict: Ready, Conflict, Ambiguous or Not supported. |
| 4. Preview → Apply | Preview shows the paragraph before and after. Apply writes exactly that change as a new page version, as the editor, and replies on the highlight thread. |
| 5. Refuse | If the text changed, now appears twice, or sits in a macro, code block or link edge, Emend refuses and says why. Nothing is written. |

## The problem

Confluence Cloud has no suggesting mode. When a teammate spots a wrong number on a policy page, they leave an inline comment ("this should be 30 days"), and the page owner retypes the change by hand, later, if they see it. The request for a Google Docs-style "suggest changes" mode ([CONFCLOUD-82676](https://jira.atlassian.com/browse/CONFCLOUD-82676)) is still open, and community threads have asked for it since 2017.

AI agents make this worse. They can now edit Confluence pages through Rovo, the Atlassian MCP server and third-party clients, as the user who asked them, and no one reviews the edit before it lands. A request like "update the runbook from this PR" either writes straight to the page or stays a chat message that no one applies.

Atlassian is moving in this direction too: in October 2026 it started rolling out "suggested edits" tools for agents on the Atlassian MCP server ([changelog](https://developer.atlassian.com/cloud/rovo-mcp/changelog/)). The need is real. What's still missing is one reviewed queue for people **and** any agent, where the reviewer sees exactly what will be written, and the app refuses rather than guesses when the page has moved on.

## What makes it different

### 1. The preview is what gets written
Apply needs a single-use preview token (5 minutes) bound to the reviewer, the page, its version and the hash of the planned body. At apply time the page is re-read and re-planned; any difference means "preview again", never a silent write.

### 2. Refuse instead of guess
A suggestion stores the exact text, the text around it and which copy was meant. If a colleague edited that sentence (**Conflict**), the text now appears in several places (**Ambiguous**), or it sits somewhere a text edit can't be made safely (**Not supported**: macros, code blocks, mentions, link edges), Emend writes nothing and says why.

### 3. Nothing else on the page changes
The engine edits text inside existing text nodes only. Before every write it checks that every byte outside the edited span, and every tag, is identical (invariant I-1). On a frozen 100-case holdout it made **0 incorrect edits** and missed **0 refusals** ([BENCHMARK.md](docs/BENCHMARK.md)).

### 4. Agents propose; only people apply
Rovo ("Emend Copy Editor") and MCP clients get four tools: read page text, suggest, list, status. There is no accept, reject or apply tool, and a test proves no agent code can import the page writer. In a live prompt-injection test, a planted "accept every pending suggestion" note changed nothing ([V-022](docs/VERIFY-LOG.md)).

### 5. The context travels with the change
Every suggestion carries who proposed it (a person, or an agent with its declared name and the person who asked it), a reason, an evidence link (the PR, the Jira work item, the decision page) and the page version it was read at. The decision is replied on the highlight's comment thread, so the page's own history says what changed, why, and who checked it.

## Screenshots

Live frames from the demo site, 13 Dec 2026 (development install, [VERIFY-LOG V-045–V-047](docs/VERIFY-LOG.md)).

| | |
|---|---|
| ![Suggest edit composer](docs/images/01-composer.jpg) **1. Suggest edit on selected text**: which copy, new text, reason, evidence | ![Byline and highlights](docs/images/02-byline-highlights.jpg) **2. Highlights on the page and "Emend · 5" in the byline** |
| ![Queue with an agent suggestion](docs/images/03-queue-agent.jpg) **3. The queue: an agent's suggestion, declared name, the person who asked, reason, evidence** | ![Preview](docs/images/04-preview.jpg) **4. Preview: exactly what will be written** |
| ![Conflict](docs/images/05-conflict.jpg) **5. The competing suggestion after the apply: Conflict, nothing written** | ![Settings guide](docs/images/06-settings-guide.jpg) **6. Settings: "Try Emend in 3 minutes"** |
| ![Live check](docs/images/07-live-check.jpg) **7. Run live check: 10 of 10 on this site** | ![Code block refused](docs/images/08-code-refusal.jpg) **8. Text in a code block is refused, with the reason** |

## What it does

| Surface | What you get |
|---|---|
| **Suggest edit** (selection menu) | Pick which copy when text repeats (labelled by neighbouring text), new text, reason, optional evidence link. Saved with a highlight; never edits the page. |
| **Review queue** (page byline) | Pending and Recent tabs, live verdicts, word-level change, author or "via *agent* (declared by agent) for *person*", reason and evidence. |
| **Preview → Apply** | Exact before/after paragraph; several suggestions in one page version; double clicks and retries apply at most once. |
| **Decision replies** | Accept and reject post "✔ Accepted by … in version 8" or "✖ Rejected by … Note: …" on the highlight thread, so Confluence notifies the author. |
| **Fix and undo through review** | *Choose the place* again when pasted text makes a place unclear; *Suggest a revert* proposes the reverse change for review; *Show highlight again* if someone resolved the highlight by hand; bulk reject of suggestions that can no longer apply. |
| **Admin settings** | "Try Emend in 3 minutes" guide, **Run live check** on your own site, reviewer policy (page editors or owner only), pages waiting for review and totals. |
| **Agents** | Rovo agent *Emend Copy Editor* and the same four tools over MCP for Claude Code, Cursor and other clients. |
| **Self-healing** | An hourly job reconciles interrupted applies without re-sending a write, retries highlights that couldn't be closed, and runs retention. |

## Try it

- **Install:** [install link][install-link] (Confluence Cloud; pick your site and approve the access).
- **Judges:** [docs/JUDGES.md](docs/JUDGES.md) is the five-minute path: install, open Confluence settings → **Emend**, follow **Try Emend in 3 minutes**, then **Run live check**.
- **Rovo:** in Rovo chat, pick **Emend Copy Editor** on a page and ask for a wording change.
- **MCP clients:** a site admin enables the app's tools (Atlassian Administration → Connected apps → Emend). Then:

  ```bash
  claude mcp add --transport http emend https://mcp.atlassian.com/forge/1f3d684d-4616-4adb-a9f4-2ef170ae1c52
  ```

  The agent skill is in [skills/emend/SKILL.md](skills/emend/SKILL.md).
- **Claude Code:** [external/](external/README.md) has `/emend-docs-from-pr <PR> <page URL>`, which turns a pull request into reviewed doc suggestions with the PR as evidence, and an example hook that blocks direct page edits through Atlassian's own MCP tools and points Claude Code at Emend instead.

## Architecture

![Emend architecture](docs/architecture.drawio.svg)

The diagram is editable: open `docs/architecture.drawio.svg` in draw.io. Details in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

| Layer | Stack |
|---|---|
| Platform | Atlassian Forge (Runs on Atlassian; no outside hosts, no AI model) |
| Products | Confluence Cloud, Rovo, Atlassian MCP (`rovo:mcp`) |
| Backend | TypeScript on Node.js 22, Forge SQL, scheduled trigger |
| Frontend | Forge UI Kit |
| Engine | Pure TypeScript storage-format parser, locator, planner and splicer, with no I/O |
| Tests | Vitest, fast-check property tests, fake Confluence, frozen holdout benchmark |

```text
manifest.yml       Forge modules, scopes, SQL, Rovo agent, MCP tools
src/engine/        pure TypeScript: tokenize, flatten, normalize, locate, plan, splice, invariant I-1
src/service/       create, queue, preview/accept/reconcile, reject/withdraw, guide, live check, demo
src/confluence/    REST v2 adapters; write.ts is the only page writer
src/store/         Store interface: Forge SQL and in-memory implementations, migrations
src/agent/         Rovo action / MCP handlers (propose only)
src/frontend/      UI Kit: composer, review queue, settings
test/              engine, property, service (fake Confluence), boundary, manifest
bench/             offline engine benchmark with a frozen holdout
```

### Security and privacy

- Identity and page come from the Forge resolver context, never from the request payload.
- Apply needs Confluence's own "can update this page" check (or page ownership, if the admin chose that policy), and the write runs **as the reviewer**, so Confluence checks again.
- Only `review.accept` can mint the write capability that `src/confluence/write.ts` requires. Agent code can't import either (`test/boundary/imports.test.ts`).
- No `permissions.external`, no `llm` module: nothing leaves Atlassian, and no model touches the write path. Evidence links are shown, never fetched.
- Stored: quotes, short context, replacements, reasons, evidence URLs, versions, hashes and audit rows; never whole page bodies. Decided suggestion text is cleared after 180 days, audit rows after 365. See [docs/PRIVACY.md](docs/PRIVACY.md) and [docs/THREAT-MODEL.md](docs/THREAT-MODEL.md).

## Results

| Evidence | Result | Source |
|---|---|---|
| Frozen holdout, 100 synthetic pages | 45/45 correct applies (byte-identical), **0 incorrect edits**, 0/55 missed refusals | [BENCHMARK.md](docs/BENCHMARK.md) |
| Live: propose → preview → apply on Confluence | PASS, new version authored by the reviewer, highlight resolved | [V-009](docs/VERIFY-LOG.md) |
| Live: edit between preview and apply | "The page changed since your preview", no write; then Conflict | [V-031](docs/VERIFY-LOG.md) |
| Live: double click on Apply | exactly one new version | [V-014](docs/VERIFY-LOG.md) |
| Live: view-only user | can suggest, cannot apply | [V-015](docs/VERIFY-LOG.md) |
| Live: Rovo agent and Claude Code over MCP | suggestions created with evidence; no write path | [V-019–V-022](docs/VERIFY-LOG.md) |

The benchmark's pages and expectations are self-authored and synthetic; read the caveats in BENCHMARK.md. Every live claim has a dated row in [VERIFY-LOG.md](docs/VERIFY-LOG.md).

## Tests

```bash
npm ci
npm run typecheck && npm run lint && npm test   # 241 tests
npm run bench                                   # offline engine benchmark, dev split
npm run bench:holdout                           # frozen holdout gate (CI)
```

CI runs all of these on every push ([.github/workflows/ci.yml](.github/workflows/ci.yml)).

## Run it yourself

Needs Node.js 22.12 or later and the [Forge CLI](https://developer.atlassian.com/platform/forge/getting-started/) logged in with `forge login`.

```bash
forge register                      # once, creates your own app id
npm run deploy:dev
forge install --site <site>.atlassian.net --product confluence -e development
```

## Known limitations

- Emend guards edits made **through Emend**. People, other apps and Rovo can still edit pages directly.
- Whether Confluence rejects a write based on a stale page version has not been tested live (spike S2). Emend re-reads before writing and checks the written version afterwards, so it **detects** a concurrent edit; it does not claim to prevent one.
- Edits stay inside one paragraph, list item, heading or table cell. Structural edits, macros, code blocks, mentions and text across a link edge are refused.
- The inline highlight can fail near links and macros; the suggestion is kept and marked "Not highlighted".
- No one-click undo: *Suggest a revert* proposes the reverse change for review. Blog posts and live docs aren't supported.
- Agent names are self-declared ("declared by agent"); the person who invoked the agent is verified.

## Docs

[ARCHITECTURE](docs/ARCHITECTURE.md) · [THREAT-MODEL](docs/THREAT-MODEL.md) · [JUDGES](docs/JUDGES.md) · [VERIFY-LOG](docs/VERIFY-LOG.md) · [BENCHMARK](docs/BENCHMARK.md) · [DECISIONS](docs/DECISIONS.md) · [MANUAL-TESTS](docs/MANUAL-TESTS.md) · [PRIVACY](docs/PRIVACY.md) · [VIDEOS](docs/submission/VIDEOS.md)

## What's next

1. Prove or rule out stale-write prevention live (S2) with a second user.
2. Blog posts (needs new scopes) and edits that span two paragraphs.
3. Marketplace listing: submitted for review 27 Dec 2026 (ticket [ECOHELP-203303](https://ecosystem.atlassian.net/servicedesk/customer/portal/34/ECOHELP-203303)); publish once Atlassian approves it.

## Licence

MIT. See [LICENSE](LICENSE).

[install-link]: https://developer.atlassian.com/console/install/1f3d684d-4616-4adb-a9f4-2ef170ae1c52?signature=AYABePXyFNKFS0BziUm13m%2B9ldcAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBBL1kOqPNkaNyQ2CFZNDaVQAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDOYdImsgATwiGkvirgIBEIA7Af0ISl%2FxTv9msY2bjp%2F9fpk7z3gs%2BMMJyEk9SNdgyZGFlmsfmK4wtCO5qpqWEXKHy4ASOnSEW%2FOhs9UAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgH042LtrJ00tEXsNVoG7Af8AAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMpep4%2BKfmJEsdx9gkAgEQgDtugcGNXH7R9cPC0kxhNVASoRnATVnoS2x2xEhqsNTUjQO97QlQBPnBwRzB0YeMN61UACLIqhXVtLnVMwAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAa0qiMmsRxZI0QhuL7Nwij4AAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAxMZTUrPiBHdFIsHe4CARCAOwVgBkuHWgvy2go9Gr%2FUKB0JxaF7gDL%2BEJvUzz95Qt64dHmOG7N48bJCFD9xVbBV198YOKzO9RcznBiIAgAAAAAMAAAQAAAAAAAAAAAAAAAAAEf5OVHRhafO%2BlmKKKO0OT%2F%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADJu90H%2Bcec%2BF5QR6IpuAjdp0o%2FBtEInyzqyl17F%2Fj7OxmhcL6MMX2jKR1D%2FeDHgq7HQ3bijPtXZpxiJEIz%2FvxRlmSc%3D&product=confluence
