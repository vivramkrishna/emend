// T-M2.9 / I-6: no import path from agent code to the page-write path; the engine stays pure.
import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

const ROOT = resolve(__dirname, '../..');
const SRC = join(ROOT, 'src');

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(f) ? [p] : [];
  });
}

function imports(file: string): string[] {
  const src = readFileSync(file, 'utf8');
  const out: string[] = [];
  const re = /(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)|require\(\s*['"]([^'"]+)['"]\s*\)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src)) !== null) out.push((m[1] ?? m[2] ?? m[3])!);
  return out;
}

function resolveLocal(from: string, spec: string): string | null {
  if (!spec.startsWith('.')) return null;
  const base = resolve(dirname(from), spec);
  for (const c of [base, `${base}.ts`, `${base}.tsx`, join(base, 'index.ts')]) if (existsSync(c) && statSync(c).isFile()) return c;
  return null;
}

function reachable(entry: string[]): Set<string> {
  const seen = new Set<string>();
  const stack = [...entry];
  while (stack.length) {
    const f = stack.pop()!;
    if (seen.has(f)) continue;
    seen.add(f);
    for (const spec of imports(f)) {
      const r = resolveLocal(f, spec);
      if (r) stack.push(r);
    }
  }
  return seen;
}

const FORBIDDEN_FOR_AGENTS = ['confluence/write.ts', 'service/review.ts', 'service/capability.ts', 'service/decide.ts', 'resolvers/handlers.ts'];

describe('import boundaries', () => {
  it('agent code cannot reach the page-write path (transitively)', () => {
    const agentFiles = files(join(SRC, 'agent'));
    expect(agentFiles.length).toBeGreaterThan(0);
    const reached = [...reachable(agentFiles)].map((f) => relative(SRC, f));
    for (const bad of FORBIDDEN_FOR_AGENTS) expect(reached, `agent reaches ${bad}`).not.toContain(bad);
  });

  it('only the accept flow imports the page writer', () => {
    const importers = files(SRC).filter((f) => imports(f).some((s) => resolveLocal(f, s)?.endsWith(join('confluence', 'write.ts'))));
    expect(importers.map((f) => relative(SRC, f))).toEqual(['service/review.ts']);
  });

  it('the engine never imports Forge or I/O', () => {
    for (const f of files(join(SRC, 'engine'))) {
      for (const spec of imports(f)) {
        expect(spec, relative(ROOT, f)).not.toMatch(/^@forge\//);
        expect(spec, relative(ROOT, f)).not.toMatch(/^node:(fs|net|http|https|child_process)/);
      }
    }
  });

  it('nothing in src uses an LLM or external fetch', () => {
    for (const f of files(SRC)) {
      const src = readFileSync(f, 'utf8');
      expect(src, relative(ROOT, f)).not.toMatch(/@forge\/llm|from ['"]node-fetch['"]|\bfetch\(/);
    }
  });
});
