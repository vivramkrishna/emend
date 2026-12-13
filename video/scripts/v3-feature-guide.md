# V3 · Every feature (target 7:00)

For admins and judges who want the whole product. Chapters become YouTube chapters (edit/build.ts writes v3-chapters.txt).

## Chapter 1 · Suggesting

| id | narration | screen | caption | zoom | sec |
|---|---|---|---|---|---|
| v3-01 | Emend adds suggested edits to Confluence. This guide shows every feature. | card:title | — | — | 5 |
| v3-02 | Select text on a published page. Suggest edit is in the selection menu, under the three dots. | rec:composer-open | Selection menu | menu | 7 |
| v3-03 | When the text repeats, each copy is labelled by the text before it. Pick one. | rec:composer-fill | Which copy | radio | 7 |
| v3-04 | Enter the new text, a reason, and an optional evidence link. Only http and https links are accepted. | rec:composer-validation | Evidence link check | field | 8 |
| v3-05 | Saved, and highlighted. If Confluence can't highlight it, near a link or macro, it's still saved, marked Not highlighted. | rec:composer-saved | Saved · highlighted | highlight | 9 |

## Chapter 2 · Reviewing

| id | narration | screen | caption | zoom | sec |
|---|---|---|---|---|---|
| v3-06 | The byline shows how many suggestions are waiting. | rec:demo-page | Emend · 5 | byline | 4 |
| v3-07 | Each card shows the change word by word, the author or agent, the reason, the evidence and a verdict. | rec:queue | Pending | card | 8 |
| v3-08 | Select all ready, and preview several at once. They're applied together, as one page version. | rec:batch-preview | Several in one version | diff | 8 |
| v3-09 | Apply, and reload. The page history shows a new version by you. | rec:apply-and-reload | New version | history | 7 |
| v3-10 | Reject with an optional note. The note is posted on the highlight thread, and the thread is resolved. | rec:reject-note | Reject · note | thread | 8 |
| v3-11 | Recent shows what was decided, by whom, and in which version. | rec:recent | Recent | list | 6 |

## Chapter 3 · When Emend says no

| id | narration | screen | caption | zoom | sec |
|---|---|---|---|---|---|
| v3-12 | Conflict: the text changed after it was suggested. You see the original and what's there now. | rec:queue-conflict | Conflict | card | 8 |
| v3-13 | Ambiguous: the text now appears in more than one place. Choose the place again, and it's re-anchored. | card:list (live: V-028) | Choose the place | — | 8 |
| v3-14 | Not supported: macros, code blocks, mentions, and text across a link edge. | rec:composer-code-refusal | Not supported | message | 6 |
| v3-15 | If the page changes between preview and apply, Emend asks you to preview again. Nothing is written. | rec:stale-preview | Preview again | banner | 8 |
| v3-16 | Several that can't apply any more? Reject all, with one note. | rec:queue-conflict | Reject all | banner | 6 |

## Chapter 4 · Fixing and undoing

| id | narration | screen | caption | zoom | sec |
|---|---|---|---|---|---|
| v3-17 | There's no silent undo. Suggest a revert proposes the reverse change, for review like any other. | rec:revert | Suggest a revert | card | 8 |
| v3-18 | If someone resolves a highlight by hand, the queue flags it. Show highlight again puts it back. | card:list (live: V-043) | Show highlight again | — | 8 |
| v3-19 | Authors can withdraw their own suggestions. | rec:withdraw | Withdraw | card | 4 |

## Chapter 5 · Agents

| id | narration | screen | caption | zoom | sec |
|---|---|---|---|---|---|
| v3-20 | In Rovo, Emend Copy Editor reads the page and proposes fixes, with reasons. | rec:rovo | Emend Copy Editor | chat | 7 |
| v3-21 | Claude Code and other MCP clients get the same four tools, once an admin enables them. | term (command, not a recording) | rovo:mcp | — | 7 |
| v3-22 | Agent suggestions land in the same queue, labelled with the agent and the person who asked. No agent can apply. | rec:queue-agent-card | via agent for person | card | 8 |

## Chapter 6 · Admin

| id | narration | screen | caption | zoom | sec |
|---|---|---|---|---|---|
| v3-23 | Settings has the three-minute guide, and the live check. | rec:settings-guide | Settings → Emend | guide | 5 |
| v3-24 | Choose who can apply: anyone who can edit the page, or only its owner. | rec:guide-complete | Reviewer policy | select | 6 |
| v3-25 | See which pages have suggestions waiting, and the totals across the site. | rec:guide-complete | Across this site | table | 6 |
| v3-26 | That's every feature. Suggest it, preview it, apply exactly. | card:end | — | — | 5 |
