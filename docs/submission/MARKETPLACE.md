# Emend listing draft

Draft only: nothing is submitted, approved or certified. The listed app is its own registration (never list the install-link app): built by `node scripts/edition-marketplace.mjs` into `editions/marketplace/`, app ID `52dda895-05b8-41cb-a3a1-32838e99a1ed` (registered 21 Dec 2026 in Developer Space "Vivek Ramakrishna Apps"; production 2.0.0 deployed 21 Dec). Release behavior: "Let me control when app is published", so it stays unlisted until you click Publish.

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

## Release fields to complete

Install URL: {{TBD}} · Support contact: {{TBD}} · Privacy policy URL: {{TBD}} · EULA: {{TBD}} · Pricing: {{TBD}} · Screenshots (1840×900): {{TBD}} · Video: {{TBD}} · App icon: {{TBD}} · Listing ticket: {{TBD}}.
