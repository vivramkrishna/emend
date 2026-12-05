import React, { useState } from 'react';
import { Box, Button, ButtonGroup, Heading, RadioGroup, Stack, Text, xcss } from '@forge/react';
import type { PlacesOk } from '../../service/anchor-tools';
import { UNSUPPORTED_COPY } from '../../shared/copy';
import { placeLabel } from '../../shared/place';

const panel = xcss({ backgroundColor: 'color.background.neutral.subtle', padding: 'space.150', borderRadius: 'border.radius' });

/** Choose one place where a text occurs (re-anchor, revert). Unsupported places are shown but can't be chosen. */
export function PlacePicker(props: { title: string; places: PlacesOk; busy: boolean; confirmLabel: string; onConfirm: (occurrence: number) => void; onCancel: () => void }) {
  const [choice, setChoice] = useState<number>();
  const options = props.places.occurrences.map((o) => ({
    name: 'place',
    value: String(o.index),
    label: placeLabel(o, o.unsupported ? UNSUPPORTED_COPY[o.unsupported] : undefined),
    isDisabled: !!o.unsupported || props.busy,
  }));
  return <Box xcss={panel}><Stack space="space.100">
    <Heading size="xsmall">{props.title}</Heading>
    <Text size="small">“{props.places.quote}” appears {props.places.occurrences.length} time{props.places.occurrences.length === 1 ? '' : 's'} on the page now.</Text>
    <RadioGroup name="place" options={options} value={choice === undefined ? null : String(choice)} onChange={(e) => setChoice(Number(e.target.value))} />
    <ButtonGroup>
      <Button appearance="primary" isDisabled={props.busy || choice === undefined} onClick={() => choice !== undefined && props.onConfirm(choice)}>{props.confirmLabel}</Button>
      <Button isDisabled={props.busy} onClick={props.onCancel}>Cancel</Button>
    </ButtonGroup>
  </Stack></Box>;
}
