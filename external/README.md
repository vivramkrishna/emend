# Emend for coding agents (Claude Code and other MCP clients)

Emend's four tools are exposed through the Atlassian MCP server (`rovo:mcp`). None of them can accept, reject or apply a suggestion: an agent can only propose, and a page editor decides in Confluence.

| File | What it is |
|---|---|
| [`../skills/emend/SKILL.md`](../skills/emend/SKILL.md) | The skill for any agent: tools, inputs, how to propose safely. |
| [`claude-code/commands/emend-docs-from-pr.md`](claude-code/commands/emend-docs-from-pr.md) | `/emend-docs-from-pr <PR> <page URL>`: reads a pull request, finds the sentences it made wrong on the page, and proposes fixes with the PR as evidence. |
| [`claude-code/settings.example.json`](claude-code/settings.example.json) | Example hook: blocks direct page edits through Atlassian's own MCP tools and points Claude Code at Emend instead. |

## Set up (Claude Code)

1. A site admin enables Emend's tools for external clients: Atlassian Administration → Apps → Sites → your site → Connected apps → Emend → tools.
2. Add the server and sign in:

   ```bash
   claude mcp add --transport http emend https://mcp.atlassian.com/forge/1f3d684d-4616-4adb-a9f4-2ef170ae1c52
   ```

   Then run `/mcp` and authorize. A development install names its tools with a `_development` suffix.
3. Copy `claude-code/commands/emend-docs-from-pr.md` into your repo's `.claude/commands/` (or `~/.claude/commands/`).
4. Optional: merge the `hooks` block of `claude-code/settings.example.json` into `.claude/settings.json`.

## Use

```
/emend-docs-from-pr 482 https://your-site.atlassian.net/wiki/spaces/PAY/pages/123/Payments+runbook
```

Claude Code reads the diff, reads the page, and proposes only the phrases the PR made wrong, each with the PR link as evidence. The page owner sees them as **Emend · N** in the page byline, previews the exact change, and applies or rejects it. If someone edited that sentence in the meantime, Emend refuses with **Conflict** instead of overwriting them.
