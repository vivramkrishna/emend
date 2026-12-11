// Shared error box (with the correlation id for support) and loading spinner.
import React from 'react';
import { SectionMessage, Spinner, Stack, Text } from '@forge/react';
import type { Failure } from '../api';
export function ErrorBox({ error }: { error: Failure }) {
  return <SectionMessage appearance="warning"><Text>{error.message}</Text>{error.error === 'UPSTREAM_ERROR' && error.cid && !error.message.includes(`Reference: ${error.cid}`) ? <Text>Reference: {error.cid}</Text> : null}</SectionMessage>;
}
export function Loading({ label = 'Loading…' }: { label?: string }) {
  return <Stack space="space.100"><Spinner label={label} /><Text>{label}</Text></Stack>;
}
