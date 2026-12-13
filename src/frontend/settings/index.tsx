// Admin settings page (confluence:globalSettings): the 3-minute guide, reviewer policy, site overview and demo data.
import React, { useEffect, useRef, useState } from 'react';
import ForgeReconciler, { Lozenge, Strong, Badge, Box, Button, ButtonGroup, Heading, Inline, Label, Modal, ModalBody, ModalFooter, ModalHeader, ModalTitle, ModalTransition, SectionMessage, Select, Stack, Text, xcss } from '@forge/react';
import { router } from '@forge/bridge';
import type { OverviewOk } from '../../service/overview';
import { ago } from '../../shared/diff';
import type { SettingsView } from '../../service/demo';
import type { CheckResult } from '../../service/livecheck';
import { APP_NAME } from '../../shared/brand';
import { call, type Failure } from '../api';
import { ErrorBox, Loading } from '../components/Feedback';
import { GuideCard } from '../components/GuideCard';
const row = xcss({ borderColor: 'color.border', borderWidth: 'border.width', borderStyle: 'solid', borderRadius: 'border.radius', padding: 'space.150' });
const stat = (label: string, value: number | string, appearance: 'default' | 'primary' | 'added' | 'removed' = 'default') => <Inline space="space.075" alignBlock="center"><Badge appearance={appearance}>{value}</Badge><Text>{label}</Text></Inline>;
const policies = [{ label: 'Page editors (default)', value: 'EDITORS' }, { label: 'Page owner only', value: 'OWNER_ONLY' }];
function App() {
  const [settings, setSettings] = useState<SettingsView>();
  const [error, setError] = useState<Failure>();
  const [message, setMessage] = useState('');
  const [spaceId, setSpaceId] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const lock = useRef(false);
  const [overview, setOverview] = useState<OverviewOk>();
  const [checks, setChecks] = useState<CheckResult[]>();
  const [checking, setChecking] = useState(false);
  async function load() {
    const r = await call('settings.get', {});
    if (r.ok) setSettings(r); else setError(r);
    const o = await call('overview.get', {});
    if (o.ok) setOverview(o);
  }
  useEffect(() => { void load(); }, []);
  async function changePolicy(value: string) {
    if (lock.current || (value !== 'EDITORS' && value !== 'OWNER_ONLY')) return;
    lock.current = true; setBusy(true); setError(undefined); setMessage('');
    const r = await call('settings.setPolicy', { policy: value });
    if (r.ok) { setSettings((s) => s ? { ...s, policy: r.policy } : s); setMessage('Reviewer policy saved.'); } else setError(r);
    lock.current = false; setBusy(false);
  }
  async function demo(remove: boolean) {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError(undefined); setMessage('');
    if (remove) {
      const r = await call('demo.remove', {});
      if (r.ok) { setMessage(`Removed ${r.removedPages} demo pages and ${r.removedSuggestions} demo suggestions.`); setConfirm(false); await load(); } else setError(r);
    } else {
      const r = await call('demo.seed', { spaceId });
      if (r.ok) { setMessage(r.created ? `Demo page created with ${r.suggestions} suggestions.` : 'The demo page already exists.'); await load(); } else setError(r);
    }
    lock.current = false; setBusy(false);
  }
  async function liveCheck() {
    if (lock.current) return;
    lock.current = true; setChecking(true); setError(undefined); setMessage(''); setChecks(undefined);
    const start = await call('livecheck.start', { spaceId });
    if (!start.ok) setError(start);
    else {
      setChecks(start.checks);
      if (start.state.winnerId) {
        const finish = await call('livecheck.finish', { state: start.state });
        if (finish.ok) setChecks([...start.checks, ...finish.checks]); else setError(finish);
      }
    }
    lock.current = false; setChecking(false);
  }
  const spacePicker = (label: string) => settings ? <Stack space="space.075">
    <Label labelFor="space">{label}</Label>
    <Select id="space" options={settings.spaces.map((s) => ({ label: `${s.name} (${s.key})`, value: s.id }))} value={settings.spaces.filter((s) => s.id === spaceId).map((s) => ({ label: `${s.name} (${s.key})`, value: s.id }))[0] ?? null} isDisabled={busy || checking} onChange={(option) => setSpaceId(option?.value ?? '')} />
    {!settings.spaces.length ? <Text>No spaces available. Check that you can add pages in a space, then reload settings.</Text> : null}
  </Stack> : null;
  const seedControls = settings ? <Stack space="space.100">
    {spacePicker('Space for the demo page')}
    <Inline><Button appearance="primary" isDisabled={busy || !spaceId} onClick={() => demo(false)}>Create demo page</Button></Inline>
  </Stack> : null;
  return <Stack space="space.300">
    {/* No page title here: Confluence already shows the app name above the settings page. */}
    {error ? <ErrorBox error={error} /> : null}
    {message ? <SectionMessage appearance="success"><Text>{message}</Text></SectionMessage> : null}
    {busy || (!settings && !error) ? <Loading label="Loading settings…" /> : null}
    {!settings && error ? <Button onClick={load}>Try again</Button> : null}
    {settings ? <>
      <GuideCard guide={settings.guide} seedControls={seedControls} />
      <Heading size="medium">Reviewer policy</Heading>
      <Label labelFor="policy">Who can accept suggestions?</Label>
      <Select id="policy" options={policies} value={policies.find((p) => p.value === settings.policy)} isDisabled={busy} onChange={(option) => { if (option) void changePolicy(option.value); }} />
      <Heading size="medium">Across this site</Heading>
      {overview ? <Stack space="space.150">
        <Inline space="space.300" shouldWrap>
          {stat('pending', overview.totals.pending, overview.totals.pending ? 'primary' : 'default')}
          {stat('accepted', overview.totals.applied, 'added')}
          {stat('rejected', overview.totals.rejected, 'removed')}
          {stat('withdrawn', overview.totals.withdrawn)}
          {stat('from people', overview.totals.fromPeople)}
          {stat('from agents', overview.totals.fromAgents)}
          {overview.totals.acceptRate !== undefined ? stat('accept rate', `${overview.totals.acceptRate}%`) : null}
        </Inline>
        {overview.pages.length ? <Text size="small">Pages waiting for review, oldest first:</Text> : <Text>No suggestions are waiting for review.</Text>}
        {overview.pages.map((p) => <Box key={p.pageId} xcss={row}><Inline spread="space-between" alignBlock="center" shouldWrap>
          <Inline space="space.100" alignBlock="center"><Badge appearance="primary">{p.pending}</Badge>{p.title ? <Button appearance="subtle" onClick={() => void router.navigate(`/wiki/pages/viewpage.action?pageId=${encodeURIComponent(p.pageId)}`)}>{p.title}</Button> : <Text>A page you can’t view</Text>}</Inline>
          <Text size="small" color="color.text.subtlest">oldest {ago(p.oldestAt, Date.now())}</Text>
        </Inline></Box>)}
      </Stack> : <Loading label="Loading overview…" />}
      <Heading size="medium">Live check</Heading>
      <Text>Runs {APP_NAME} end to end on a scratch page in a space you choose: suggest, refuse what it can’t do safely, preview, apply, and refuse a competing change. The page goes to the trash afterwards.</Text>
      {settings.demoPageIds.length ? spacePicker('Space for the scratch page') : <Text size="small" color="color.text.subtlest">Uses the space chosen in the guide above.</Text>}
      <Inline><Button appearance={checks ? 'default' : 'primary'} isDisabled={checking || busy || !spaceId} onClick={liveCheck}>{checks ? 'Run it again' : 'Run live check'}</Button></Inline>
      {checking ? <Loading label="Running the live check on your site…" /> : null}
      {checks ? <Stack space="space.075">
        {!checking ? <Text><Strong>{checks.filter((c) => c.pass).length} of {checks.length} checks passed</Strong> on this site.</Text> : null}
        {checks.map((c) => <Inline key={c.key} space="space.100" alignBlock="center">
          <Lozenge appearance={c.pass ? 'success' : 'removed'}>{c.pass ? 'Pass' : 'Fail'}</Lozenge>
          <Text>{c.label}</Text>
          {c.detail ? <Text size="small" color="color.text.subtlest">{c.detail}</Text> : null}
        </Inline>)}
      </Stack> : null}
      <Heading size="medium">Demo data</Heading>
      {settings.demoPageIds.length
        ? <Text>The demo page “{APP_NAME} demo – Refund policy” exists. Removing it trashes that page and deletes only its seeded suggestions.</Text>
        : <Text>No demo page yet. Create one from the guide above.</Text>}
      <ButtonGroup><Button isDisabled={busy || !settings.demoPageIds.length} onClick={() => { setError(undefined); setConfirm(true); }}>Remove demo data</Button></ButtonGroup>
      <Heading size="medium">Data</Heading>
      <Text>Suggestion text is deleted 180 days after a decision. Audit rows are deleted after 365 days. No data leaves Atlassian. No AI model is used to apply edits. An hourly job finishes interrupted applies and closes highlights that couldn’t be closed.</Text>
      <ModalTransition>{confirm ? <Modal onClose={() => { if (!busy) setConfirm(false); }}>
        <ModalHeader><ModalTitle>Remove demo data?</ModalTitle></ModalHeader>
        <ModalBody><Stack space="space.200"><Text>This removes seeded demo suggestions and moves {settings.demoPages.map((p) => p.title ? `“${p.title}”` : `page ${p.id} (already gone)`).join(', ')} to the trash.</Text>{error ? <ErrorBox error={error} /> : null}{busy ? <Loading label="Removing demo data…" /> : null}</Stack></ModalBody>
        <ModalFooter><Button isDisabled={busy} onClick={() => setConfirm(false)}>Cancel</Button><Button appearance="danger" isDisabled={busy} onClick={() => demo(true)}>Remove demo data</Button></ModalFooter>
      </Modal> : null}</ModalTransition>
    </> : null}
  </Stack>;
}
ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
