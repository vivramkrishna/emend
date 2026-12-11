// Every user-facing verdict and error string (plan §B.2). One place, snapshot-tested.

import { APP_NAME } from './brand';
import type { ConflictReason, OpError, UnsupportedReason, Verdict } from './types';

export const UNSUPPORTED_COPY: Record<UnsupportedReason, string> = {
  CROSSES_BLOCK: 'The text runs across more than one paragraph, list item or line.',
  CROSSES_LINK_BOUNDARY: 'The text crosses the edge of a link.',
  CROSSES_COMMENT_MARKER: 'The change crosses the edge of another inline comment. Select a shorter phrase that stays on one side of it.',
  INSIDE_MACRO: 'The text is inside a macro, which can’t be edited this way.',
  INSIDE_CODE: 'The text is inside a code block.',
  CONTAINS_INLINE_OBJECT: 'The text includes a mention, image, emoji, date or other element.',
  PAGE_TOO_LARGE: 'The page is larger than 1 MB.',
  LIVE_DOC: 'Live docs aren’t supported yet.',
  NOT_A_PAGE: 'Only pages are supported (not blog posts or other content).',
  MALFORMED_STORAGE: 'Confluence returned page content that couldn’t be read safely.',
};

export const CONFLICT_COPY: Record<ConflictReason, string> = {
  TEXT_CHANGED: 'The text changed after this was suggested.',
  NOT_FOUND: 'The suggested text is no longer on the page.',
  COUNT_CHANGED: 'The text changed after this was suggested.',
  CONTEXT_CHANGED: 'The text around this suggestion changed, so its place can’t be confirmed.',
  OVERLAP: 'This overlaps another selected suggestion. Accept one at a time.',
};

export const VERDICT_LABEL: Record<Verdict, string> = {
  APPLY: 'Ready',
  CONFLICT: 'Conflict',
  AMBIGUOUS: 'Ambiguous',
  UNSUPPORTED: 'Not supported',
  NEEDS_APPROVAL: 'Needs approval',
  DRAFT_IN_PROGRESS: 'Someone is editing',
  FORBIDDEN: 'Not allowed',
  PAGE_GONE: 'Page gone',
  CONFLICT_AFTER_WRITE: 'Concurrent edit',
};

export const VERDICT_COPY: Partial<Record<Verdict, string>> = {
  NEEDS_APPROVAL: 'This space requires approval before publishing. Apply the change in the editor and send it for approval.',
  DRAFT_IN_PROGRESS: 'Someone has unpublished changes on this page. Try again after they publish.',
  FORBIDDEN: 'You can view this page but can’t edit it, so you can’t accept suggestions.',
  PAGE_GONE: 'This page no longer exists or you can no longer see it.',
  CONFLICT_AFTER_WRITE: 'Applied, but another edit was saved at the same moment. Check the page history.',
};

export function ambiguousCopy(count: number | undefined): string {
  return `This text now appears ${count ?? 'several'} times and ${APP_NAME} can’t tell which one was meant.`;
}

export const ERROR_COPY: Record<OpError, string> = {
  UNKNOWN_OUTCOME: 'Checking whether the change was applied…',
  RATE_LIMITED: 'Too many requests. Wait a minute and try again.',
  UPSTREAM_ERROR: 'Confluence didn’t respond. Nothing was changed.',
  VALIDATION: 'Some fields need attention.',
  PREVIEW_REQUIRED: 'Preview the change before applying it.',
  PREVIEW_STALE: 'The page changed since your preview. Preview again.',
  IN_PROGRESS: 'Someone is applying a suggestion on this page right now. Try again in a moment.',
  NOT_FOUND: 'Not found, or you no longer have access.',
  NEEDS_CONSENT: `Allow ${APP_NAME} to act as you on this page, then try again.`,
};

export const NOT_IN_PAGE =
  'This text isn’t in the published page. If you’re editing, publish first. Text inside macros, code blocks, links split across words, or other unsupported elements can’t be suggested yet.';

export const SAVED_ANCHORED = 'Suggestion saved. It’s highlighted on the page.';
export const SAVED_UNANCHORED =
  `Suggestion saved. Confluence couldn’t highlight this text (this happens near links and some macros). Reviewers will still see it in ${APP_NAME}.`;
export const EMPTY_QUEUE = 'No pending suggestions on this page. Select text on the page and choose “Suggest edit” to propose a change.';
export const NOT_REVIEWER = 'Only people who can edit this page can accept suggestions.';
export const NOT_OWNER = 'Only the page owner can accept suggestions here (set by your Confluence admin).';
