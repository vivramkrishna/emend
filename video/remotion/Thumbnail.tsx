// YouTube / README thumbnail: typographic, no generated image. A struck-through phrase and its replacement.
import React from 'react';
import { AbsoluteFill } from 'remotion';
import { EmendMark } from './Cards';
import { C, fontFamily } from './theme';

/** Optional text for the V2–V5 thumbnails; with no props this is V1's thumbnail. */
export type ThumbProps = { tag?: string; line1?: string; line2?: string; sub?: string };

export const Thumbnail: React.FC<ThumbProps> = ({ tag, line1, line2, sub }) => (
  <AbsoluteFill style={{ fontFamily, color: C.text, background: `radial-gradient(1400px 900px at 75% 40%, #1A2A4D 0%, ${C.bg} 65%)` }}>
    <div style={{ position: 'absolute', left: 120, top: 150, width: 1000 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 22, fontSize: 40, fontWeight: 700, color: C.accent, letterSpacing: 1 }}>
        <EmendMark size={54} />
        {tag ? `EMEND · ${tag}` : 'EMEND'}
      </div>
      {line1 ? (
        <div style={{ fontSize: 108, fontWeight: 800, lineHeight: 1.04, marginTop: 34 }}>
          {line1}<br /><span style={{ color: C.good }}>{line2}</span>
        </div>
      ) : (
        <div style={{ fontSize: 108, fontWeight: 800, lineHeight: 1.04, marginTop: 34 }}>
          Suggest it.<br />Preview it.<br /><span style={{ color: C.good }}>Apply exactly.</span>
        </div>
      )}
      <div style={{ fontSize: 40, fontWeight: 500, color: C.sub, marginTop: 40, lineHeight: 1.3, whiteSpace: 'pre-line' }}>
        {sub ?? 'Suggested edits for Confluence,\nfrom people and AI agents.'}
      </div>
    </div>
    <div style={{ position: 'absolute', right: 110, top: 300, width: 640, padding: '40px 44px', borderRadius: 26, background: C.panel, border: `2px solid ${C.line}`, boxShadow: '0 40px 120px rgba(0,0,0,.55)', fontSize: 38, lineHeight: 1.5 }}>
      <div style={{ color: C.sub, fontSize: 26, fontWeight: 600, marginBottom: 14 }}>Refund policy</div>
      The refund window is <span style={{ textDecoration: 'line-through', textDecorationColor: C.bad, textDecorationThickness: 5, color: '#C9A0A0' }}>14 days</span>{' '}
      <span style={{ background: 'rgba(75,206,151,.18)', color: C.good, fontWeight: 700, padding: '0 8px', borderRadius: 8 }}>30 days</span>.
      <div style={{ marginTop: 28, display: 'flex', gap: 14 }}>
        <span style={{ padding: '8px 18px', borderRadius: 10, background: C.good, color: '#0B0F17', fontWeight: 700, fontSize: 26 }}>Ready</span>
        <span style={{ padding: '8px 18px', borderRadius: 10, background: '#2A3447', color: C.text, fontWeight: 600, fontSize: 26 }}>Preview &amp; accept</span>
      </div>
    </div>
  </AbsoluteFill>
);

/** Devpost crops thumbnails to 3:2 (1500×1000): the same parts, stacked. */
export const Thumbnail3x2: React.FC = () => (
  <AbsoluteFill style={{ fontFamily, color: C.text, background: `radial-gradient(1200px 900px at 70% 70%, #1A2A4D 0%, ${C.bg} 65%)` }}>
    <div style={{ position: 'absolute', left: 100, top: 90, width: 1300 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 20, fontSize: 38, fontWeight: 700, color: C.accent, letterSpacing: 1 }}>
        <EmendMark size={50} />
        EMEND
      </div>
      <div style={{ fontSize: 100, fontWeight: 800, lineHeight: 1.05, marginTop: 30 }}>
        Suggest it. Preview it.<br /><span style={{ color: C.good }}>Apply exactly.</span>
      </div>
      <div style={{ fontSize: 38, fontWeight: 500, color: C.sub, marginTop: 30 }}>Suggested edits for Confluence, from people and AI agents.</div>
    </div>
    <div style={{ position: 'absolute', left: 100, top: 590, width: 1300, padding: '36px 44px', borderRadius: 26, background: C.panel, border: `2px solid ${C.line}`, boxShadow: '0 40px 120px rgba(0,0,0,.55)', fontSize: 46, lineHeight: 1.45 }}>
      <div style={{ color: C.sub, fontSize: 28, fontWeight: 600, marginBottom: 10 }}>Refund policy</div>
      The refund window is <span style={{ textDecoration: 'line-through', textDecorationColor: C.bad, textDecorationThickness: 5, color: '#C9A0A0' }}>14 days</span>{' '}
      <span style={{ background: 'rgba(75,206,151,.18)', color: C.good, fontWeight: 700, padding: '0 8px', borderRadius: 8 }}>30 days</span>.
      <div style={{ marginTop: 24, display: 'flex', gap: 14 }}>
        <span style={{ padding: '8px 18px', borderRadius: 10, background: C.good, color: '#0B0F17', fontWeight: 700, fontSize: 28 }}>Ready</span>
        <span style={{ padding: '8px 18px', borderRadius: 10, background: '#2A3447', color: C.text, fontWeight: 600, fontSize: 28 }}>Preview &amp; accept</span>
      </div>
    </div>
  </AbsoluteFill>
);
