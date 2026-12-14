// "Try Emend in 3 minutes": the judge and first-run guide on the settings page.
// Each step is marked done from what the store already records about the demo page, so the guide needs no state of
// its own and works the same after a reinstall. Pure apart from one store read, so the step logic is unit-tested.

import type { Suggestion } from '../shared/types';
import type { Deps } from './deps';

export type GuideStepKey = 'seed' | 'apply' | 'conflict' | 'suggest' | 'agent';

export interface GuideStep {
  key: GuideStepKey;
  title: string;
  detail: string;
  done: boolean;
  /** Optional steps never block "all done". */
  optional?: boolean;
}

export interface GuideView {
  steps: GuideStep[];
  /** The first step that is not done, so the UI can mark it "Next". */
  next?: GuideStepKey;
  /** Every required step is done. */
  complete: boolean;
  demoPageId?: string;
  /** A prompt judges can paste into Rovo chat with the Emend Copy Editor agent. */
  agentPrompt: string;
}

/** Facts about the demo page's suggestions that decide which steps are done. */
export interface GuideFacts {
  demoPageId?: string;
  suggestions: readonly Pick<Suggestion, 'state' | 'isDemo' | 'author' | 'anchor' | 'replacement'>[];
}

// A specific change with evidence. An open "clearer wording" request made the agent quote a whole sentence across a
// highlight edge, which Emend correctly refused (seen live 14 Dec); this one tested live with a ready suggestion.
export const AGENT_PROMPT = 'Payments raised the gateway timeout to 90 seconds in https://example.com/payments/pull/512. Suggest that fix on this page.';

/** Pure: decide which guide steps are done. */
export function judgeGuide(f: GuideFacts): GuideView {
  const seeded = !!f.demoPageId;
  const demo = f.suggestions.filter((s) => s.isDemo);
  const own = f.suggestions.filter((s) => !s.isDemo);
  // The two seeded timeout suggestions compete for one sentence: once either is applied, the other can only conflict.
  const timeoutApplied = demo.some((s) => s.state === 'APPLIED' && s.anchor.quote === 'timeout is 30 seconds');
  const steps: GuideStep[] = [
    {
      key: 'seed',
      title: 'Create the demo page',
      detail: 'Pick a space below and choose Create demo page. It adds a refund-policy page with five suggestions from people and an agent.',
      done: seeded,
    },
    {
      key: 'apply',
      title: 'Preview and apply a suggestion',
      detail: 'Open the demo page, choose Emend at the top, then Preview → Apply to page. Only that change is written, as you.',
      done: demo.some((s) => s.state === 'APPLIED'),
    },
    {
      key: 'conflict',
      title: 'Watch Emend refuse instead of guessing',
      detail: 'Apply one of the two “gateway timeout” suggestions. The other one now shows Conflict: the text it wanted to change is gone, so Emend writes nothing.',
      done: timeoutApplied,
    },
    {
      key: 'suggest',
      title: 'Suggest your own edit',
      detail: 'Select any text on the demo page, open the selection menu (•••) and choose Suggest edit.',
      done: own.some((s) => s.author.channel === 'human-ui'),
    },
    {
      key: 'agent',
      title: 'Ask the agent (optional, needs Rovo)',
      detail: 'In Rovo chat, pick Emend Copy Editor on the demo page and paste the prompt below. It can only propose; you still review.',
      done: own.some((s) => s.author.channel === 'agent-action'),
      optional: true,
    },
  ];
  const next = steps.find((s) => !s.done)?.key;
  return {
    steps,
    ...(next ? { next } : {}),
    complete: steps.every((s) => s.done || s.optional),
    ...(f.demoPageId ? { demoPageId: f.demoPageId } : {}),
    agentPrompt: AGENT_PROMPT,
  };
}

/** Load the facts for the demo page (the first one recorded by the seed) and build the guide. */
export async function getGuide(d: Deps): Promise<GuideView> {
  const settings = await d.store.getSettings();
  const demoPageId = settings.demoPageIds[0];
  const suggestions = demoPageId
    ? await d.store.listByPage(demoPageId, ['PENDING', 'APPLYING', 'APPLIED', 'REJECTED', 'WITHDRAWN'], 200)
    : [];
  return judgeGuide({ ...(demoPageId ? { demoPageId } : {}), suggestions });
}
