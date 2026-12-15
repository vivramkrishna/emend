# Human TODO: final submission

Rewritten 14 Dec 2026 for the final pass. Account, public and payment actions are yours; Claude does the rest after
each explicit yes. Deadline **22 Dec 2026, 12:00 PT** (23 Dec, 01:30 IST); target Sat 19 Dec. Judging runs
5 Jan – 3 Feb 2027, so the install link and the production app must keep working until then.

## Already settled

- Name **Emend** (was Redline). Category **Apps for Software Teams**, single bonus **Best app with Atlassian MCP** (D-45).
- Development 2.16.x deployed and installed on `one-atlas-xqoh`; external MCP tools enabled; live Claude Code run (V-051).
- Videos V1–V5 rendered (`video/out/`), README screenshots, 3:2 thumbnail, SECURITY.md, PRIVACY.md, paste-ready
  [DEVPOST.md](submission/DEVPOST.md), [YOUTUBE.md](submission/YOUTUBE.md). `npm audit`: 0 (overrides incl. domutils ^4.1.2).

## Do these in order

1. ✅ **Done 14 Dec by Claude:** app renamed Emend, avatar and description set.
   (Original step: **Rename the app in the developer console**.)
   developer.atlassian.com/console/myapps → **redline** → **Settings** → General settings → **Name**: `Emend` →
   optional **Change avatar**: upload `docs/images/app-avatar.png` → **Save changes**. The install page, the consent
   screen and Atlassian Administration → Connected apps all show this name; today they say "redline".

2. ✅ **Done 14 Dec:** production 2.1.0 deployed. (Original step: **Say yes to the production deploy.**) Claude runs `forge deploy -e production --non-interactive`. If the safety check
   blocks Claude, run it yourself from the repo folder. Expect Ecoscanner tickets about a day later; the overrides are
   already in place, and Claude drafts the reply.

3. ✅ **Done 14 Dec:** history scrubbed, repo public, CI green. (Original step: **Say yes to the public GitHub repository**) `vivramkrishna/emend` (MIT). Decide about history first: old versions of
   PROJECT_STATUS.md in the commit history contain two of your Gmail addresses (removed from the current files) and one
   competitor note. Options: (a) publish as is; (b) Claude rewrites the history before the first push with
   `git filter-repo --replace-text` (commit hashes change; safe only because nothing is pushed yet and while no other
   session is editing this repo). Claude recommends (b). Commit author email is already public on the Plainsight repo.
   Then Claude runs `gh repo create vivramkrishna/emend --public --source=. --remote=origin --push`.

4. ✅ **Done 14 Dec:** sharing on (anyone), install link in README, JUDGES.md and DEVPOST.md. (Was: **Turn on sharing**; Claude filled the form; you pressed **Save changes**, ticked
   **Confluence** and sent the link.)
   Console → Emend → **Distribution** → Edit → Distribution status **Sharing**; products **Confluence**; privacy
   policy URL `https://github.com/vivramkrishna/emend/blob/main/docs/PRIVACY.md`; support / contact
   `https://github.com/vivramkrishna/emend/issues` → Save → copy the **installation link** and send it to Claude.
   Claude puts it in README, JUDGES.md and DEVPOST.md (it must be in the repo, not only in a git-ignored file).

5. **Fresh-site check** (LT-30). Give Claude a Confluence Cloud site that has never had Emend (a free site works; a
   site holds only one environment of an app, so not `one-atlas-xqoh`). Sign in there in the built-in browser and do
   the install click yourself. Claude then follows JUDGES.md exactly as a judge, times it, and logs the result.

6. **Phone-verify the YouTube channel** (Studio → Settings → Channel → Feature eligibility → verify phone). On 15 Dec
   v1/v2 failed with "Daily upload limit reached"; verification raises the limit and makes description links
   clickable. V4 and V5 are already public. Then:
   **Upload the videos to YouTube** with the titles, descriptions and settings in
   [YOUTUBE.md](submission/YOUTUBE.md). **V1 must be Public** (Devpost refuses unlisted). Upload each `.srt`.
   Send Claude the five links.

7. **Say yes to the final docs push.** Claude replaces `{{…}}` placeholders and "coming soon" in README, VIDEOS.md and
   DEVPOST.md, then pushes.

8. **Devpost** (codegeist2026.devpost.com). With your yes, Claude fills the draft with you from DEVPOST.md, field by
   field. Yours: submitter type, country, province ("N/A"), organization ("N/A" if none), survey ratings, eligibility
   checkboxes, and the final **Submit**. Claude never presses Submit.

9. **Pre-submit check** (Claude, after step 8): preview page renders, V1 plays, install link opens the consent page,
   gallery images and repo links resolve.

## Your decisions

- **Developer name.** The console shows the app owner as **Maya Patel** (your account's public name, changed for the
  demos). The install page and consent screen may show it too. Options: change the account's public name back before
  step 4 (the rendered videos keep the demo name; nothing needs re-recording), or leave it. The same account owns
  Plainsight, whose Marketplace identity check is still pending, so a real name is the safer choice.
- **Eligibility** (Q-8): age of majority, eligible residence, no Atlassian/Devpost employment conflict, and Emend is
  substantially different from your other entries (Plainsight: Business Teams, hidden-text safety; Emend: Software
  Teams, reviewed edits).
- **Marketplace**: not pursued (the single bonus is MCP). Revisit only after the deadline.

## Earlier items (done or superseded)

- [x] npm and Atlassian network access, `forge login`, Forge CLI 16, `app.rovo` in the manifest.
- [x] Test site `one-atlas-xqoh`, space SAT, development install and consent, second (view-only) user for LT-07.
- [x] Name chosen (Emend), category and bonus chosen, secrets and private-notes audit (REDLINE*.md never tracked).
- [ ] S2 interleaved edit by a second editor at the same moment: still not tested live; DEVPOST lists it under "What's next".
