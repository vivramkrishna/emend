// Old → new rendering: a one-line word diff for cards and the before/after paragraph shown in Preview.
import React from 'react';
import { Box, Heading, SectionMessage, Stack, Strike, Strong, Text, xcss } from '@forge/react';
import type { SuggestionView } from '../../service/view';
import { clipEnd, clipStart, wordDiff } from '../../shared/diff';

// Below the engine's DISPLAY_CONTEXT (60, src/engine/plan.ts), so context the engine cut mid-word is always
// re-clipped here at a word boundary with "…" (seen live 14 Dec: "three times with backof").
const CONTEXT = 55;
const quoteBox = xcss({ backgroundColor: 'color.background.neutral.subtle', padding: 'space.100', borderRadius: 'border.radius' });

export interface Change {
  contextBefore: string;
  removed: string;
  inserted: string;
  contextAfter: string;
}

/** One line: "…the refund window is ~~14~~ **30** days unless…". Removed text is struck, inserted text is bold. */
export function ChangeLine({ change }: { change: Change }) {
  const removed = change.removed;
  const inserted = change.inserted;
  return <Box xcss={quoteBox}><Text>
    {clipStart(change.contextBefore, CONTEXT)}
    {removed ? <Strike>{removed}</Strike> : null}
    {removed && inserted ? ' → ' : null}
    {inserted ? <Strong>{inserted}</Strong> : null}
    {!removed && !inserted ? '(no visible change)' : null}
    {clipEnd(change.contextAfter, CONTEXT)}
  </Text></Box>;
}

/** The change for a card: the live preview when the suggestion is Ready, else the stored quote → replacement. */
export function changeOf(item: Pick<SuggestionView, 'quote' | 'replacement' | 'preview'>): Change {
  if (item.preview) return { contextBefore: item.preview.contextBefore, removed: item.preview.removed, inserted: item.preview.inserted, contextAfter: item.preview.contextAfter };
  const d = wordDiff(item.quote, item.replacement);
  return { contextBefore: d.before, removed: d.removed, inserted: d.inserted, contextAfter: d.after };
}

const WARNING_COPY: Record<string, string> = {
  CONTEXT_CHANGED: 'The text around this place changed since it was suggested. Check the result.',
  EMPTIES_BLOCK: 'This empties the paragraph.',
  FORMATTING_LOST: 'Formatting inside the changed words is removed.',
};

/** Full preview of one Ready suggestion: the whole paragraph before and after, plus the change line. */
export function Diff({ preview }: { preview: NonNullable<SuggestionView['preview']> }) {
  return <Stack space="space.150">
    <ChangeLine change={preview} />
    <Heading size="xsmall">Paragraph now</Heading>
    <Text>{preview.before}</Text>
    <Heading size="xsmall">Paragraph after applying</Heading>
    <Text>{preview.after || '(empty paragraph)'}</Text>
    {preview.formattingWarning ? <SectionMessage appearance="warning"><Text>{preview.formattingWarning}</Text></SectionMessage> : null}
    {preview.warnings.filter((w) => w !== 'FORMATTING_LOST' || !preview.formattingWarning).map((warning) => <SectionMessage key={warning} appearance="warning"><Text>{WARNING_COPY[warning] ?? warning}</Text></SectionMessage>)}
  </Stack>;
}
