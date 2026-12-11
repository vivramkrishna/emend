// The live verdict badge on a card: Ready, Conflict, Ambiguous, Not supported, and so on (labels from shared/copy.ts).
import React from 'react';
import { Lozenge } from '@forge/react';
import type { SuggestionView } from '../../service/view';
import { VERDICT_LABEL } from '../../shared/copy';

const STATE_LABEL: Record<SuggestionView['state'], string> = {
  PENDING: 'Pending',
  APPLYING: 'Applying',
  APPLIED: 'Accepted',
  REJECTED: 'Rejected',
  WITHDRAWN: 'Withdrawn',
  ORPHANED: 'Orphaned',
};

/** Status as text plus colour (NFR-01: never colour alone). */
export function VerdictLozenge({ item }: { item: SuggestionView }) {
  if (item.state !== 'PENDING') {
    const appearance = item.state === 'APPLIED' ? 'success' : item.state === 'APPLYING' ? 'inprogress' : item.state === 'REJECTED' ? 'removed' : 'default';
    return <Lozenge appearance={appearance}>{STATE_LABEL[item.state]}</Lozenge>;
  }
  const v = item.verdict;
  const appearance = v === 'APPLY' ? 'success' : v === 'CONFLICT' || v === 'CONFLICT_AFTER_WRITE' ? 'removed' : v === 'AMBIGUOUS' ? 'moved' : v === 'NEEDS_APPROVAL' || v === 'DRAFT_IN_PROGRESS' ? 'inprogress' : 'default';
  return <Lozenge appearance={appearance}>{item.verdictLabel ?? (v ? VERDICT_LABEL[v] : 'Pending')}</Lozenge>;
}
