// Reviewer authorization (decision D-06). Identity comes only from the trusted context; evaluated on every call.

import type { TrustedCaller } from '../shared/types';
import type { PageSnapshot } from '../confluence/read';
import type { Deps } from './deps';

export type ReviewDecision = { ok: true } | { ok: false; why: 'UNLICENSED' | 'CANNOT_EDIT' | 'NOT_OWNER' };

export async function canReview(d: Deps, caller: TrustedCaller, page: Pick<PageSnapshot, 'id' | 'ownerId'>): Promise<ReviewDecision> {
  if (caller.channel !== 'human-ui') return { ok: false, why: 'CANNOT_EDIT' };
  if (caller.accountType !== 'licensed') return { ok: false, why: 'UNLICENSED' };
  let editable = false;
  try {
    editable = await d.platform.canUpdate(page.id);
  } catch {
    editable = false;
  }
  if (!editable) return { ok: false, why: 'CANNOT_EDIT' };
  const settings = await d.store.getSettings();
  if (settings.policy === 'OWNER_ONLY' && page.ownerId !== caller.accountId) return { ok: false, why: 'NOT_OWNER' };
  return { ok: true };
}

/** Suggestions may be created by licensed users who can view the page (the asUser read proves the view). */
export function canPropose(caller: TrustedCaller): boolean {
  if (caller.accountId.length === 0) return false;
  // Action contexts may not carry an account type (⚠ S5); the asUser read that follows still proves view access.
  if (caller.channel === 'agent-action') return caller.accountType === 'licensed' || caller.accountType === 'unknown';
  return caller.accountType === 'licensed';
}
