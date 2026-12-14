// Composer (confluence:contextMenu "Suggest edit"): finds the selected text on the published page, asks which copy when
// it appears more than once, and saves a suggestion with a reason and optional evidence link. It never edits the page.
import React, { useEffect, useRef, useState } from 'react';
import ForgeReconciler, { Box, Button, ButtonGroup, Heading, Label, Modal, ModalBody, ModalHeader, ModalTitle, ModalTransition, RadioGroup, SectionMessage, Stack, Text, TextArea, Textfield, useProductContext, xcss } from '@forge/react';
import { router, view as bridgeView } from '@forge/bridge';
import type { ComposerView } from '../../service/create';
import { SAVED_ANCHORED, SAVED_UNANCHORED, UNSUPPORTED_COPY } from '../../shared/copy';
import { APP_NAME } from '../../shared/brand';
import { wordDiff } from '../../shared/diff';
import { placeLabel } from '../../shared/place';
import { FLAGS } from '../../shared/flags';
import { validateReplacement, validateReason, validateEvidenceUrl } from '../../shared/validate';
import { call, uuid, type Failure } from '../api';
import { ErrorBox, Loading } from '../components/Feedback';
import { ChangeLine } from '../components/Diff';

/** Load failures worth retrying as they are; the rest need a different selection or page. */
const RETRYABLE = new Set(['BRIDGE_ERROR', 'UPSTREAM_ERROR', 'RATE_LIMITED', 'INTERNAL']);

function close() { void bridgeView.close(); }

const quoteBox = xcss({ backgroundColor: 'color.background.neutral.subtle', padding: 'space.100', borderRadius: 'border.radius', maxHeight: '72px', overflowY: 'auto' });

function App() {
  const context = useProductContext();
  const selectedText = typeof context?.extension.selectedText === 'string' ? context.extension.selectedText : '';
  const [view, setView] = useState<ComposerView>();
  const [error, setError] = useState<Failure>();
  const [occurrence, setOccurrence] = useState<number>();
  const [replacement, setReplacement] = useState('');
  const [reason, setReason] = useState('');
  const [evidenceUrl, setEvidenceUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [forcePicker, setForcePicker] = useState(false);
  const [retry, setRetry] = useState(0);
  const [saved, setSaved] = useState<string>();
  const [showEvidence, setShowEvidence] = useState(false);
  const [clientRequestId] = useState(uuid);
  const lock = useRef(false);
  useEffect(() => {
    if (!context) return;
    let active = true;
    setView(undefined);
    setError(undefined);
    void call('composer.init', { selectedText }).then((r) => {
      if (!active) return;
      if (r.ok) {
        setView(r);
        setOccurrence(r.occurrences.length === 1 ? r.occurrences[0]?.index : undefined);
        // Start from the selected text: most edits change a word or two.
        setReplacement((cur) => cur || r.quote);
      } else setError(r);
    });
    return () => { active = false; };
  }, [!!context, selectedText, retry]);

  const replacementError = view && replacement === view.quote ? 'Change the text first.' : replacement ? validateReplacement(replacement).error : undefined;
  const reasonError = reason ? validateReason(reason).error : undefined;
  const evidenceError = evidenceUrl ? validateEvidenceUrl(evidenceUrl).error : undefined;
  const valid = !!view && !validateReplacement(replacement).error && replacement !== view.quote && !!reason.trim() && !validateReason(reason).error && !evidenceError && occurrence !== undefined && view.occurrences.some((o) => o.index === occurrence && !o.unsupported);

  async function submit() {
    if (!view || !valid || lock.current) return;
    lock.current = true; setBusy(true); setError(undefined);
    const r = await call('suggestion.create', { quote: view.quote, occurrence, pageVersion: view.pageVersion, replacement, reason, evidenceUrl, clientRequestId });
    if (r.ok) setSaved(r.anchorState === 'UNANCHORED' ? SAVED_UNANCHORED : SAVED_ANCHORED);
    else {
      setError(r);
      if (r.error === 'CONFLICT' || r.error === 'AMBIGUOUS') {
        setOccurrence(undefined);
        setForcePicker(true);
        // Candidate responses omit pageVersion and unsupported flags; refresh both before resubmitting.
        const fresh = await call('composer.init', { selectedText: view.quote });
        if (fresh.ok) setView(fresh);
        else { setView(undefined); setError(fresh); }
      }
    }
    setBusy(false); lock.current = false;
  }

  if (saved) {
    return frame(<Stack space="space.200">
      <SectionMessage appearance={saved === SAVED_ANCHORED ? 'success' : 'information'}><Text>{saved}</Text></SectionMessage>
      <Text>A page editor reviews it from “{APP_NAME}” at the top of the page. You can withdraw it there until it’s decided.</Text>
      {/* Reload: Confluence's live view can show the newly highlighted paragraph twice until the page is reloaded. */}
      <Button appearance="primary" onClick={() => { void router.reload(); close(); }}>Done</Button>
    </Stack>);
  }

  const diff = view && replacement !== view.quote ? wordDiff(view.quote, replacement) : undefined;
  return frame(<Stack space="space.150">
    {FLAGS.composerModal ? null : <Heading size="small">Suggest an edit</Heading>}
    <Text size="small" color="color.text.subtle">A page editor reviews it before the page changes.</Text>
    <Box xcss={quoteBox}><Text>{view?.quote ?? selectedText}</Text></Box>
    {error ? <ErrorBox error={error} /> : null}
    {!view && error ? <ButtonGroup>
      {RETRYABLE.has(error.error) ? <Button isDisabled={busy} onClick={() => setRetry((n) => n + 1)}>Try again</Button> : null}
      <Button appearance={RETRYABLE.has(error.error) ? 'subtle' : 'primary'} onClick={close}>Close</Button>
    </ButtonGroup> : null}
    {!view && !error ? <Loading label="Finding the selected text on the page…" /> : null}
    {view ? <>
      {(view.occurrences.length > 1 || forcePicker) ? <Stack space="space.100">
        <Label id="occurrence-label" labelFor="occurrence">This text appears {view.occurrences.length} times. Which one?</Label>
        <RadioGroup name="occurrence" aria-labelledby="occurrence-label" value={occurrence === undefined ? null : String(occurrence)} options={view.occurrences.map((o) => ({ name: 'occurrence', value: String(o.index), label: placeLabel(o, o.unsupported ? UNSUPPORTED_COPY[o.unsupported] : undefined), isDisabled: !!o.unsupported || busy }))} onChange={(e) => setOccurrence(Number(e.target.value))} />
      </Stack> : null}
      {error?.fields?.occurrence ? <Text color="color.text.danger">{error.fields.occurrence}</Text> : null}
      {error?.fields?.quote ? <Text color="color.text.danger">{error.fields.quote}</Text> : null}
      <Label labelFor="replacement">Replace with (required)</Label>
      {/* Inputs are uncontrolled (defaultValue + onChange): with value={…}, keys typed faster than the bridge round trip
          were overwritten (same race as the queue's rejection note, 14 Dec). defaultValue restores the text if the form
          remounts, e.g. after a failed refresh and "Try again"; it also shows the selected text the replacement starts from. */}
      <Textfield id="replacement" defaultValue={replacement} isRequired maxLength={2000} isDisabled={busy} isInvalid={!!(error?.fields?.replacement || (replacementError && replacement !== view.quote))} onChange={(e) => setReplacement(e.target.value)} />
      {error?.fields?.replacement ? <Text color="color.text.danger">{error.fields.replacement}</Text> : replacementError && replacement !== view.quote ? <Text color="color.text.danger">{replacementError}</Text> : null}
      {diff ? <Stack space="space.050"><Text size="small" color="color.text.subtle">Change</Text><ChangeLine change={{ contextBefore: diff.before, removed: diff.removed, inserted: diff.inserted, contextAfter: diff.after }} /></Stack> : null}
      <Label labelFor="reason">Reason (required)</Label>
      <TextArea id="reason" defaultValue={reason} isRequired maxLength={500} minimumRows={2} resize="vertical" isDisabled={busy} isInvalid={!!(error?.fields?.reason || reasonError)} placeholder="Why is this change needed?" onChange={(e) => setReason(e.target.value)} />
      {error?.fields?.reason ? <Text color="color.text.danger">{error.fields.reason}</Text> : reasonError ? <Text color="color.text.danger">{reasonError}</Text> : null}
      {showEvidence || evidenceUrl || error?.fields?.evidenceUrl ? <>
        <Label labelFor="evidence">Evidence link (optional)</Label>
        <Textfield id="evidence" defaultValue={evidenceUrl} maxLength={2048} isDisabled={busy} isInvalid={!!(error?.fields?.evidenceUrl || evidenceError)} placeholder="https://… ticket, pull request or decision page" onChange={(e) => setEvidenceUrl(e.target.value)} />
        {error?.fields?.evidenceUrl ? <Text color="color.text.danger">{error.fields.evidenceUrl}</Text> : evidenceError ? <Text color="color.text.danger">{evidenceError}</Text> : null}
      </> : null}
      {busy ? <Loading label="Saving suggestion…" /> : null}
      <ButtonGroup>
        <Button type="button" appearance="primary" isDisabled={!valid || busy} onClick={submit}>Suggest edit</Button>
        {showEvidence || evidenceUrl ? null : <Button type="button" appearance="subtle" isDisabled={busy} onClick={() => setShowEvidence(true)}>Add evidence link</Button>}
        <Button type="button" appearance="subtle" isDisabled={busy} onClick={close}>Cancel</Button>
      </ButtonGroup>
    </> : null}
  </Stack>);
}

/** The composer either fills the context-menu popup or, with FLAGS.composerModal, opens as a modal so Confluence's sidebar can't cover it. */
function frame(content: React.ReactElement) {
  if (!FLAGS.composerModal) return content;
  return <ModalTransition><Modal onClose={close}>
    <ModalHeader><ModalTitle>Suggest an edit</ModalTitle></ModalHeader>
    <ModalBody>{content}</ModalBody>
  </Modal></ModalTransition>;
}
ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
