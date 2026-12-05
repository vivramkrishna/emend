# Human TODO

Sources: plan §K.3, §M.1 and §N.2; REDLINE.md updates. Account and live-environment actions below remain human-owned.

## Before any live test

- [ ] Provide npm registry access for dependencies and the Forge CLI.
- [ ] Provide Atlassian network access. Complete `forge login` with the developer account. Keep tokens out of documentation and evidence.
- [x] Approve and run `forge register`. _2026-12-04: done by the human in the terminal. App `1f3d684d-4616-4adb-a9f4-2ef170ae1c52`, name `redline` (private working name), new Developer Space "anything" (not "Vivek", which Plainsight uses). Usage and billing for this app go to that space._
- [ ] Provide a Confluence test site and a separate test space. Add Rovo for agent tests. Approve the development install and its scopes. Complete each user's one-time access consent.
- [ ] Provide a second real test user for S2 and S3. That user must be able to sign in, publish an interleaved edit and leave an unpublished draft.
- [x] Enable external MCP before S5 or LT-21: Atlassian Administration → Apps → Sites → site → Connected apps → app → tools. This is an explicit admin action. Done 4 Dec on one-atlas-xqoh, with the human's approval; disabled again after LT-21 passed (re-enable before an MCP demo).
- [x] OAuth sign-in for the Claude Code `redline` MCP server: run `claude` in this folder, then `/mcp` → redline → Authenticate (human only). Done 4 Dec; status Connected. The human removed the server after LT-21 passed; re-add it to rerun.
- [ ] Coordinate S0–S7 on the test site. Create S1 fixtures in the editor. Record actual results in VERIFY-LOG. Hold G1 using S1, S2 and S4 evidence; the old calendar is no longer current.

- [ ] Upgrade the Forge CLI to 16.x (`npm install -g @forge/cli@latest`; 14.2 is installed). Then uncomment `app.rovo` in `manifest.yml` (required for `rovo:mcp` from 5 Jan 2027) and run `forge lint` (DECISIONS D-23).
- [x] After `forge register`, `forge lint` can run fully. _2026-12-04: "No issues found" after fixing the byline `viewportSize`._
- [ ] Approve the development deploy (`npm run deploy:dev`) and install on `one-atlas-xqoh.atlassian.net` (Confluence, development environment).

## Before submission

- [ ] Pick and check a new name before any video, public repository or public release. Check the Codegeist field, Marketplace and trademarks. Update the display-name constant and public copy through the implementation owner.
- [ ] Approve the first production deploy.
- [ ] Enable Sharing in the developer console. Create the install link and replace `<INSTALL_LINK>` in JUDGES.md. Generating a new link disables the old one; approve regeneration separately.
- [ ] Provide a fresh site for LT-30. Follow JUDGES.md exactly and document any extra steps.
- [ ] Confirm release checks in plan §M.5, including demo removal, scope review and limitations. Resolve failed tests or record real blockers.
- [ ] Audit secrets and private research notes before approving creation of a public GitHub repository. Default license: MIT.
- [ ] Record and host the demo video using VIDEO-SCRIPT.md. Show only live-passed behavior and measured results. Review the final name, links and captions.
- [ ] Confirm eligibility and substantial difference from the other entries before submitting.
- [ ] Approve and complete Devpost submission with the category, selected bonus, video, install link and repository link. The plan's deadline is 22 December 2026, 12:00 PT (23 December, 01:30 IST).
- [ ] If Marketplace submission is later chosen, approve it explicitly. It is cut from MVP. Use a separate app registration and licensed copy; never license the install-link app.

## Open decisions

- [ ] Q-2 — Business Teams or Software Teams? Default: **Business Teams**.
- [ ] Q-3 — Page editors or owner-only review? Default: **page editors**.
- [ ] Q-4 — Use public Apache Confluence pages for benchmarking? Default: **no; synthetic fixtures only**. Public text needs a license check before reuse.
- [ ] Q-5 — Reuse `one-atlas-xqoh` in a separate space? Default: **yes, space `REDLINE`**. Leave other apps and their data untouched.
- [ ] Q-6 — Publish a public GitHub repository under MIT? Default: **yes, after a secrets and notes audit**. Exclude private research notes. This default does not perform the public account action.
- [ ] Q-7 — Choose the public name. The original plan default was **keep Redline as a working name and check Marketplace and trademarks before the video**. REDLINE.md supersedes that: **rename before any public release or video**.
- [ ] Q-8 — Confirm age of majority, eligible residence, no Atlassian/Devpost employment conflict and a substantially different entry. Default: **human confirmation is required before submission**.
- [ ] D-16 — Reconfirm the bonus at G2, before M4. Working default: **MCP**.

Q-1 is already answered by the agreed project order. It does not need another decision here.

## Added 4 Dec (evening)

- [ ] **Forge CLI 16 login** (D-37): run `npm i -g @forge/cli@16`, then `forge login` (enter your own API token; never paste it in chat). Then uncomment `app.rovo` in `manifest.yml`, run `forge lint` and `npm run deploy:dev`. Required for `rovo:mcp` apps from 5 Jan 2027.
- [ ] Choose the product name (D-18) before the video and any public repo. _2026-12-05: Codex's top 3 are Amendlet, LineAssent and PassagePatch (see PROJECT_STATUS)._
- [ ] Accept the Confluence invite sent to `<viewer Gmail alias of the site owner>` and finish sign-up (password and email code are yours), so the viewer-only test LT-07 can run.
- [ ] Decide on the public repo, licence and Devpost submission (not done on your behalf: they are public and hard to undo).
