// "Suggested by <person>" or "via <agent> (declared by agent) for <person>", with the time since it was proposed.
import React from 'react';
import { Inline, Lozenge, Text, User } from '@forge/react';
import type { SuggestionView } from '../../service/view';
import { ago } from '../../shared/diff';

/** "via Claude Code (declared by agent) for <person> · 2 h ago". The agent name is the agent's own claim. */
export function AuthorLine({ item, now }: { item: SuggestionView; now: number }) {
  return <Inline space="space.075" alignBlock="center" shouldWrap>
    {item.channel === 'agent-action' ? <><Lozenge appearance="new">Agent</Lozenge><Text size="small">via {item.agentLabel ?? 'an agent'} (declared by agent) for</Text></> : <Text size="small">Suggested by</Text>}
    <User accountId={item.authorAccountId} />
    <Text size="small" color="color.text.subtlest">· {ago(item.createdAt, now)}</Text>
  </Inline>;
}
