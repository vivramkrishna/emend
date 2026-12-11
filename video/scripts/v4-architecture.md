# V4 · Emend: how it's built (target 3:00)

Audience: judges scoring Technological Implementation, and developers. Built from the animated diagram (`diagram:<step>`),
real code at the current commit (`code:`) and real command output (`term:`). Nothing here needs the Confluence site.
Every number is from docs/BENCHMARK.md or `npm test`.

| id | narration | screen | caption | zoom | sec |
|---|---|---|---|---|---|
| v4-01 | Emend is suggested edits for Confluence. Here's how it's built. | card:title | — | — | 4 |
| v4-02 | It's one Forge app. Everything runs inside Atlassian. There are no outside servers, and no AI model. | diagram:frame | No permissions.external · no LLM module | — | 7 |
| v4-03 | A person selects text on a published page and chooses Suggest edit. They enter the new text, a reason, and an evidence link. | diagram:people | Selection menu → composer | — | 8 |
| v4-04 | Every suggestion goes through one create path. It's validated on the server, the page is read as the person asking, and the exact text is found, with forty characters of context on each side. | diagram:create | src/service/create.ts | — | 11 |
| v4-05 | Confluence adds an inline comment highlight. The page body doesn't change. Emend reads the page back to check the highlight landed on the copy the author chose. | diagram:highlight | Highlight only · page version unchanged | — | 10 |
| v4-06 | The suggestion is stored in Forge SQL. The quote, its context, the replacement, the reason and the evidence. Never the whole page. | diagram:store | Forge SQL · installation-scoped | — | 8 |
| v4-07 | A page editor opens the queue from the page byline. Each suggestion gets a live verdict. Ready, Conflict, Ambiguous, or Not supported. | diagram:queue | Verdicts are computed on every load | — | 9 |
| v4-08 | The verdicts come from the engine. It's pure TypeScript, with no Forge imports. It parses Confluence's storage format, finds the text, plans the smallest edit, and splices it back. | diagram:engine | src/engine · no I/O, tested on its own | — | 11 |
| v4-09 | Then it checks invariant I-1. Every byte outside the edit, and every tag, must be identical to the original. If not, nothing is written. | code | Invariant I-1 · checked before every write | — | 10 |
| v4-10 | Preview shows the paragraph before and after. It issues a single-use token, bound to the reviewer, the page, its version, and a hash of the planned body. | diagram:preview | Token: 5 minutes, used once | — | 10 |
| v4-11 | On Apply, Emend checks the reviewer can edit the page, reads it again, plans again, and requires the exact previewed result. It records the attempt, then writes once. | diagram:apply | Re-read · re-plan · same hash · write once | — | 11 |
| v4-12 | The write goes to Confluence as the reviewer, as a new page version. Only one module can write a page body, and it needs a capability that only the review path can create. | diagram:writer | src/confluence/write.ts · the only writer | — | 11 |
| v4-13 | Agents use the same create path. Rovo and MCP clients get four tools: read the page, suggest, list, and check status. | diagram:agents | rovo:agent · rovo:mcp | — | 8 |
| v4-14 | There's no tool to accept or apply. And there's no code path either. This test fails the build if any agent file can reach the writer, even indirectly. | code | test/boundary/imports.test.ts | — | 10 |
| v4-15 | So the line from agents to the writer doesn't exist. Agents propose. People apply. | diagram:boundary | Agents propose · people apply | — | 6 |
| v4-16 | If a write response is lost, an hourly job checks the page by hash. It never writes a second time. The same job clears old data. | diagram:maintenance | Reconcile by hash · 180 / 365-day retention | — | 9 |
| v4-17 | We measured the engine on a frozen holdout of one hundred synthetic pages. Zero incorrect edits, and zero missed refusals. The pages are our own, so it's a test result, not a guarantee. | card:scoreboard | Synthetic, self-authored · docs/BENCHMARK.md | — | 12 |
| v4-18 | Two hundred and thirty-five tests run on every push, along with the holdout gate. | term | npm test · 11 Dec 2026 | — | 6 |
| v4-19 | That's Emend. People and agents propose. The engine checks. Only a person applies. All inside Atlassian. | diagram:full | — | — | 8 |
| v4-20 | | card:end | — | — | 5 |
