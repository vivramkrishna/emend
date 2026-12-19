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

5. ~~**Fresh-site check** (LT-30).~~ **Done by Claude (19 Dec), PASS: V-023.** New site emend-judge1, production 2.1.0, live check 10/10. Was: Give Claude a Confluence Cloud site that has never had Emend (a free site works; a
   site holds only one environment of an app, so not `one-atlas-xqoh`). Sign in there in the built-in browser and do
   the install click yourself. Claude then follows JUDGES.md exactly as a judge, times it, and logs the result.

6. ~~YouTube~~ **Done (17 Dec).** Phone verified; all five videos Public with captions, thumbnails and end
   screens; playlist https://www.youtube.com/playlist?list=PLTTE2nfOad-c. Links in
   [YOUTUBE.md](submission/YOUTUBE.md#published-17-dec-2026).

7. ~~Final docs push~~ **Done (17 Dec).** Video links are in README, JUDGES, VIDEOS.md, DEVPOST.md and the website
   (https://vivramkrishna.github.io/emend/). Only the Devpost URL is still "coming soon".

8. **Devpost**: draft filled by Claude (17 Dec); **your part is left.** Draft: submission 1352850,
   preview https://devpost.com/software/emend-9dabsy. Saved: name, pitch, 3:2 thumbnail, story (install button,
   judge guide, playlist), 11 Built-with tags, 3 Try-it links (repo, JUDGES.md, website), V1 video, 8 gallery images
   with captions; Additional info: start date (December 5, 2026), New, install link, testing instructions, App ID,
   technology explanation, category **Apps for Software Teams**, why this category, bonus **Best app with Atlassian
   MCP**, Forge experience, AI tools. **Yours** (on Additional info): submitter type, country, Canada province
   ("N/A"), organization ("N/A" if none), the two survey ratings and the three eligibility checkboxes; then
   **Save & continue** and the final **Submit**. Optional: your "Created by" contribution on the project page
   (text in DEVPOST.md). Claude never presses Submit.

9. ~~Pre-submit check~~ **Done (17 Dec, before your fields):** preview renders with the V1 embed, 8 gallery images
   and the story's install button; install link, repo, JUDGES.md, website and V1 all return 200; the stored install
   link matches `video/raw/install-link.txt` (1460 characters). After you press Submit, Claude puts the Devpost URL
   in README ("coming soon" today).

## Your decisions

- **Developer name.** Done (15 Dec): the account's public name is **Vivek Ramakrishna**; the install page shows
  "By Vivek Ramakrishna (Independent developer)" (checked 17 Dec). The rendered videos keep the demo name.
- **Eligibility** (Q-8): age of majority, eligible residence, no Atlassian/Devpost employment conflict, and Emend is
  substantially different from your other entries (Plainsight: Business Teams, hidden-text safety; Emend: Software
  Teams, reviewed edits).
- **Marketplace** (decided 17 Dec): the Devpost bonus stays **Best app with Atlassian MCP** only. **After** the Devpost
  submission, list Emend on the Marketplace as a free, Confluence-only app under a **second app ID** (the judges'
  install link must keep working). Steps: `~/Work/code/codegeist/MARKETPLACE-PLAYBOOK.md`; worked examples in
  Plainsight and Loose Ends (`docs/submission/MARKETPLACE.md`). Don't put the listing into Devpost's bonus field.

## Earlier items (done or superseded)

- [x] npm and Atlassian network access, `forge login`, Forge CLI 16, `app.rovo` in the manifest.
- [x] Test site `one-atlas-xqoh`, space SAT, development install and consent, second (view-only) user for LT-07.
- [x] Name chosen (Emend), category and bonus chosen, secrets and private-notes audit (REDLINE*.md never tracked).
- [ ] S2 interleaved edit by a second editor at the same moment: still not tested live; DEVPOST lists it under "What's next".
