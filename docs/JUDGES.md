# Install and try Redline

Redline is a working name. This guide describes the planned build. Live verification is still pending in [VERIFY-LOG.md](VERIFY-LOG.md). Replace the placeholders and test these steps on a fresh site before distribution.

## Install

1. Open the install link: `<INSTALL_LINK>`.
2. Choose a Confluence Cloud site where you can install apps. Approve the requested scopes.
3. Open Confluence Settings → Redline. Choose a test space and select **Create demo page**. The planned page is “Redline demo – Refund policy”. It includes Ready, Conflict-to-be, Ambiguous and agent-declared examples.
4. Open that page in published view. When Forge asks, allow access for your user. The reviewer needs page edit permission. With owner-only policy, the reviewer must also own the page.

Use disposable demo content for these steps. A second user is needed to demonstrate a colleague's conflicting edit. If any undocumented setup is needed, record it as an LT-30 failure and update this guide.

## J-1: Propose and accept

1. Select “refund window is 14 days” on the published demo page. Choose **Suggest edit**.
2. If the phrase appears more than once, select the intended occurrence using its surrounding text.
3. Enter “refund window is 30 days”, a reason and an optional ticket or PR URL. Select **Suggest edit**.
4. Confirm the suggestion is saved. A highlight should appear. If Confluence cannot anchor it, the saved suggestion remains in the queue as **Not highlighted**.
5. As a reviewer, open the Redline page byline. Find the suggestion and select **Preview & accept**. Read the full before and after paragraph and any formatting warning.
6. Select **Apply to page as <your name>**. Reload the page. Check the new wording, the new version's author, the resolved highlight and the lower pending count.

Saving a suggestion does not replace page text. Only the reviewer's Apply step does that. If the preview expires or the page changes, preview again.

## J-2: Conflict

1. Create a fresh suggestion on a phrase in the demo page.
2. Have the second user edit that target phrase in the native editor and publish.
3. Open the Redline queue as reviewer. Expect **Conflict** and “The text changed after this was suggested.” Compare the original and current text.
4. Reject the suggestion, with an optional note. Redline must not overwrite the colleague's text. Copy replacement is available for a separate manual edit.

## J-3: Ambiguous

1. Use the seeded Ambiguous case. For a fresh case, propose a change, then duplicate its paragraph and surrounding context so the quote fallback has multiple matches and no surviving marker uniquely identifies the target.
2. Open the queue. Expect **Ambiguous**, with the number of possible matches. Redline must not guess or apply.
3. Reject the suggestion. Re-anchoring is not part of MVP.

A surviving unique marker can still identify a duplicated phrase. Duplication alone does not prove ambiguity. Use the fixture verified by LT-04.

## Optional agent route

These steps require agent intake in the installed build. Check LT-20–LT-23 before presenting them as verified.

### Rovo

1. Open Rovo on the demo page. Select **Redline Copy Editor**.
2. Ask it to propose a specific wording change. Include the page URL and, if available, a ticket or PR link as evidence.
3. Confirm the CREATE action if prompted. Read the returned suggestion ID and pending status.
4. Open the page's Redline queue. Check the reason, evidence, invoking human and agent label. Agent labels are marked **declared by agent**.
5. Preview and decide as a human reviewer, following J-1. The agent cannot accept or reject.

### External MCP with Claude Code

1. A site admin enables the app's tools: **Atlassian Administration → Apps → Sites → site → Connected apps → Redline → tools**. External tools are off by default.
2. Replace `<APP_UUID>` with the installed app's UUID, then run:

   ```bash
   claude mcp add --transport http redline https://mcp.atlassian.com/forge/<APP_UUID>
   ```

3. In Claude Code, run `/mcp` and complete OAuth for a user who can view the page.
4. Ask the agent to use `get-page-text`, then `suggest-page-edit` with a short exact quote, replacement, reason and evidence URL. On development installs, tool names carry an `_development` suffix.
5. Check the returned suggestion ID in Confluence. Review it through J-1. The four tools and ambiguity retry are documented in [the agent skill](../skills/redline/SKILL.md).

Automation-rule agents do not call the CREATE action. Use interactive Rovo or an enabled MCP client.

## Cleanup and limitations

Settings → **Remove demo data** asks for confirmation naming the page. It must remove only app-created demo data. Do not use it as a general page cleanup tool.

- Redline only guards edits made through Redline. Other editors and apps can still edit directly.
- Inline highlights may fail near links or macros. The suggestion remains reviewable.
- Storage-format edits are limited to text within one paragraph or block. Structural edits, cross-block edits, blog posts and live docs are outside MVP.
- There is no undo. Use Confluence page history.
- S1–S7 are not yet verified. Do not assume lossless server round trips, stale-write prevention or draft protection until the corresponding live results are recorded.
