# V1 · Emend submission video (target 4:30, limit under 5:00)

Audience: Codegeist judges. Job: the problem, how things break today, Emend, how it's built, proof, how to try it.
`rec:<scene>` = screen recording on the demo site (needs the app installed; see PROJECT_STATUS). `card:` and
`diagram:` are Remotion graphics. Show only what VERIFY-LOG or BENCHMARK backs.

| id | narration | screen | caption | zoom | sec |
|---|---|---|---|---|---|
| v1-01 | This is the refund policy page. It says fourteen days. The real policy is thirty. | rec:demo-page (scroll to "refund window is 14 days") | — | phrase | 6 |
| v1-02 | Someone notices. What can they do in Confluence today? | card:statement | — | — | 4 |
| v1-03 | Leave a comment, and hope the owner retypes the change. Confluence Cloud has no suggesting mode. The request for one is still open. | rec:native-comment | CONFCLOUD-82676 · open | comment | 9 |
| v1-04 | Or edit the page themselves, if they can. Then no one reviews it. | card:statement | — | — | 5 |
| v1-05 | Now add AI agents. Rovo, Claude Code and others can change pages as the person who asked. "Update the runbook from this PR" either lands with no review, or stays a chat message nobody applies. | card:list | Agents edit as the user | — | 12 |
| v1-06 | Atlassian is adding suggested-edit tools for agents too. The need is real. What's missing is one reviewed queue, for people and any agent, where you see exactly what will be written. | card:source | Atlassian MCP changelog, Oct 2026 | — | 11 |
| v1-07 | And copying a change by hand breaks in quiet ways. The same phrase appears three times. Which one? | rec:demo-page (three highlights of the phrase) | 3 copies of the same phrase | phrases | 7 |
| v1-08 | A colleague edited that sentence an hour ago. Your suggestion is now about text that's gone. | card:statement | — | — | 6 |
| v1-09 | This is Emend. Select the text, and choose Suggest edit. | rec:composer-open | Selection menu → Suggest edit | menu | 5 |
| v1-10 | Pick which copy you mean, by its neighbouring text. Enter the new wording, a reason, and a link to the ticket. | rec:composer-fill | Which copy · reason · evidence | form | 9 |
| v1-11 | It's saved and highlighted. The page itself hasn't changed. | rec:composer-saved | Page version unchanged | highlight | 5 |
| v1-12 | Editors see a count in the page byline. The queue shows every suggestion, who made it, why, the evidence, and a live verdict. | rec:queue | Emend · 5 | queue | 9 |
| v1-13 | Agents use the same queue. This one came from an agent, with a pull request as evidence. Its name is declared by the agent. The person who asked is verified. | rec:queue-agent-card | via agent (declared by agent) | card | 10 |
| v1-14 | Preview shows the whole paragraph, before and after. | rec:preview | Before → after | diff | 5 |
| v1-15 | Apply writes exactly that change, as a new page version, by the editor. The highlight thread gets a reply, so the author knows. | rec:apply-and-reload | New version by the reviewer | history | 10 |
| v1-16 | Now the other suggestion for that same sentence. The text it wanted to change is gone, so it's a Conflict. Emend won't write it. | rec:queue-conflict | Conflict · nothing written | lozenge | 9 |
| v1-17 | Text inside a code block? Refused, with the reason. Emend refuses rather than guesses. | rec:composer-code-refusal | Not supported: code block | message | 7 |
| v1-18 | Under the hood: one Forge app, all inside Atlassian, no AI model. A pure TypeScript engine plans the smallest edit and proves nothing else on the page changed. | diagram:engine | Invariant I-1 | — | 11 |
| v1-19 | Apply needs a single-use preview token, re-reads the page, and writes once. Agents have no tool to apply, and a test fails the build if they could reach the writer. | diagram:boundary | Agents propose · people apply | — | 11 |
| v1-20 | On a frozen holdout of one hundred synthetic pages: zero incorrect edits, zero missed refusals. Live on Confluence, a double click wrote one version, and a view-only user couldn't apply. | card:scoreboard | BENCHMARK · VERIFY-LOG V-014, V-015 | — | 12 |
| v1-21 | Judges: open Emend's settings page. Try Emend in three minutes creates a demo page and walks you through it. | rec:settings-guide | Settings → Emend | guide | 8 |
| v1-22 | Then Run live check proves the rules on your own site, and cleans up after itself. | rec:live-check | N of N checks passed | result | 7 |
| v1-23 | Limits. Emend guards edits made through Emend, not direct edits. Edits stay within one paragraph or cell. | card:list | Known limits | — | 8 |
| v1-24 | Emend. Suggest it, preview it, apply exactly. | card:end | — | — | 5 |

Recording list for this video: demo-page, comment-today, composer-open, composer-fill, composer-saved, queue,
queue-agent-card, preview, apply-and-reload, queue-conflict, composer-code-refusal, settings-guide, live-check.
