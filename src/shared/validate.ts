// Server-side validation limits (plan §F.4). Every handler validates; the UI's checks are a convenience only.

import { normalizeText } from '../engine/normalize';

export const LIMITS = {
  quoteMax: 2000,
  replacementMax: 2000,
  reasonMax: 500,
  urlMax: 2048,
  agentLabelMax: 80,
  noteMax: 500,
  batchMax: 25,
  pendingPerPage: 200,
  createsPerWindow: 30,
  rateWindowMs: 10 * 60 * 1000,
  previewTtlMs: 5 * 60 * 1000,
  leaseTtlMs: 60 * 1000,
} as const;

export type FieldErrors = Partial<Record<'quote' | 'replacement' | 'reason' | 'evidenceUrl' | 'agentLabel' | 'note' | 'occurrence' | 'suggestionIds', string>>;

// C0/C1 controls (tab handled separately), bidi controls, tag characters, the object replacement character.
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/u;
const BIDI = /[\u202a-\u202e\u2066-\u2069]/u;
const TAGS = /[\u{e0000}-\u{e007f}]/u;
const OBJECT = /\ufffc/u;
const LINE_BREAKS = /[\r\n\u2028\u2029]/u;

function badChars(value: string, allowNewlines: boolean): string | null {
  const v = allowNewlines ? value.replace(/\r\n|\r|\n/g, '') : value;
  if (!allowNewlines && LINE_BREAKS.test(value)) return 'Use a single line.';
  if (allowNewlines && /[\u2028\u2029]/u.test(v)) return 'Contains unsupported line separators.';
  if (CONTROL.test(v)) return 'Contains control characters.';
  if (BIDI.test(v)) return 'Contains text-direction control characters.';
  if (TAGS.test(v)) return 'Contains invisible tag characters.';
  if (OBJECT.test(v)) return 'Contains an object placeholder character.';
  return null;
}

/** NFC, tabs → spaces. */
export function cleanText(value: string): string {
  return value.normalize('NFC').replace(/\t/g, ' ');
}

export function validateReplacement(raw: unknown): { value?: string; error?: string } {
  if (typeof raw !== 'string') return { error: 'Enter the replacement text.' };
  const value = cleanText(raw);
  if (value.length > LIMITS.replacementMax) return { error: `Keep it under ${LIMITS.replacementMax} characters.` };
  const bad = badChars(value, false);
  return bad ? { error: bad } : { value };
}

export function validateReason(raw: unknown): { value?: string; error?: string } {
  if (typeof raw !== 'string' || raw.trim() === '') return { error: 'Say why the change is needed.' };
  const value = cleanText(raw).trim();
  if (value.length > LIMITS.reasonMax) return { error: `Keep it under ${LIMITS.reasonMax} characters.` };
  const bad = badChars(value, true);
  return bad ? { error: bad } : { value };
}

export function validateQuote(raw: unknown): { value?: string; error?: string } {
  if (typeof raw !== 'string') return { error: 'Select some text first.' };
  const value = normalizeText(cleanText(raw));
  if (value === '') return { error: 'Select some text first.' };
  if (value.length > LIMITS.quoteMax) return { error: `Select at most ${LIMITS.quoteMax} characters.` };
  if (OBJECT.test(value)) return { error: 'The selection includes an element (mention, image, macro) that can’t be edited.' };
  return { value };
}

export function validateEvidenceUrl(raw: unknown): { value?: string; error?: string } {
  if (raw === undefined || raw === null || (typeof raw === 'string' && raw.trim() === '')) return {};
  if (typeof raw !== 'string') return { error: 'Enter a link starting with https://.' };
  const value = raw.trim();
  if (value.length > LIMITS.urlMax) return { error: `Links are limited to ${LIMITS.urlMax} characters.` };
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return { error: 'Enter a full link starting with https://.' };
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return { error: 'Only http and https links are allowed.' };
  if (url.username || url.password) return { error: 'Links can’t contain a user name or password.' };
  if (badChars(value, false)) return { error: 'The link contains unsupported characters.' };
  return { value };
}

export function validateAgentLabel(raw: unknown): { value?: string; error?: string } {
  if (raw === undefined || raw === null || (typeof raw === 'string' && raw.trim() === '')) return {};
  if (typeof raw !== 'string') return { error: 'Agent name must be text.' };
  const value = cleanText(raw).trim();
  if (value.length > LIMITS.agentLabelMax) return { error: `Agent name is limited to ${LIMITS.agentLabelMax} characters.` };
  const bad = badChars(value, false);
  return bad ? { error: bad } : { value };
}

export function validateNote(raw: unknown): { value?: string; error?: string } {
  if (raw === undefined || raw === null || (typeof raw === 'string' && raw.trim() === '')) return {};
  if (typeof raw !== 'string') return { error: 'Note must be text.' };
  const value = cleanText(raw).trim();
  if (value.length > LIMITS.noteMax) return { error: `Keep the note under ${LIMITS.noteMax} characters.` };
  const bad = badChars(value, true);
  return bad ? { error: bad } : { value };
}

/** Confluence content ids are numeric strings. */
export function isPageId(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9]{1,20}$/.test(value);
}

/** Page id from a Confluence page URL (/wiki/spaces/KEY/pages/123/Title or ?pageId=123). */
export function pageIdFromUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'https:') return null;
  const m = url.pathname.match(/\/pages\/(?:edit-v2\/|edit\/)?([0-9]{1,20})(?:\/|$)/);
  if (m) return m[1]!;
  const q = url.searchParams.get('pageId');
  return isPageId(q) ? q : null;
}
