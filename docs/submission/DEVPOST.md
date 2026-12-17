# Emend: Devpost submission (paste-ready)

Field by field, in the order Devpost's form asks. Rules: codegeist2026.devpost.com/rules. Deadline: **22 Dec 2026,
12:00 PT** (23 Dec, 01:30 IST). Every claim links to a row in [VERIFY-LOG](../VERIFY-LOG.md) or to
[BENCHMARK](../BENCHMARK.md). Placeholders in `{{…}}` are filled after the YouTube upload.
The install link and the public repository are live (14 Dec).

| Requirement | Where |
|---|---|
| Forge app integrating an Atlassian product | Confluence + Rovo, [Technology explanation](#technology-explanation) |
| Category and one bonus prize | [Additional info](#additional-info) |
| Public YouTube video under 5 minutes | V1 (3:44): https://youtu.be/1JIUCAabjBc |
| Installation link plus all setup steps | [Installation link](#installation-link) and [Testing instructions](#testing-instructions) |
| Text description of features | [About the project](#about-the-project) |
| Bonus write-up | [Best app with Atlassian MCP](#best-app-with-atlassian-mcp) |

---

## Project name

Emend

## Elevator pitch (≤ 200 characters)

Suggested edits for Confluence, from people and AI agents. A page editor previews the exact change and applies it, or Emend refuses when the page has moved on.

## Thumbnail

`docs/images/video-thumbnail-3x2.jpg` (1500×1000; Devpost crops thumbnails to 3:2). Upload it explicitly: Plainsight's project showed Devpost's placeholder until it was set by hand.

## Video demo link

https://youtu.be/1JIUCAabjBc

## Built with

forge, typescript, react, forge-ui-kit, forge-sql, rovo, mcp, confluence, node.js, vitest, fast-check

## "Try it out" links

- https://github.com/vivramkrishna/emend
- https://github.com/vivramkrishna/emend/blob/main/docs/JUDGES.md
- https://youtu.be/1JIUCAabjBc

## Image gallery (upload in this order; captions in brackets)

1. `docs/images/01-composer.jpg` [Select text → Suggest edit. The phrase appears three times, so the author picks which copy.]
2. `docs/images/02-byline-highlights.jpg` [The page doesn't change: suggested phrases are highlighted and the byline shows Emend · 5.]
3. `docs/images/03-queue-agent.jpg` [The review queue: the change word by word, who asked, why, the evidence and a live verdict. Agents are labelled.]
4. `docs/images/04-preview.jpg` [Preview: the whole paragraph before and after. Nothing else on the page changes.]
5. `docs/images/05-conflict.jpg` [After one suggestion is applied, the competing one is a Conflict. Emend writes nothing.]
6. `docs/images/08-code-refusal.jpg` [Text inside a code block is refused, with the reason.]
7. `docs/images/07-live-check.jpg` [Run live check proves the rules on your own site: 10 of 10.]
8. `docs/images/06-settings-guide.jpg` [Try Emend in 3 minutes: the judge path inside the app.]

## "Created by" contribution (project page sidebar)

Built it solo, with Claude Code and Codex as pair programmers: the research, the edit engine, the Forge app, the Rovo agent and MCP tools, 241 tests and the demo videos. I wanted one thing from Confluence: let me suggest "30 days" without retyping the page, and let the agent do the same without letting it touch the page.

---

## About the project

*(Devpost's main story field. Markdown.)*

**Emend gives Confluence a suggesting mode, for people and for AI agents.** Select text, suggest the new wording with a reason and a link. A page editor previews exactly what will be written and applies it as a new page version, or Emend refuses when the text has changed since.

**[⬇️ Install Emend (Confluence)](https://developer.atlassian.com/console/install/1f3d684d-4616-4adb-a9f4-2ef170ae1c52?signature=AYABePXyFNKFS0BziUm13m%2B9ldcAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBBL1kOqPNkaNyQ2CFZNDaVQAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDOYdImsgATwiGkvirgIBEIA7Af0ISl%2FxTv9msY2bjp%2F9fpk7z3gs%2BMMJyEk9SNdgyZGFlmsfmK4wtCO5qpqWEXKHy4ASOnSEW%2FOhs9UAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgH042LtrJ00tEXsNVoG7Af8AAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMpep4%2BKfmJEsdx9gkAgEQgDtugcGNXH7R9cPC0kxhNVASoRnATVnoS2x2xEhqsNTUjQO97QlQBPnBwRzB0YeMN61UACLIqhXVtLnVMwAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAa0qiMmsRxZI0QhuL7Nwij4AAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAxMZTUrPiBHdFIsHe4CARCAOwVgBkuHWgvy2go9Gr%2FUKB0JxaF7gDL%2BEJvUzz95Qt64dHmOG7N48bJCFD9xVbBV198YOKzO9RcznBiIAgAAAAAMAAAQAAAAAAAAAAAAAAAAAEf5OVHRhafO%2BlmKKKO0OT%2F%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADJu90H%2Bcec%2BF5QR6IpuAjdp0o%2FBtEInyzqyl17F%2Fj7OxmhcL6MMX2jKR1D%2FeDHgq7HQ3bijPtXZpxiJEIz%2FvxRlmSc%3D&product=confluence)** · **Judge guide:** https://github.com/vivramkrishna/emend/blob/main/docs/JUDGES.md · **More videos:** https://www.youtube.com/playlist?list=PLTTE2nfOad-c

*(Devpost's "Try it out" links are capped at 255 characters, so the long install link goes here in the story and in
Additional info, not in "Try it out".)*

### Inspiration

Confluence Cloud has no suggesting mode. A teammate who spots "refund window is 14 days" on a policy page that should say 30 leaves a comment, and someone retypes it later, maybe. The request for a suggest-changes mode ([CONFCLOUD-82676](https://jira.atlassian.com/browse/CONFCLOUD-82676)) is still open.

Agents made it urgent. Rovo, the Atlassian MCP server and tools like Claude Code can now change pages as the person who asked them. "Update the runbook from this PR" either writes straight to the page with no review, or stays a chat reply nobody applies. Atlassian started rolling out suggested-edit tools for agents in October 2026, which confirms the need. We wanted one reviewed queue for people **and** any agent, where the reviewer sees exactly what will be written and the app says no when the page has moved on.

### What it does

- **Suggest edit** on selected text: new text, reason, evidence link. If the phrase repeats, the author picks which copy. The page doesn't change; Confluence highlights the text.
- **Review queue** in the page byline (**Emend · 5**) with a live verdict for each suggestion: Ready, Conflict, Ambiguous or Not supported.
- **Preview → Apply**: the whole paragraph before and after. Apply writes exactly that change as a new page version **as the reviewer**, and replies on the highlight thread so the author knows. Several ready suggestions can be applied in one version.
- **Refuse instead of guess**: changed text, repeated text with no clear original, macros, code blocks, mentions and link edges are refused with a reason. Nothing is written.
- **Agents propose, people apply**: the Rovo agent *Emend Copy Editor* and an MCP server expose four tools (read page text, suggest, list, status). There is no tool that applies.
- **Judge path**: *Try Emend in 3 minutes* in the settings page, a demo page with two competing suggestions for the same sentence, and **Run live check**, which proves the safety rules on your own site and cleans up after itself.

### How we built it

One Forge app: UI Kit screens, Forge SQL, four `action` modules, a `rovo:agent`, a `rovo:mcp` server and an hourly scheduled trigger. No external hosts, no AI model.

The core is a pure TypeScript engine. It parses Confluence storage XHTML, finds the quoted text, plans the smallest edit and splices it back, then checks that every byte and tag outside the edit is unchanged (invariant I-1). Apply needs a single-use preview token bound to the reviewer, page, version and the planned body's hash; the page is re-read and re-planned before the one write. The write capability is created only by the human review path, and a test fails the build if agent code can import the writer.

### Challenges we ran into

- Confluence re-serializes macro tags on every save ([V-002](../VERIFY-LOG.md)), so "same page" needed a canonical hash that ignores attribute order but nothing else.
- Highlights sometimes landed on a different copy of a repeated phrase; Emend now re-reads and closes a misplaced highlight instead of misleading the reviewer.
- Lost write responses: an apply attempt is recorded before writing and reconciled by hash, never by writing twice (V-014).
- UI Kit text inputs bound to state lost keystrokes typed faster than the bridge round trip. We found it while recording the demo and fixed it with uncontrolled inputs (V-049).

### Accomplishments that we're proud of

- 0 incorrect edits and 0 missed refusals (0/55) on a frozen 100-case holdout; 45 of 45 applies byte-identical to an independently rendered expected page ([BENCHMARK.md](../BENCHMARK.md)). The cases are synthetic and self-authored.
- Live on Confluence: propose → preview → apply (V-009), an edit between preview and apply refused (V-031), a double click writing once (V-014), a view-only user unable to apply (V-015), Rovo and Claude Code suggesting with evidence (V-019–V-021, V-051), and a planted prompt injection changing nothing (V-022).
- 241 automated tests, including property tests and a fake Confluence.

### What we learned

Refusing is a feature. Reviewers trust a tool that says "this changed, I won't touch it" more than one that tries to be clever.

### What's next

Test stale-write prevention with a second editor at the same moment, blog posts, edits that span two paragraphs, and a Marketplace listing.

### Limits (stated plainly)

Emend guards edits made through Emend; people and other apps can still edit pages directly. Edits stay inside one paragraph, list item, heading or table cell. Macros, code blocks, mentions and text across a link edge are refused, not guessed. Live docs and blog posts are not supported.

---

## Additional info

**Category:** Apps for Software Teams

**Bonus prize (single choice):** Best app with Atlassian MCP

### Installation link

Production app `1f3d684d-4616-4adb-a9f4-2ef170ae1c52`, shared from the developer console → Distribution. Confluence.

```
https://developer.atlassian.com/console/install/1f3d684d-4616-4adb-a9f4-2ef170ae1c52?signature=AYABePXyFNKFS0BziUm13m%2B9ldcAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBBL1kOqPNkaNyQ2CFZNDaVQAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDOYdImsgATwiGkvirgIBEIA7Af0ISl%2FxTv9msY2bjp%2F9fpk7z3gs%2BMMJyEk9SNdgyZGFlmsfmK4wtCO5qpqWEXKHy4ASOnSEW%2FOhs9UAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgH042LtrJ00tEXsNVoG7Af8AAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMpep4%2BKfmJEsdx9gkAgEQgDtugcGNXH7R9cPC0kxhNVASoRnATVnoS2x2xEhqsNTUjQO97QlQBPnBwRzB0YeMN61UACLIqhXVtLnVMwAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAa0qiMmsRxZI0QhuL7Nwij4AAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAxMZTUrPiBHdFIsHe4CARCAOwVgBkuHWgvy2go9Gr%2FUKB0JxaF7gDL%2BEJvUzz95Qt64dHmOG7N48bJCFD9xVbBV198YOKzO9RcznBiIAgAAAAAMAAAQAAAAAAAAAAAAAAAAAEf5OVHRhafO%2BlmKKKO0OT%2F%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADJu90H%2Bcec%2BF5QR6IpuAjdp0o%2FBtEInyzqyl17F%2Fj7OxmhcL6MMX2jKR1D%2FeDHgq7HQ3bijPtXZpxiJEIz%2FvxRlmSc%3D&product=confluence
```

If the link is regenerated in the console, update it here, in README.md and docs/JUDGES.md (`[install-link]`),
in the Devpost story line and in this Additional info field.

### Testing instructions

Confluence Cloud is required; Rovo is optional (step 6). About five minutes. Video of these steps: https://youtu.be/DyHBijQlHTo

1. **Install.** Open the install link, pick your site and approve the access. When Confluence first asks, allow Emend to act as you (Forge's one-time consent).
2. **Open the settings page.** Confluence → **Settings** (gear) → left menu under **Apps** → **Emend**. The guide *Try Emend in 3 minutes* ticks off each step.
3. **Create the demo page.** Pick a space → **Create demo page**. It adds "Emend demo – Refund policy" with five suggestions from you and an example agent.
4. **Preview and apply.** Open the demo page → **Emend** in the byline → on the *45 seconds* suggestion, **Preview & accept** → **Apply change as you** → reload. Page history shows a new version by you.
5. **Watch it refuse.** Open the queue again: the *60 seconds* suggestion is now **Conflict**, and Emend won't write it. Then select text inside the code block → selection menu (•••) → **Suggest edit**: refused, with the reason.
6. **Ask the agent (optional, needs Rovo).** In Rovo chat on the demo page, pick **Emend Copy Editor** and paste: `Payments raised the gateway timeout to 90 seconds in https://example.com/payments/pull/512. Suggest that fix on this page.` It proposes; it cannot apply.
7. **Run the live check.** Settings → Emend → Live check → pick a space → **Run live check**: 10 of 10 checks on a scratch page, which then goes to the trash.

Clean up: Settings → Emend → **Remove demo data**.

Optional MCP: a site admin enables the app's tools (Atlassian Administration → Apps → Sites → your site → Connected apps → Emend → expose tools to MCP-compatible apps). Then `claude mcp add --transport http emend https://mcp.atlassian.com/forge/1f3d684d-4616-4adb-a9f4-2ef170ae1c52` and `/mcp` to sign in.

Full guide: https://github.com/vivramkrishna/emend/blob/main/docs/JUDGES.md

### Technology explanation

*(How the project meets the main technology requirement.)*

Emend is built entirely on **Atlassian Forge** and integrates with **Confluence and Rovo**:

- **Confluence:** a selection context menu (Suggest edit), a dynamic byline item (the review queue with a live count), and a global settings page (guide, reviewer policy, site overview, live check, demo data). It reads and writes page bodies through the Confluence REST API as the user, and creates, replies to and resolves inline comments for highlights.
- **Rovo:** a `rovo:agent` (Emend Copy Editor), four `action` modules, and a `rovo:mcp` server exposing the same four propose-only tools to external MCP clients.
- **Forge platform:** Forge SQL (suggestions, apply attempts, preview tokens, page leases, audit), a scheduled trigger (hourly highlight repair and retention), UI Kit. No `permissions.external` and no AI model: nothing leaves Atlassian.

Source and manifest: https://github.com/vivramkrishna/emend (MIT).

### Other Additional-info answers

- **Project start date:** 5 December 2026 (first commit). **New or existing:** New.
- **App ID:** `1f3d684d-4616-4adb-a9f4-2ef170ae1c52`
- **Left for the human:** submitter type, country, Canada province ("N/A" if not in Canada), organization name ("N/A" if none), the survey ratings, and the eligibility checkboxes.

**Why this category:**

Emend is for the docs software teams run on: runbooks, API references, config and on-call pages. Those pages go stale with every pull request, and coding agents are now the ones best placed to notice. Emend lets an engineer or a coding agent propose the exact fix with the PR as evidence, and lets the doc owner apply it in one reviewed step, or see that the page has moved on.

**Experience building with Forge:**

What worked well:
- Forge SQL made the safety rules simple to enforce: a preview token, an apply attempt and a page lease are rows in one database, so "write once" holds even when the response is lost.
- One set of `action` modules serves Rovo and external MCP clients through `rovo:mcp`, with no second implementation.
- `forge lint` caught problems early, including an action description over Rovo's 255-character limit.

What we struggled with:
- Confluence storage XHTML isn't byte-stable across saves, so comparing pages needed a canonical form.
- UI Kit text inputs bound to state dropped fast keystrokes; uncontrolled inputs fixed it.
- External MCP needs a site admin to enable tools per app, the setting resets on reinstall, and development tool names carry a `_development` suffix.
- The Forge CLI 16 upgrade moved credentials to a new store, which logged us out mid-project.

What we would improve:
- A suggesting mode in Confluence itself, with an API for apps.
- Easier external MCP testing on a development site.
- Richer UI Kit components for side-by-side diffs.

**AI tools used:**

- Claude Code: the main coding partner for design, the TypeScript engine, Forge modules, tests, documentation, the screen recordings and the live MCP tests.
- OpenAI Codex CLI: parallel work reviewed by Claude Code: the first UI Kit screens, the offline benchmark with its frozen holdout, the fake Confluence used in tests, store conformance checks, and product-name research.
- Kokoro TTS (local): the synthetic narration in the demo videos.
- Inside the product: no AI model. Rovo and Claude Code are the agents Emend serves; they can only propose.

## Bonus prizes

### Best app with Atlassian MCP

`rovo:mcp` exposes `get-page-text`, `suggest-page-edit`, `list-page-suggestions` and `get-suggestion-status`. No tool can accept, reject or apply; a manifest test fails the build if one ever could. Page text goes to the agent marked as untrusted data.

Tested live from Claude Code over Atlassian's MCP server:
- **V-020:** Claude Code proposed a change with a pull-request link as evidence, and it waited in the page's queue for a person.
- **V-051:** the open-source command `/emend-docs-from-pr` ([external/](https://github.com/vivramkrishna/emend/tree/main/external)) read a branch that raised a gateway timeout from 30s to 45s, read the runbook page, and proposed exactly one fix ("timeout is 30 seconds" → "timeout is 45 seconds"). Emend returned it as pending; the page didn't change until a reviewer acted. The command also flagged the code block for a manual edit instead of guessing.

The repo also has a reusable agent skill ([skills/emend/SKILL.md](https://github.com/vivramkrishna/emend/blob/main/skills/emend/SKILL.md)) and an example Claude Code hook that blocks direct page edits through Atlassian's own MCP tools and points the agent to Emend. The hook is covered by tests, not yet by a live run.
