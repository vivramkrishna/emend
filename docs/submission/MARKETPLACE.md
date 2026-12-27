# Emend listing draft

Submitted 27 Dec 2026 (ECOHELP-203303); not approved or published yet. The listed app is its own registration (never list the install-link app): built by `node scripts/edition-marketplace.mjs` into `editions/marketplace/`, app ID `52dda895-05b8-41cb-a3a1-32838e99a1ed` (registered 21 Dec 2026 in Developer Space "Vivek Ramakrishna Apps"; production 2.0.0 deployed 21 Dec). Release behavior: "Let me control when app is published", so it stays unlisted until you click Publish.

**Listing title:** Emend

**Tagline:** Suggested edits for Confluence, from people and AI agents.

**Highlights**

- Suggest a change on any published page: new text, reason and evidence. The page doesn't change until an editor applies it.
- Editors preview the exact paragraph before and after, then apply it as a new page version in one click.
- Emend refuses, with a reason, when the text has changed, repeats, or sits somewhere it can't edit safely. Agents through Rovo or MCP can propose but never apply.

## Description

Confluence has comments but no suggesting mode, so corrections get retyped by hand, or not at all. Emend turns "this should say 30 days" into a change the page's editor can check and apply.

Select text, choose **Suggest edit**, and enter the new wording, a reason and an optional ticket or pull-request link. Emend highlights the text; the page is unchanged. Editors open **Emend** in the page byline to see every suggestion with a live verdict. **Preview & accept** shows the whole paragraph before and after; **Apply** writes that change and nothing else as a new version by the editor, and replies on the highlight so the author is notified.

When the page has moved on, Emend says so: **Conflict** if someone changed the text, **Ambiguous** if it now appears in several places, **Not supported** inside macros, code blocks or mentions. It never guesses.

AI agents use the same queue. The Rovo agent *Emend Copy Editor* and Emend's MCP tools for Claude Code, Cursor and other clients can read a page and propose changes with evidence. They can't apply, accept or reject.

Admins choose who can review (page editors, or page owners only), see pages waiting for review, and can run a live check of the safety rules on their own site.

## Privacy and security summary

Runs on Atlassian: no external hosts and no AI model. Every read and write runs as the user, so Confluence's permissions apply. Emend stores the quoted text with short context, the suggestion, reason, evidence link, versions and an audit trail in Forge SQL; never whole pages, emails or names. Decided suggestion text is cleared after 180 days and audit rows after 365. See docs/PRIVACY.md and docs/THREAT-MODEL.md.

Limits: Emend guards edits made through Emend, not direct edits. Edits stay within one paragraph, list item, heading or table cell. Blog posts and live docs aren't supported. There is no one-click undo; *Suggest a revert* proposes the reverse change for review.

## Data security and privacy questionnaire (draft answers)

| Question | Answer |
|---|---|
| Does the app store end-user data outside Atlassian? | No. Forge SQL only; no `permissions.external`. |
| Does it process personal data? | Atlassian account IDs of authors, reviewers and agent invokers. No emails or names stored. |
| Data retention | Decided suggestion text 180 days, audit 365 days, pending kept until decided. |
| Uses AI / LLM? | No. Agents are the customer's own (Rovo, MCP clients); Emend runs no model. |
| Data residency | Forge-hosted storage; follows Forge's data residency support. Confirm current status before submitting. |
| Logs | Operation timings and error codes; no page bodies or SQL parameter values. |

## Listing images (made 21 Dec 2026)

All in `docs/images/listing/`. Screenshots are 4K frames from the recorded clips (`video/edit/listing-frames.sh`), framed by
the Remotion compositions `ListingShot`, `ListingHero` and `ListingLogo` (`video/remotion/Listing.tsx`). Rebuild:
`video/edit/listing-frames.sh`, then `npx remotion still remotion/index.ts <Composition> <out> --props='{"image":"1-suggest"}'` from `video/`.

| Use | File | Size |
|---|---|---|
| Logo | `logo-144.png` | 144×144 |
| Hero banner (page design "Hero & highlights") | `hero-960x600.png` | 960×600 |
| Highlight 1 | `1-suggest.png` | 1840×900 |
| Highlight 2 | `2-preview.png` | 1840×900 |
| Highlight 3 | `3-conflict.png` | 1840×900 |
| More screenshots | `4-agent.png` | 1840×900 |

The frames come from the judges' development install, so the byline says "(Development)". The crops leave out the
byline; the composer frame shows the top bar only.

**Highlight 1** · `1-suggest.png`
- Title (≤ 50): Suggest a change on any published page
- Summary (≤ 220): Select text and choose Suggest edit. Give the new wording, a reason and an optional ticket or pull-request link. If the text appears more than once, pick which copy. The page doesn't change yet.

**Highlight 2** · `2-preview.png`
- Title: Preview the paragraph, then apply it
- Summary: Editors see the whole paragraph before and after. Apply writes that change and nothing else as a new page version by the editor, and replies on the highlight so the author is notified.

**Highlight 3** · `3-conflict.png`
- Title: Refuses instead of guessing
- Summary: If someone changed the text after it was suggested, Emend marks it Conflict and writes nothing. It also refuses text that now repeats, or sits in a macro, code block or mention.

**More screenshots**
- `4-agent.png` caption (≤ 220): A suggestion from the Rovo agent Emend Copy Editor, labelled Agent with the person who asked. Agents through Rovo or MCP can propose but never apply, accept or reject.

**Categories (as submitted):** Content and communication · Software development. **Keywords (fixed list, as submitted):** Documentation, Artificial Intelligence, Knowledge Base, Workflow.

## Release fields

| Field | Value |
|---|---|
| App | Emend, app ID `52dda895-05b8-41cb-a3a1-32838e99a1ed` (check the exact ID in the form's picker; never the judges' `1f3d684d…`) |
| Product compatibility | Confluence Cloud |
| Release behavior | Let me control when app is published |
| App stores personal data | No (account IDs only, in Forge SQL; no names, emails or avatars) |
| Install URL | None: customers install from the listing. (A shared install link for this app exists since 21 Dec; it stops working once the listing is submitted.) |
| License / pricing | Commercial - no charge (free). Source code license agreement left empty. |
| EULA | Standard EULA: Yes (Bonterms). Provider-specific terms empty. |
| App version supported | Yes |
| Release summary (≤ 80) | First Marketplace release of Emend: suggested edits for Confluence |
| Release notes (≤ 1000) | - Suggest edits on published pages with a reason and evidence link<br>- Preview the paragraph before and after; apply as a new page version<br>- Conflict, Ambiguous and Not supported verdicts instead of guessing<br>- Rovo agent and MCP tools that can propose but never apply<br>- Admin settings: reviewer policy, pages waiting for review, live check |
| Documentation URL | https://github.com/vivramkrishna/emend#readme |
| Data security and privacy statement | https://github.com/vivramkrishna/emend/blob/main/docs/PRIVACY.md |
| Security policy | https://github.com/vivramkrishna/emend/blob/main/SECURITY.md |
| Support | Support ticketing system + Track work items: https://github.com/vivramkrishna/emend/issues |
| Video | https://youtu.be/1JIUCAabjBc (submission video, 3:44) |
| Developer console Distribution | Done 21 Dec: Sharing with anyone, Confluence only; company "Independent developer", support = GitHub Issues, privacy = PRIVACY.md, stores personal data No (same values as the judges' app) |
| Listing ticket | **ECOHELP-203303** "Marketplace Approval for Emend", https://ecosystem.atlassian.net/servicedesk/customer/portal/34/ECOHELP-203303 (submitted 27 Dec 2026; P&S tab and Forge security questionnaire submitted and ticket commented 27 Dec; Waiting for Atlassian) |
| Marketplace app | 3234984137, key `com.vivramkrishna.emend`, version 2.0.0 (build 2000000): https://marketplace.atlassian.com/manage/apps/3234984137/versions |

Vendor: "Vivek Ramakrishna Apps" already exists and passed Partner Verification for Plainsight (ECOHELP-196692, 12 Dec),
so the ticket may ask only for the Privacy & Security tab and the Security Questionnaire for this app.
