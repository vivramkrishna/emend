// Settings card: "Try Emend in 3 minutes". Which steps are done comes from the server (src/service/guide.ts, tested);
// this component only lays them out and offers the one action each step needs.
import React, { useState } from 'react';
import { Badge, Box, Button, Code, Heading, Inline, Lozenge, Stack, Strong, Text, xcss } from '@forge/react';
import { router } from '@forge/bridge';
import type { GuideStep, GuideView } from '../../service/guide';
import { APP_NAME } from '../../shared/brand';

const CARD = xcss({ borderRadius: 'border.radius.200', borderWidth: 'border.width', borderStyle: 'solid', borderColor: 'color.border.discovery', boxShadow: 'elevation.shadow.raised' });

function Dot({ step, index, next }: { step: GuideStep; index: number; next: boolean }) {
  return <Badge appearance={step.done ? 'added' : next ? 'primary' : 'default'}>{step.done ? '✓' : String(index + 1)}</Badge>;
}

/** `seedControls` is the space picker and Create button, shown inside step 1 until the demo page exists. */
export function GuideCard({ guide, seedControls }: { guide: GuideView; seedControls: React.ReactNode }) {
  const [open, setOpen] = useState(!guide.complete);
  const openDemo = () => { if (guide.demoPageId) void router.navigate(`/wiki/pages/viewpage.action?pageId=${encodeURIComponent(guide.demoPageId)}`); };
  if (!open) return <Inline><Button appearance="subtle" onClick={() => setOpen(true)}>Show the 3-minute guide</Button></Inline>;
  return (
    <Box padding="space.300" backgroundColor="elevation.surface.raised" xcss={CARD}>
      <Stack space="space.250">
        <Stack space="space.075">
          <Inline spread="space-between" alignBlock="center">
            <Heading size="medium">Try {APP_NAME} in 3 minutes</Heading>
            {guide.complete ? <Button appearance="subtle" onClick={() => setOpen(false)}>Hide guide</Button> : null}
          </Inline>
          <Text>People and AI agents propose exact text changes. A page editor previews each one and applies it, or {APP_NAME} refuses when it can’t be done safely.</Text>
        </Stack>
        {guide.steps.map((s, i) => (
          <Inline key={s.key} space="space.150" alignBlock="start">
            <Dot step={s} index={i} next={guide.next === s.key} />
            <Stack space="space.075">
              <Inline space="space.100" alignBlock="center">
                <Strong>{s.title}</Strong>
                {s.done ? <Lozenge appearance="success">Done</Lozenge> : guide.next === s.key ? <Lozenge appearance="inprogress">Next</Lozenge> : null}
              </Inline>
              <Text color={s.done ? 'color.text.subtlest' : 'color.text.subtle'}>{s.detail}</Text>
              {s.key === 'seed' && !s.done ? seedControls : null}
              {s.key === 'apply' && guide.demoPageId ? <Inline><Button appearance={s.done ? 'default' : 'primary'} onClick={openDemo}>Open the demo page</Button></Inline> : null}
              {s.key === 'agent' && guide.demoPageId ? <Code>{guide.agentPrompt}</Code> : null}
            </Stack>
          </Inline>
        ))}
        {guide.complete ? <Text color="color.text.success">All set. Everything you just did is in the page history and {APP_NAME}’s audit log.</Text> : null}
      </Stack>
    </Box>
  );
}
