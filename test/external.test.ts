// The example Claude Code hook in external/ must stay valid: it parses, matches only page writes, and emits a deny.
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const settings = JSON.parse(readFileSync('external/claude-code/settings.example.json', 'utf8')) as {
  hooks: { PreToolUse: { matcher: string; hooks: { type: string; command: string }[] }[] };
};
const [entry] = settings.hooks.PreToolUse;

describe('external Claude Code hook', () => {
  it('blocks direct page writes on the Atlassian MCP server and nothing else', () => {
    const m = new RegExp(entry!.matcher);
    expect(m.test('mcp__atlassian__updateConfluencePage')).toBe(true);
    for (const allowed of ['mcp__atlassian__getConfluencePage', 'mcp__atlassian__search', 'mcp__emend__suggest-page-edit', 'mcp__atlassian__updateConfluencePageX']) {
      expect(m.test(allowed), allowed).toBe(false);
    }
  });

  it('emits a PreToolUse deny that points at Emend', () => {
    const out = JSON.parse(execSync(entry!.hooks[0]!.command, { encoding: 'utf8' })) as {
      hookSpecificOutput: { hookEventName: string; permissionDecision: string; permissionDecisionReason: string };
    };
    expect(out.hookSpecificOutput).toMatchObject({ hookEventName: 'PreToolUse', permissionDecision: 'deny' });
    expect(out.hookSpecificOutput.permissionDecisionReason).toContain('suggest-page-edit');
  });

  it('the PR command never offers a write tool', () => {
    const cmd = readFileSync('external/claude-code/commands/emend-docs-from-pr.md', 'utf8');
    const tools = /^allowed-tools: (.*)$/m.exec(cmd)![1]!;
    expect(tools).not.toMatch(/updateConfluence|createConfluence|accept|apply|reject/i);
    expect(tools).toContain('mcp__emend__suggest-page-edit');
  });
});
