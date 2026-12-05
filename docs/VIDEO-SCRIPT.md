# Video script

Target: at most 2 minutes 50 seconds. Rule: **show only what passed live (see VERIFY-LOG)**. All live rows are currently pending. This is a recording plan, not evidence. Use the final public name before recording.

| Time | Show and say | Evidence gate |
|---|---|---|
| 0:00–0:20 | Show the policy page. “Page owners need to review wording changes from people and AI agents. Here they review each proposal with its reason and evidence.” | Use the tested demo page. Do not quote stale demand counts. |
| 0:20–0:55 | A teammate selects “refund window is 14 days”. Open Suggest edit. Pick occurrence 2 of 3. Enter the replacement, reason and Jira evidence link. Show the highlight. | S4, LT-01 and LT-02. |
| 0:55–1:30 | Optional agent scene: after a PR merge, Claude Code calls `suggest-page-edit` on a runbook with the PR as evidence. Show “via Claude Code (declared by agent) for Sam”. Say “Suggested; waiting for human review.” Show that page text is unchanged. | LT-21. Omit this scene if it has not passed. |
| 1:30–2:05 | Open the byline queue. Show the full paragraph before and after. The owner applies it. Show the new page version authored by that reviewer and the resolved highlight. | LT-01 and LT-08. |
| 2:05–2:30 | Show a suggestion whose target was edited by a colleague. Show Conflict and no write. Then show Ambiguous and refusal. | LT-03 and LT-04. Use only the concurrency claim supported by S2. |
| 2:30–2:50 | Show measured results with denominators. Label synthetic offline benchmark results separately from live results. Give live latency p50 with run count, site and date. End with the install link and JUDGES.md. | Recorded VERIFY-LOG results and a completed BENCHMARK report. Omit unavailable numbers. |

Never stage an agent auto-accept. Do not show Teamwork Graph or claim a Marketplace bonus. Do not turn a local or mocked test into live evidence. Keep the limitation visible: Redline only guards edits made through Redline.
