// T-M2.9 / T-M4.5: manifest audit. Agents can only propose; no egress; no model; scopes match the plan.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parse } from 'yaml';

interface Manifest {
  app: Record<string, unknown>;
  modules: Record<string, { key: string; function?: string; handler?: string; tools?: string[]; actions?: string[]; resolver?: { function: string } }[]>;
  permissions: { scopes: string[]; external?: unknown };
}

const m = parse(readFileSync(resolve(__dirname, '../manifest.yml'), 'utf8')) as Manifest;
const functions = new Map(m.modules.function!.map((f) => [f.key, f.handler!]));
const actions = m.modules.action ?? [];

describe('manifest', () => {
  it('has no egress, no llm module, no web trigger', () => {
    expect(m.permissions.external).toBeUndefined();
    expect(m.modules.llm).toBeUndefined();
    expect(m.modules.webtrigger).toBeUndefined();
  });

  it('every action maps to an agent-* function whose handler lives in src/agent', () => {
    expect(actions.map((a) => a.key).sort()).toEqual(['get-page-text', 'get-suggestion-status', 'list-page-suggestions', 'suggest-page-edit']);
    for (const a of actions) {
      expect(a.function).toMatch(/^agent-/);
      expect(functions.get(a.function!)).toMatch(/^agent\//);
    }
  });

  it('no agent tool can accept, reject, apply, approve, update or delete', () => {
    for (const a of actions) expect(a.key).not.toMatch(/accept|reject|apply|approve|update|delete|withdraw/);
    const verbs = (actions as unknown as { actionVerb: string }[]).map((a) => a.actionVerb);
    expect(verbs.every((v) => v === 'GET' || v === 'CREATE')).toBe(true);
  });

  it('MCP and the Rovo agent expose exactly the four proposal tools', () => {
    const keys = actions.map((a) => a.key).sort();
    expect([...(m.modules['rovo:mcp']![0]!.tools ?? [])].sort()).toEqual(keys);
    expect([...(m.modules['rovo:agent']![0]!.actions ?? [])].sort()).toEqual(keys);
  });

  it('UI modules use resolver functions that no action uses', () => {
    const actionFns = new Set(actions.map((a) => a.function));
    for (const mod of ['confluence:contextMenu', 'confluence:contentBylineItem', 'confluence:globalSettings']) {
      for (const entry of m.modules[mod]!) expect(actionFns.has(entry.resolver!.function)).toBe(false);
    }
    // Settings have their own entry point (D-17).
    expect(m.modules['confluence:globalSettings']![0]!.resolver!.function).toBe('settings-resolver');
  });

  it('the only scheduled trigger is hourly maintenance (repair + retention), outside src/agent', () => {
    const triggers = m.modules.scheduledTrigger ?? [];
    expect(triggers.map((t) => t.function)).toEqual(['maintenance']);
    expect(functions.get('maintenance')).toBe('index.maintenanceTrigger');
  });

  it('scopes are exactly the justified set', () => {
    expect([...m.permissions.scopes].sort()).toEqual(
      [
        'delete:page:confluence',
        'read:comment:confluence',
        'read:confluence-content.permission',
        'read:page:confluence',
        'read:space:confluence',
        'write:comment:confluence',
        'write:page:confluence',
      ].sort(),
    );
  });
});
