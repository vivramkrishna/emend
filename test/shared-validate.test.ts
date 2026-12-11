// Server-side input validation is the boundary for both people and agents: hidden characters, bad links and oversize
// text must be refused before anything is stored or written.
import { describe, expect, it } from 'vitest';
import {
  LIMITS,
  pageIdFromUrl,
  validateAgentLabel,
  validateEvidenceUrl,
  validateNote,
  validateQuote,
  validateReason,
  validateReplacement,
} from '../src/shared/validate';
import { ulid } from '../src/shared/ids';
import { evidenceHost } from '../src/service/view';
import { CONFLICT_COPY, ERROR_COPY, UNSUPPORTED_COPY, VERDICT_COPY, VERDICT_LABEL } from '../src/shared/copy';

describe('replacement text', () => {
  it('accepts plain text, turns tabs into spaces and applies NFC', () => {
    expect(validateReplacement('a\tb')).toEqual({ value: 'a b' });
    expect(validateReplacement('café')).toEqual({ value: 'café' });
  });
  it.each([
    ['a line break', 'one\ntwo', 'Use a single line.'],
    ['a bidi override (Trojan Source)', 'pay ‮evil', 'Contains text-direction control characters.'],
    ['invisible tag characters (ASCII smuggling)', 'ok\u{E0041}\u{E0042}', 'Contains invisible tag characters.'],
    ['a control character', 'bell\u0007', 'Contains control characters.'],
    ['an object placeholder', 'x￼y', 'Contains an object placeholder character.'],
  ])('refuses %s', (_name, input, error) => {
    expect(validateReplacement(input)).toEqual({ error });
  });
  it('enforces the length limit and refuses non-strings', () => {
    expect(validateReplacement('x'.repeat(LIMITS.replacementMax + 1)).error).toMatch(/under/);
    expect(validateReplacement(42).error).toBeDefined();
  });
});

describe('reason and note', () => {
  it('a reason is required and may span lines', () => {
    expect(validateReason('  ').error).toBeDefined();
    expect(validateReason('Line one\nline two')).toEqual({ value: 'Line one\nline two' });
    expect(validateReason('Bad   separator').error).toBeDefined();
  });
  it('a note is optional', () => {
    expect(validateNote(undefined)).toEqual({});
    expect(validateNote('')).toEqual({});
    expect(validateNote('x'.repeat(LIMITS.noteMax + 1)).error).toBeDefined();
  });
});

describe('quote', () => {
  it('normalizes whitespace and refuses empty or object-bearing selections', () => {
    expect(validateQuote('  refund   window ')).toEqual({ value: 'refund window' });
    expect(validateQuote('   ').error).toBeDefined();
    expect(validateQuote('see ￼ here').error).toMatch(/element/);
  });
});

describe('evidence links', () => {
  it('is optional, trims, and keeps http(s) links', () => {
    expect(validateEvidenceUrl('')).toEqual({});
    expect(validateEvidenceUrl(' https://example.com/browse/LEGAL-42 ')).toEqual({ value: 'https://example.com/browse/LEGAL-42' });
  });
  it.each([
    ['javascript:alert(1)', 'Only http and https links are allowed.'],
    ['data:text/html,hi', 'Only http and https links are allowed.'],
    ['https://user:pw@example.com/', 'Links can’t contain a user name or password.'],
    ['not a url', 'Enter a full link starting with https://.'],
  ])('refuses %s', (input, error) => {
    expect(validateEvidenceUrl(input)).toEqual({ error });
  });
  it('shows only the host to reviewers', () => {
    expect(evidenceHost('https://github.com/acme/payments/pull/482')).toBe('github.com');
    expect(evidenceHost('nonsense')).toBeUndefined();
  });
});

describe('agent label', () => {
  it('is self-declared, single line and short', () => {
    expect(validateAgentLabel('Claude Code')).toEqual({ value: 'Claude Code' });
    expect(validateAgentLabel('two\nlines').error).toBeDefined();
    expect(validateAgentLabel('x'.repeat(LIMITS.agentLabelMax + 1)).error).toBeDefined();
  });
});

describe('page id from a URL', () => {
  it.each([
    ['https://site.atlassian.net/wiki/spaces/DOC/pages/10387457/Refund+policy', '10387457'],
    ['https://site.atlassian.net/wiki/spaces/DOC/pages/edit-v2/10387457', '10387457'],
    ['https://site.atlassian.net/wiki/pages/viewpage.action?pageId=123', '123'],
    ['http://site.atlassian.net/wiki/spaces/DOC/pages/1', null],
    ['https://site.atlassian.net/wiki/spaces/DOC/overview', null],
  ])('%s → %s', (url, id) => {
    expect(pageIdFromUrl(url)).toBe(id);
  });
});

describe('ids', () => {
  it('are 26 Crockford characters and sort by creation time', () => {
    const a = ulid(1_000);
    const b = ulid(2_000);
    expect(a).toMatch(/^[0-9A-HJKMNP-TV-Z]{26}$/);
    expect(a < b).toBe(true);
  });
});

describe('user-facing copy', () => {
  it('every verdict has a label and a message, and no message is empty', () => {
    for (const v of Object.keys(VERDICT_LABEL)) expect(VERDICT_LABEL[v as keyof typeof VERDICT_LABEL]).toBeTruthy();
    for (const table of [VERDICT_COPY, CONFLICT_COPY, UNSUPPORTED_COPY, ERROR_COPY]) {
      for (const [k, v] of Object.entries(table)) expect(v, k).toMatch(/\S/);
    }
  });
});
