// V4's architecture diagram for Emend. It grows one step per scene: earlier steps stay, the current step glows.
// Labels come from docs/ARCHITECTURE.md (the draw.io diagram in docs/architecture.drawio.svg is the source of truth).
import React from 'react';
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { C, fontFamily } from './theme';

export const STEPS = ['frame', 'people', 'create', 'highlight', 'store', 'queue', 'engine', 'preview', 'apply', 'writer', 'agents', 'boundary', 'maintenance', 'full'] as const;

type N = { id: string; step: string; hot?: string[]; x: number; y: number; w: number; h: number; title: string; sub?: string; chips?: string[]; outside?: boolean };
const NODES: N[] = [
  { id: 'person', step: 'people', x: 90, y: 150, w: 300, h: 130, title: 'Person', sub: 'can view the page', outside: true },
  { id: 'composer', step: 'people', x: 470, y: 150, w: 330, h: 130, title: 'Suggest edit', sub: 'selection menu · composer' },
  { id: 'create', step: 'create', x: 880, y: 150, w: 400, h: 130, title: 'Create + anchor', sub: 'validate · read as caller · locate · 40 chars context' },
  { id: 'page', step: 'highlight', hot: ['writer'], x: 1400, y: 150, w: 430, h: 130, title: 'Confluence page', sub: 'inline-comment highlight · new version' },
  { id: 'agent', step: 'agents', x: 90, y: 330, w: 300, h: 130, title: 'AI agent', sub: 'Rovo · Claude Code · Cursor', outside: true },
  { id: 'tools', step: 'agents', hot: ['boundary'], x: 470, y: 330, w: 330, h: 130, title: 'Agent tools', sub: 'read · suggest · list · status' },
  { id: 'store', step: 'store', x: 880, y: 330, w: 400, h: 130, title: 'Forge SQL', sub: 'quote · context · reason · evidence · audit' },
  { id: 'writer', step: 'writer', hot: ['boundary'], x: 1400, y: 330, w: 430, h: 130, title: 'Single page writer', sub: 'needs a capability only review can mint' },
  { id: 'editor', step: 'queue', x: 90, y: 550, w: 300, h: 130, title: 'Page editor', sub: 'can edit the page', outside: true },
  { id: 'queue', step: 'queue', x: 470, y: 550, w: 330, h: 130, title: 'Review queue', sub: 'page byline · live verdicts' },
  { id: 'engine', step: 'engine', x: 880, y: 525, w: 400, h: 190, title: 'Engine', sub: 'pure TypeScript · no I/O', chips: ['parse', 'locate', 'plan', 'splice', 'I-1 check'] },
  { id: 'apply', step: 'preview', hot: ['apply'], x: 1400, y: 550, w: 430, h: 130, title: 'Preview → Apply', sub: 'single-use token · re-read · re-plan · write once' },
  { id: 'maint', step: 'maintenance', x: 1400, y: 750, w: 430, h: 100, title: 'Hourly maintenance', sub: 'reconcile by hash · retention' },
];
// [from, to, step, label]
const EDGES: [string, string, string, string?][] = [
  ['person', 'composer', 'people'], ['composer', 'create', 'create'], ['create', 'page', 'highlight', 'highlight'], ['create', 'store', 'store'],
  ['editor', 'queue', 'queue'], ['queue', 'engine', 'engine'], ['engine', 'apply', 'preview'], ['apply', 'writer', 'writer'],
  ['writer', 'page', 'writer', 'as the reviewer'], ['agent', 'tools', 'agents'], ['tools', 'create', 'agents'], ['maint', 'apply', 'maintenance', 'reconcile'],
];

const idx = (s: string) => STEPS.indexOf(s as (typeof STEPS)[number]);

/** Where an edge leaves `a` and enters `b`: facing sides of the two boxes. */
function ends(a: N, b: N) {
  const acx = a.x + a.w / 2, acy = a.y + a.h / 2, bcx = b.x + b.w / 2, bcy = b.y + b.h / 2;
  if (b.x >= a.x + a.w - 1) return { x1: a.x + a.w, y1: Math.min(acy, a.y + a.h - 20), x2: b.x, y2: Math.max(b.y + 20, Math.min(acy, b.y + b.h - 20)) };
  if (b.y + b.h <= a.y) return { x1: acx, y1: a.y, x2: acx, y2: b.y + b.h };
  return { x1: acx, y1: a.y + a.h, x2: bcx, y2: b.y };
}

export const Diagram: React.FC<{ step: string }> = ({ step }) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const cur = idx(step);
  const full = step === 'full';
  const appear = spring({ frame, fps, config: { damping: 200 }, durationInFrames: 20 });
  const zoomOut = full ? interpolate(frame, [0, durationInFrames], [1.05, 0.98]) : 1;
  const vis = (s: string) => full || idx(s) <= cur;
  const isNew = (s: string) => !full && s === step;
  const byId = Object.fromEntries(NODES.map((n) => [n.id, n]));
  const pulse = 0.55 + 0.45 * Math.sin(frame / 6);
  return (
    <AbsoluteFill style={{ background: `radial-gradient(1400px 800px at 50% 30%, #121B2E 0%, ${C.bg} 70%)`, fontFamily }}>
      <svg width={1920} height={1080} style={{ transform: `scale(${zoomOut})`, transformOrigin: '50% 50%' }}>
        <defs>
          <marker id="arr" markerUnits="userSpaceOnUse" markerWidth="16" markerHeight="16" refX="14" refY="8" orient="auto"><path d="M0,0 L16,8 L0,16 z" fill={C.sub} /></marker>
          <marker id="arrHot" markerUnits="userSpaceOnUse" markerWidth="16" markerHeight="16" refX="14" refY="8" orient="auto"><path d="M0,0 L16,8 L0,16 z" fill={C.accent} /></marker>
          <filter id="glow"><feGaussianBlur stdDeviation="8" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
        </defs>
        <rect x={440} y={110} width={1430} height={770} rx={28} fill="none" stroke={C.accent} strokeOpacity={0.5} strokeWidth={3} strokeDasharray="14 10" />
        <text x={1850} y={92} fill={C.accent} fontSize={28} fontWeight={700} textAnchor="end">Atlassian cloud · Forge · no outside hosts · no AI model</text>
        {EDGES.filter(([, , s]) => vis(s)).map(([a, b, s, label]) => {
          const e = ends(byId[a]!, byId[b]!);
          const hot = isNew(s) || (s === 'writer' && step === 'apply');
          const k = isNew(s) ? appear : 1;
          return (
            <g key={a + b}>
              <line x1={e.x1} y1={e.y1} x2={e.x1 + (e.x2 - e.x1) * k} y2={e.y1 + (e.y2 - e.y1) * k} stroke={hot ? C.accent : C.sub} strokeOpacity={0.85} strokeWidth={hot ? 4 : 3} markerEnd={k > 0.95 ? (hot ? 'url(#arrHot)' : 'url(#arr)') : undefined} />
              {label && k > 0.9 ? (
                <text x={(e.x1 + e.x2) / 2 + (e.x1 === e.x2 ? 16 : 0)} y={(e.y1 + e.y2) / 2 + (e.x1 === e.x2 ? 6 : -12)} fill={hot ? C.accent : C.sub} fontSize={18} fontWeight={600} textAnchor={e.x1 === e.x2 ? 'start' : 'middle'}>{label}</text>
              ) : null}
            </g>
          );
        })}
        {vis('boundary') ? (
          <g opacity={isNew('boundary') ? appear : 1}>
            <path d="M 800 440 C 860 510, 1340 510, 1400 445" fill="none" stroke={C.bad} strokeWidth={4} strokeDasharray="12 9" opacity={isNew('boundary') ? pulse : 0.9} />
            <rect x={980} y={477} width={200} height={30} rx={8} fill={C.bg} />
            <text x={1080} y={499} fill={C.bad} fontSize={20} fontWeight={700} textAnchor="middle">✕ no code path (tested)</text>
          </g>
        ) : null}
        {NODES.filter((n) => vis(n.step)).map((n) => {
          const hot = isNew(n.step) || (!full && (n.hot ?? []).includes(step));
          const o = isNew(n.step) ? appear : 1;
          return (
            <g key={n.id} opacity={o} transform={`translate(0 ${isNew(n.step) ? (1 - appear) * 16 : 0})`}>
              <rect x={n.x} y={n.y} width={n.w} height={n.h} rx={16} fill={hot ? '#17284A' : n.outside ? '#121827' : C.panel} stroke={hot ? (n.id === 'writer' && step === 'boundary' ? C.bad : C.accent) : C.line} strokeWidth={hot ? 4 : 2} strokeDasharray={n.outside && !hot ? '8 6' : undefined} filter={hot ? 'url(#glow)' : undefined} />
              <text x={n.x + 22} y={n.y + 44} fill={C.text} fontSize={30} fontWeight={700}>{n.title}</text>
              {n.sub ? <Wrapped x={n.x + 22} y={n.y + 80} w={n.w - 44} text={n.sub} /> : null}
              {n.chips ? n.chips.map((c, i) => {
                const lit = hot ? interpolate(frame, [10 + i * 10, 16 + i * 10], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }) : 1;
                const last = i === n.chips!.length - 1;
                return (
                  <g key={c} opacity={0.4 + 0.6 * lit}>
                    <rect x={n.x + 22 + i * 73} y={n.y + 124} width={last ? 82 : 66} height={44} rx={8} fill={lit > 0.5 && hot ? (last ? C.good : C.accent) : '#22304A'} />
                    <text x={n.x + 22 + i * 73 + (last ? 41 : 33)} y={n.y + 152} fill={lit > 0.5 && hot && last ? '#0B0F17' : C.text} fontSize={16} fontWeight={700} textAnchor="middle">{c}</text>
                  </g>
                );
              }) : null}
            </g>
          );
        })}
      </svg>
    </AbsoluteFill>
  );
};

const Wrapped: React.FC<{ x: number; y: number; w: number; text: string }> = ({ x, y, w, text }) => {
  const perLine = Math.floor(w / 11.5);
  const lines: string[] = [];
  let cur = '';
  for (const wd of text.split(' ')) {
    if ((cur + ' ' + wd).trim().length > perLine) { lines.push(cur.trim()); cur = wd; } else cur += ' ' + wd;
  }
  if (cur.trim()) lines.push(cur.trim());
  return <>{lines.map((l, i) => <text key={i} x={x} y={y + i * 28} fill={C.sub} fontSize={22}>{l}</text>)}</>;
};
