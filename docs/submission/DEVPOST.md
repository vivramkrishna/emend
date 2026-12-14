# Emend — submission draft

Draft only. Nothing here is submitted. Install link, video URL and Devpost link are pending; every claim below links to a VERIFY-LOG row or the benchmark.

**Tagline:** Suggested edits for Confluence, from people and AI agents, applied exactly or refused.

**Category:** Apps for Software Teams · **Bonus (one choice):** Best app with Atlassian MCP (decision D-45).

## Video

Submission video (public YouTube, under 5:00): _URL after upload_. Scripts and supporting videos: [VIDEOS.md](VIDEOS.md).

## Inspiration

Confluence Cloud has no suggesting mode. A teammate who spots "refund window is 14 days" on a policy page that should say 30 leaves a comment, and someone retypes it later, maybe. The request for a suggest-changes mode ([CONFCLOUD-82676](https://jira.atlassian.com/browse/CONFCLOUD-82676)) is still open.

Agents made it urgent. Rovo, the Atlassian MCP server and tools like Claude Code can now change pages as the person who asked them. "Update the runbook from this PR" either writes straight to the page with no review, or stays a chat reply nobody applies. Atlassian started rolling out suggested-edit tools for agents in October 2026, which confirms the need; we wanted one reviewed queue for people **and** any agent, where the reviewer sees exactly what will be written and the app says no when the page has moved on.

## What it does

- **Suggest edit** on selected text: new text, reason, evidence link. If the phrase repeats, the author picks which copy. The page doesn't change; Confluence highlights the text.
- **Review queue** in the page byline (**Emend · 3**) with a live verdict for each suggestion: Ready, Conflict, Ambiguous or Not supported.
- **Preview → Apply**: the whole paragraph before and after; Apply writes exactly that change as a new page version **as the reviewer**, and replies on the highlight thread.
- **Refuse instead of guess**: changed text, repeated text with no clear original, macros, code blocks, mentions and link edges are refused with a reason. Nothing is written.
- **Agents propose, people apply**: the Rovo agent *Emend Copy Editor* and an MCP server expose four tools (read page text, suggest, list, status). There is no tool that applies.
- **Judge path**: *Try Emend in 3 minutes* in the settings page, a demo page with two competing suggestions for the same sentence, and **Run live check**, which proves the safety rules on your own site and cleans up after itself.

## How we built it

One Forge app (UI Kit, Forge SQL, `rovo:agent`, `rovo:mcp`, an hourly scheduled trigger). The core is a pure TypeScript engine that parses Confluence storage XHTML, finds the quoted text, plans the smallest edit and splices it back, then checks that every byte and tag outside the edit is unchanged (invariant I-1). Apply needs a single-use preview token bound to the reviewer, page, version and the planned body's hash; the page is re-read and re-planned before the one write. The write capability is minted only by the human review path, and a test fails the build if agent code can import the writer. No external hosts, no AI model.

## Challenges

- Confluence re-serializes macro tags on every save (V-002), so "same page" needed a canonical hash that ignores attribute order but nothing else (D-30).
- Highlights sometimes landed on a different copy of a repeated phrase; Emend now re-reads and closes a misplaced highlight instead of misleading the reviewer (D-24).
- Lost write responses: an apply attempt is recorded before writing and reconciled by hash, never by writing twice (V-014, D-26).

## Accomplishments

- 0 incorrect edits and 0 missed refusals on a frozen 100-case holdout; 45 of 45 applies byte-identical ([BENCHMARK.md](../BENCHMARK.md)). The cases are synthetic and self-authored.
- Live on Confluence: propose → preview → apply (V-009), an edit between preview and apply refused (V-031), a double click writing once (V-014), a view-only user unable to apply (V-015), Rovo and Claude Code suggesting with evidence (V-019–V-021), and a planted prompt injection changing nothing (V-022).
- 241 automated tests, including property tests and a fake Confluence.

## What we learned

Refusing is a feature. Reviewers trusted the tool more once it said "this changed, I won't touch it" than when it tried to be clever.

## What's next

Test stale-write prevention with a second user (S2), blog posts, edits across two paragraphs, and a Marketplace listing.

## Built with

Atlassian Forge, Confluence Cloud REST v2, Forge SQL, Rovo, Model Context Protocol, TypeScript, UI Kit, Vitest, fast-check.

## MCP bonus

`rovo:mcp` exposes `get-page-text`, `suggest-page-edit`, `list-page-suggestions` and `get-suggestion-status`. With external tools enabled by an admin, Claude Code proposed a change with a pull-request link as evidence, and it waited in the page's queue for a person (V-020). No tool can accept, reject or apply. A reusable agent skill is in [skills/emend/SKILL.md](../../skills/emend/SKILL.md).

For coding agents there is [external/](../../external/README.md): a Claude Code command, `/emend-docs-from-pr <PR> <page URL>`, that reads a pull request, finds the sentences it made wrong on a Confluence page and proposes each fix with the PR as evidence; and an example hook that blocks direct page edits through Atlassian's own MCP tools and sends Claude Code to Emend instead. We ran the command live from Claude Code over Atlassian's MCP server (VERIFY-LOG V-051): given a branch that raised a gateway timeout from 30s to 45s and the runbook page, it proposed exactly one fix, Emend returned it as pending, and the page did not change until a reviewer acted. The hook is covered by tests, not yet by a live run.

## Links

Install: {{TBD}} · Repository: {{TBD}} · Video: {{TBD}}
