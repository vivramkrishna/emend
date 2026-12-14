// Review queue (confluence:contentBylineItem popup): pending suggestions with live verdicts, Preview → Apply, reject,
// withdraw, bulk actions, re-anchor, revert and "show highlight again". Every decision runs on the server; this screen
// only shows results and never decides what is safe.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import ForgeReconciler, {
  Badge,
  Box,
  Button,
  ButtonGroup,
  Checkbox,
  EmptyState,
  Heading,
  Inline,
  Label,
  Link,
  Lozenge,
  SectionMessage,
  Stack,
  Strong,
  Tab,
  TabList,
  TabPanel,
  Tabs,
  Text,
  TextArea,
  User,
  xcss,
} from '@forge/react';
import { router } from '@forge/bridge';
import type { QueueOk } from '../../service/queue';
import type { AcceptOk, PreviewOk } from '../../service/review';
import type { PlacesOk } from '../../service/anchor-tools';
import type { SuggestionView } from '../../service/view';
import { APP_NAME } from '../../shared/brand';
import { EMPTY_QUEUE, NOT_REVIEWER } from '../../shared/copy';
import { ago } from '../../shared/diff';
import { call, uuid, type Failure } from '../api';
import { ErrorBox, Loading } from '../components/Feedback';
import { AuthorLine } from '../components/AuthorLine';
import { VerdictLozenge } from '../components/VerdictLozenge';
import { ChangeLine, Diff, changeOf } from '../components/Diff';
import { PlacePicker } from '../components/PlacePicker';

const card = xcss({ borderColor: 'color.border', borderWidth: 'border.width', borderStyle: 'solid', borderRadius: 'border.radius', padding: 'space.200' });
const BATCH_MAX = 25;

type Places = { id: string; kind: 'reanchor' | 'revert'; places: PlacesOk };
type Mode = { kind: 'list' } | { kind: 'preview'; preview: PreviewOk; ids: string[]; key: string } | { kind: 'result'; result: AcceptOk; preview: PreviewOk; key: string };

function App() {
  const [queue, setQueue] = useState<QueueOk>();
  const [mode, setMode] = useState<Mode>({ kind: 'list' });
  const [error, setError] = useState<Failure>();
  const [notice, setNotice] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [busyLabel, setBusyLabel] = useState('Working…');
  const lock = useRef(false);
  /** Feedback shown inside the card that was acted on, so it is seen even when the list is scrolled. */
  const [cardFeedback, setCardFeedback] = useState<{ id: string; error?: Failure; notice?: string }>();
  const [selected, setSelected] = useState<string[]>([]);
  const [rejecting, setRejecting] = useState<string[]>();
  const [note, setNote] = useState('');
  const [places, setPlaces] = useState<Places>();
  const [now, setNow] = useState(Date.now());

  /** Runs one request at a time; the UI stays disabled while it runs. */
  const run = useCallback(async (fn: () => Promise<void>, label = 'Working…') => {
    if (lock.current) return;
    lock.current = true;
    setBusyLabel(label);
    setBusy(true);
    try {
      await fn();
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }, []);

  /** Fetch the queue. `reset` returns to the list; otherwise the current view stays (e.g. the apply result). */
  const fetchQueue = useCallback(async (opts: { cursor?: string; reset?: boolean } = {}) => {
    const r = await call('queue.list', opts.cursor ? { cursor: opts.cursor } : {});
    setNow(Date.now());
    if (!r.ok) {
      setError(r);
      return;
    }
    setQueue((old) => (opts.cursor && old ? { ...r, items: [...old.items, ...r.items.filter((i) => !old.items.some((o) => o.id === i.id))] } : r));
    if (opts.reset !== false && !opts.cursor) {
      setSelected([]);
      setRejecting(undefined);
      setPlaces(undefined);
      setMode({ kind: 'list' });
    }
  }, []);

  useEffect(() => {
    void run(() => fetchQueue(), 'Loading suggestions…');
  }, [run, fetchQueue]);

  const reload = (msg?: string) =>
    run(async () => {
      setError(undefined);
      setNotice(msg);
      setCardFeedback(undefined);
      await fetchQueue();
    }, 'Loading suggestions…');

  const showPreview = (ids: string[]) =>
    run(async () => {
      if (!ids.length) return;
      setError(undefined);
      setNotice(undefined);
      const r = await call('review.preview', { suggestionIds: ids });
      if (r.ok) setMode({ kind: 'preview', preview: r, ids, key: uuid() });
      else setError(r);
    }, 'Checking the page…');

  const apply = (m: Extract<Mode, { kind: 'preview' }>) =>
    run(async () => {
      if (!m.preview.token) return;
      setError(undefined);
      const r = await call('review.accept', { token: m.preview.token, idempotencyKey: m.key });
      if (!r.ok) {
        setError(r);
        return;
      }
      setMode({ kind: 'result', result: r, preview: m.preview, key: m.key });
      // Refresh counts behind the result so the header is right when the reviewer goes back.
      await fetchQueue({ reset: false });
    }, 'Applying…');

  const rejectNow = (ids: string[]) =>
    run(async () => {
      if (note.length > 500) return;
      setError(undefined);
      if (ids.length === 1) {
        const r = await call('review.reject', { suggestionId: ids[0]!, note });
        if (!r.ok) return setError(r);
        setNote('');
        setNotice('Suggestion rejected. The author was notified on the highlight.');
      } else {
        const r = await call('review.rejectMany', { suggestionIds: ids, note });
        if (!r.ok) return setError(r);
        setNote('');
        setNotice(`Rejected ${r.rejected.length} suggestion${r.rejected.length === 1 ? '' : 's'}.${r.skipped.length ? ` ${r.skipped.length} skipped (already decided).` : ''}`);
      }
      await fetchQueue();
    }, 'Rejecting…');

  const withdrawNow = (id: string) =>
    run(async () => {
      setError(undefined);
      setCardFeedback(undefined);
      const r = await call('suggestion.withdraw', { suggestionId: id });
      if (!r.ok) return setCardFeedback({ id, error: r });
      setNotice('Your suggestion was withdrawn.');
      await fetchQueue();
    }, 'Withdrawing…');

  /** Reopen a highlight comment someone resolved in Confluence, so the suggestion shows on the page again. */
  const showHighlightNow = (id: string) =>
    run(async () => {
      setError(undefined);
      setNotice(undefined);
      setCardFeedback(undefined);
      const r = await call('suggestion.showHighlight', { suggestionId: id });
      if (!r.ok) return setCardFeedback({ id, error: r });
      await fetchQueue();
      setCardFeedback({ id, notice: 'Highlight restored. Reload the page to see it.' });
    }, 'Restoring the highlight…');

  /** Re-anchor or revert: the first call lists places (or finishes at once when there is only one). */
  const placeAction = (kind: Places['kind'], id: string, occurrence?: number, pageVersion?: number) =>
    run(async () => {
      setError(undefined);
      setNotice(undefined);
      setCardFeedback(undefined);
      const payload = { suggestionId: id, ...(occurrence !== undefined ? { occurrence, pageVersion } : {}) };
      const r = kind === 'reanchor' ? await call('suggestion.reanchor', payload) : await call('suggestion.revert', payload);
      if (!r.ok) return setCardFeedback({ id, error: r });
      if ('occurrences' in r) {
        setPlaces({ id, kind, places: r });
        return;
      }
      setPlaces(undefined);
      const msg = kind === 'reanchor'
        ? 'Place updated. The suggestion points at the place you chose.'
        : 'existing' in r && r.existing ? 'A revert was already suggested. It is in the Pending tab.' : 'Revert suggested. It is in the Pending tab, waiting for review like any other suggestion.';
      await fetchQueue();
      // fetchQueue clears per-card state; keep the confirmation next to the card that was used.
      setCardFeedback({ id, notice: msg });
    }, 'Checking the page…');

  if (!queue) {
    return <Stack space="space.200">
      <Heading size="large">{APP_NAME}</Heading>
      {error ? <><ErrorBox error={error} /><Button onClick={() => reload()}>Try again</Button></> : <Loading label="Loading suggestions…" />}
    </Stack>;
  }

  const pending = queue.items.filter((i) => i.state === 'PENDING' || i.state === 'APPLYING');
  const ready = pending.filter((i) => i.state === 'PENDING' && i.verdict === 'APPLY');
  const stale = pending.filter((i) => i.state === 'PENDING' && i.verdict !== 'APPLY');
  const shownVersion = mode.kind === 'list' ? queue.pageVersion : Math.max(queue.pageVersion, mode.preview.pageVersion);
  const header = <Stack space="space.100">
    <Inline space="space.100" alignBlock="center">
      <Heading size="large">Suggested edits</Heading>
      <Badge appearance={pending.length ? 'primary' : 'default'}>{pending.length}</Badge>
      {queue.nextCursor ? <Text size="small">(more below)</Text> : null}
    </Inline>
    <Text size="small" color="color.text.subtle">
      {queue.policy === 'EDITORS' ? 'Page editors decide' : 'The page owner decides'} · page version {shownVersion} · every change is previewed and applied as you, in one new version
    </Text>
  </Stack>;

  // ─────────────── apply result ───────────────
  if (mode.kind === 'result') {
    const { result, preview } = mode;
    const skipped = preview.items.filter((i) => i.verdict !== 'APPLY');
    return <Stack space="space.200">
      {header}
      <SectionMessage appearance={result.outcome === 'APPLIED' ? 'success' : 'warning'} title={result.outcome === 'APPLIED' ? 'Applied' : result.outcome === 'UNKNOWN' ? 'Checking…' : 'Not applied'}>
        <Text>{result.message}</Text>
        {result.items.some((i) => i.commentResolveState === 'FAILED' || i.commentResolveState === 'PENDING') ? <Text>The highlight couldn’t be closed and will be retried automatically.</Text> : null}
      </SectionMessage>
      {skipped.length ? <Text>Not included: {skipped.length} suggestion{skipped.length === 1 ? '' : 's'} that couldn’t be applied.</Text> : null}
      <ButtonGroup>
        {result.outcome === 'APPLIED' ? <Button appearance="primary" onClick={() => void router.reload()}>Reload page to see the change</Button> : null}
        {result.outcome === 'UNKNOWN' ? <Button isDisabled={busy} onClick={() => apply({ kind: 'preview', preview, ids: [], key: mode.key })}>Check again</Button> : null}
        <Button isDisabled={busy} onClick={() => reload()}>Back to suggestions</Button>
      </ButtonGroup>
    </Stack>;
  }

  // ─────────────── preview ───────────────
  if (mode.kind === 'preview') {
    const { preview } = mode;
    const n = preview.applyCount;
    // After a refused apply (page changed, expired preview…) this preview is out of date: only "Preview again" makes sense.
    const outdated = !!error && error.error !== 'BRIDGE_ERROR';
    return <Stack space="space.200">
      {header}
      <Heading size="medium">{n === 0 ? 'Nothing can be applied' : `Preview ${n === 1 ? 'the change' : `${n} changes`}`}</Heading>
      <Text>{n === 0 ? 'The page changed under these suggestions. Go back to reject them or choose the place again.' : 'This is exactly what will be written. Nothing else on the page changes.'}</Text>
      {error ? <ErrorBox error={error} /> : null}
      {preview.items.map((item) => <Box key={item.id} xcss={card}><Stack space="space.150">
        {/* Lozenge on its own row: beside a long agent author line it was squeezed to "Re…" (seen live 13 Dec). */}
        <Inline space="space.100" alignBlock="center">{outdated ? <Lozenge appearance="moved">Out of date</Lozenge> : <VerdictLozenge item={item} />}</Inline>
        <AuthorLine item={item} now={now} />
        {item.verdict === 'APPLY' && item.preview ? <Diff preview={item.preview} /> : <><ChangeLine change={changeOf(item)} /><Text>Will be skipped: {item.verdictMessage ?? item.verdictLabel}</Text></>}
      </Stack></Box>)}
      {busy ? <Loading label={busyLabel} /> : null}
      <ButtonGroup>
        {preview.token && n > 0 && !outdated ? <Button appearance="primary" isDisabled={busy} onClick={() => apply(mode)}>{error?.error === 'BRIDGE_ERROR' ? 'Retry apply' : `Apply ${n === 1 ? 'change' : `${n} changes`} as you`}</Button> : null}
        {error ? <Button appearance={outdated ? 'primary' : 'default'} isDisabled={busy} onClick={() => showPreview(mode.ids)}>Preview again</Button> : null}
        <Button isDisabled={busy} onClick={() => reload()}>Back</Button>
      </ButtonGroup>
    </Stack>;
  }

  // ─────────────── list ───────────────
  const card$ = (item: SuggestionView) => {
    const canDecide = queue.canReview && item.state === 'PENDING';
    const isReady = canDecide && item.verdict === 'APPLY';
    return <Box key={item.id} xcss={card}><Stack space="space.150">
      <Inline spread="space-between" alignBlock="center">
        <Inline space="space.100" alignBlock="center" shouldWrap>
          <VerdictLozenge item={item} />
          {item.anchorState === 'UNANCHORED' ? <Lozenge>Not highlighted</Lozenge> : null}
          {item.isMine ? <Lozenge appearance="new">Yours</Lozenge> : null}
        </Inline>
        {isReady && ready.length > 1 ? <Checkbox
          label="Select"
          isChecked={selected.includes(item.id)}
          isDisabled={busy || (selected.length >= BATCH_MAX && !selected.includes(item.id))}
          onChange={() => setSelected((ids) => (ids.includes(item.id) ? ids.filter((x) => x !== item.id) : ids.length < BATCH_MAX ? [...ids, item.id] : ids))}
        /> : null}
      </Inline>
      <ChangeLine change={changeOf(item)} />
      {item.copy ? <Text size="small" color="color.text.subtle">{`Copy ${item.copy.n} of ${item.copy.of} of this text on the page (when suggested)`}</Text> : null}
      <AuthorLine item={item} now={now} />
      <Text><Strong>Reason:</Strong> {item.reason}</Text>
      {item.evidenceUrl && /^https?:\/\//i.test(item.evidenceUrl) ? <Text><Strong>Evidence:</Strong> <Link href={item.evidenceUrl} openNewTab>{item.evidenceHost ?? 'link'} ↗</Link></Text> : null}
      {item.verdict !== 'APPLY' && item.verdictMessage ? <SectionMessage appearance={item.verdict === 'AMBIGUOUS' || item.canReanchor ? 'warning' : 'error'}>
        <Text>{item.verdictMessage}</Text>
        {item.currentText !== undefined ? <Text>Now on the page: “{item.currentText || '(nothing)'}”. To apply it by hand, the suggested text is: “{item.replacement}”.</Text> : null}
        {item.canReanchor ? <Text>{item.isMine || queue.canReview ? 'Choose the right place to keep it.' : 'The author or a page editor can choose the right place.'}</Text> : null}
      </SectionMessage> : null}
      {item.highlightHidden ? <SectionMessage appearance="information">
        <Text>{`Its highlight was resolved in Confluence, so it doesn’t show on the page. The suggestion is still pending.${item.isMine || queue.canReview ? '' : ' The author or a page editor can show it again.'}`}</Text>
      </SectionMessage> : null}
      {places?.id === item.id ? <PlacePicker
        title={places.kind === 'reanchor' ? 'Where should this suggestion apply?' : 'Which place should be reverted?'}
        places={places.places}
        busy={busy}
        confirmLabel={places.kind === 'reanchor' ? 'Use this place' : 'Suggest revert here'}
        onCancel={() => setPlaces(undefined)}
        onConfirm={(occ) => placeAction(places.kind, item.id, occ, places.places.pageVersion)}
      /> : null}
      {rejecting?.length === 1 && rejecting[0] === item.id ? rejectForm([item.id]) : null}
      {feedbackFor(item.id)}
      <ButtonGroup>
        {isReady ? <Button appearance="primary" isDisabled={busy} onClick={() => showPreview([item.id])}>Preview &amp; accept</Button> : null}
        {item.canReanchor && (item.isMine || queue.canReview) && places?.id !== item.id ? <Button isDisabled={busy} onClick={() => placeAction('reanchor', item.id)}>Choose the place</Button> : null}
        {item.highlightHidden && (item.isMine || queue.canReview) ? <Button isDisabled={busy} onClick={() => showHighlightNow(item.id)}>Show highlight again</Button> : null}
        {canDecide && !rejecting ? <Button isDisabled={busy} onClick={() => { setRejecting([item.id]); setNote(''); }}>Reject</Button> : null}
        {item.isMine && item.state === 'PENDING' ? <Button appearance="subtle" isDisabled={busy} onClick={() => withdrawNow(item.id)}>Withdraw</Button> : null}
      </ButtonGroup>
    </Stack></Box>;
  };

  function feedbackFor(id: string) {
    if (cardFeedback?.id !== id) return null;
    if (cardFeedback.error) return <ErrorBox error={cardFeedback.error} />;
    return cardFeedback.notice ? <SectionMessage appearance="success"><Text>{cardFeedback.notice}</Text></SectionMessage> : null;
  }

  function rejectForm(ids: string[]) {
    return <Stack space="space.100">
      <Label labelFor="reject-note">{ids.length === 1 ? 'Rejection note (optional, shown to the author)' : `Note for all ${ids.length} (optional, shown to the authors)`}</Label>
      {/* Uncontrolled: the form mounts empty each time it opens. With value={note}, keys typed faster than the bridge
          round trip were overwritten (30 ms/key kept only the last character, seen live 14 Dec). */}
      <TextArea id="reject-note" defaultValue={note} maxLength={500} isDisabled={busy} onChange={(e) => setNote(e.target.value)} />
      {note.length > 450 ? <Text size="small">{500 - note.length} characters left</Text> : null}
      <ButtonGroup>
        <Button appearance="danger" isDisabled={busy || note.length > 500} onClick={() => rejectNow(ids)}>{ids.length === 1 ? 'Confirm rejection' : `Reject ${ids.length}`}</Button>
        <Button isDisabled={busy} onClick={() => setRejecting(undefined)}>Cancel</Button>
      </ButtonGroup>
    </Stack>;
  }

  const recentCard = (item: SuggestionView) => <Box key={item.id} xcss={card}><Stack space="space.100">
    <Inline space="space.100" alignBlock="center" shouldWrap>
      <VerdictLozenge item={item} />
      {item.decidedBy ? <><Text size="small">by</Text><User accountId={item.decidedBy} /></> : null}
      <Text size="small" color="color.text.subtlest">· {ago(item.decidedAt, now)}{item.appliedVersion ? ` · version ${item.appliedVersion}` : ''}</Text>
    </Inline>
    {item.quote || item.replacement ? <ChangeLine change={changeOf(item)} /> : <Text size="small">Text removed by the retention policy.</Text>}
    {item.decisionNote ? <Text><Strong>Note:</Strong> {item.decisionNote}</Text> : null}
    {feedbackFor(item.id)}
    {places?.id === item.id ? <PlacePicker title="Which place should be reverted?" places={places.places} busy={busy} confirmLabel="Suggest revert here" onCancel={() => setPlaces(undefined)} onConfirm={(occ) => placeAction('revert', item.id, occ, places.places.pageVersion)} /> : null}
    {item.canRevert && places?.id !== item.id ? <ButtonGroup><Button appearance="subtle" isDisabled={busy} onClick={() => placeAction('revert', item.id)}>Suggest a revert</Button></ButtonGroup> : null}
  </Stack></Box>;

  return <Stack space="space.200">
    {header}
    {notice ? <SectionMessage appearance="success"><Text>{notice}</Text></SectionMessage> : null}
    {error ? <ErrorBox error={error} /> : null}
    {busy ? <Loading label={busyLabel} /> : null}
    <Tabs id="emend-queue">
      <TabList>
        <Tab>{`Pending (${queue.pendingTotal})`}</Tab>
        <Tab>{`Recent decisions (${queue.recent.length})`}</Tab>
      </TabList>
      <TabPanel>
        <Box paddingBlockStart="space.200"><Stack space="space.200">
          {!queue.canReview ? <SectionMessage appearance="information"><Text>{queue.reviewNote ?? NOT_REVIEWER} You can still read every suggestion and withdraw your own.</Text></SectionMessage> : null}
          {pending.length === 0 ? <EmptyState header="No pending suggestions" description={EMPTY_QUEUE} /> : null}
          {queue.canReview && ready.length > 1 ? <Inline space="space.100" alignBlock="center" shouldWrap>
            <Button appearance="primary" isDisabled={busy || !selected.length} onClick={() => showPreview(selected)}>{`Preview & accept selected (${selected.length})`}</Button>
            <Button appearance="subtle" isDisabled={busy} onClick={() => setSelected(ready.slice(0, BATCH_MAX).map((i) => i.id))}>{`Select all ready (${Math.min(ready.length, BATCH_MAX)})`}</Button>
            {selected.length ? <Button appearance="subtle" isDisabled={busy} onClick={() => setSelected([])}>Clear</Button> : null}
          </Inline> : null}
          {queue.canReview && stale.length > 0 ? <SectionMessage appearance="warning" title={`${stale.length} can’t be applied any more`}>
            <Text>The page changed under {stale.length === 1 ? 'it' : 'them'}, or the text can’t be edited safely. Fix the place where offered, or reject.</Text>
            {rejecting && rejecting.length > 1 ? rejectForm(rejecting) : <Button isDisabled={busy || !!rejecting} onClick={() => { setRejecting(stale.slice(0, BATCH_MAX).map((i) => i.id)); setNote(''); }}>{`Reject all ${Math.min(stale.length, BATCH_MAX)}`}</Button>}
          </SectionMessage> : null}
          {pending.map(card$)}
          <ButtonGroup>
            {queue.nextCursor ? <Button isDisabled={busy} onClick={() => run(() => fetchQueue({ cursor: queue.nextCursor }))}>Load more</Button> : null}
            <Button appearance="subtle" isDisabled={busy} onClick={() => reload()}>Refresh</Button>
          </ButtonGroup>
        </Stack></Box>
      </TabPanel>
      <TabPanel>
        <Box paddingBlockStart="space.200"><Stack space="space.200">
          {queue.recent.length === 0 ? <EmptyState header="No decisions yet" description="Accepted, rejected and withdrawn suggestions on this page appear here." /> : null}
          {queue.recent.length ? <Text size="small">Undo an accepted change with “Suggest a revert”: it becomes a new suggestion that someone reviews, so later edits are never lost.</Text> : null}
          {queue.recent.map(recentCard)}
        </Stack></Box>
      </TabPanel>
    </Tabs>
  </Stack>;
}

// The byline module supplies the modal container; preview and result stay in that same surface.
ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
