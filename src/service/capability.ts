// Write capability (plan §F.5 runtime guard). putPageBody() only accepts an object minted here, and only the accept
// handler mints one. Agent code can't import this module (test/boundary/imports.test.ts, eslint).

import type { TrustedCaller } from '../shared/types';

declare const brand: unique symbol;
export interface WriteCapability {
  readonly [brand]: true;
  readonly accountId: string;
  readonly purpose: 'review.accept';
}

const issued = new WeakSet<object>();

export function issueWriteCapability(caller: TrustedCaller, purpose: 'review.accept'): WriteCapability {
  if (caller.channel !== 'human-ui') throw new Error('write capability is only issued to the human review UI');
  const cap = Object.freeze({ accountId: caller.accountId, purpose }) as unknown as WriteCapability;
  issued.add(cap);
  return cap;
}

export function assertWriteCapability(cap: unknown): asserts cap is WriteCapability {
  if (typeof cap !== 'object' || cap === null || !issued.has(cap)) throw new Error('page writes require a capability issued by review.accept');
}
