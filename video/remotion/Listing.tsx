// Atlassian Marketplace listing images (docs/submission/MARKETPLACE.md): logo 144×144, hero 960×600, and
// highlight / extra screenshots 1840×900 (4K frames from edit/listing-frames.sh in a rounded frame).
import React from 'react';
import { AbsoluteFill, Img, staticFile } from 'remotion';
import { EmendMark } from './Cards';
import { C, fontFamily } from './theme';

const backdrop = `radial-gradient(1400px 900px at 70% 30%, #1A2A4D 0%, ${C.bg} 65%)`;

export const ListingLogo: React.FC = () => (
  <AbsoluteFill style={{ background: C.bg, alignItems: 'center', justifyContent: 'center' }}>
    <EmendMark size={124} />
  </AbsoluteFill>
);

/** Hero banner: the thumbnail's struck-through phrase and its replacement, sized 960×600. */
export const ListingHero: React.FC = () => (
  <AbsoluteFill style={{ fontFamily, color: C.text, background: backdrop }}>
    <div style={{ position: 'absolute', left: 64, top: 64, width: 840 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, fontSize: 26, fontWeight: 700, color: C.accent, letterSpacing: 1 }}>
        <EmendMark size={36} />
        EMEND
      </div>
      <div style={{ fontSize: 58, fontWeight: 800, lineHeight: 1.06, marginTop: 22 }}>
        Suggest it. Preview it.<br /><span style={{ color: C.good }}>Apply exactly.</span>
      </div>
      <div style={{ fontSize: 24, fontWeight: 500, color: C.sub, marginTop: 18 }}>
        Suggested edits for Confluence, from people and AI agents.
      </div>
    </div>
    <div style={{ position: 'absolute', left: 64, top: 340, width: 832, padding: '26px 32px', borderRadius: 20, background: C.panel, border: `2px solid ${C.line}`, boxShadow: '0 30px 90px rgba(0,0,0,.55)', fontSize: 30, lineHeight: 1.45 }}>
      <div style={{ color: C.sub, fontSize: 19, fontWeight: 600, marginBottom: 8 }}>Refund policy</div>
      The refund window is <span style={{ textDecoration: 'line-through', textDecorationColor: C.bad, textDecorationThickness: 4, color: '#C9A0A0' }}>14 days</span>{' '}
      <span style={{ background: 'rgba(75,206,151,.18)', color: C.good, fontWeight: 700, padding: '0 6px', borderRadius: 6 }}>30 days</span>.
      <div style={{ marginTop: 18, display: 'flex', gap: 12 }}>
        <span style={{ padding: '6px 14px', borderRadius: 8, background: C.good, color: C.bg, fontWeight: 700, fontSize: 19 }}>Ready</span>
        <span style={{ padding: '6px 14px', borderRadius: 8, background: C.line, color: C.text, fontWeight: 600, fontSize: 19 }}>Preview &amp; accept</span>
      </div>
    </div>
  </AbsoluteFill>
);

export const ListingShot: React.FC<{ image: string }> = ({ image }) => (
  <AbsoluteFill style={{ background: backdrop, alignItems: 'center', justifyContent: 'center' }}>
    <div style={{ width: 1760, height: 860, borderRadius: 20, overflow: 'hidden', boxShadow: '0 30px 80px rgba(0,0,0,.55), 0 0 0 1px rgba(255,255,255,.08)' }}>
      <Img src={staticFile(`listing/${image}.png`)} style={{ width: 1760, height: 860, display: 'block' }} />
    </div>
  </AbsoluteFill>
);
