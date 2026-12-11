// Public surface of the pure engine: parse storage XHTML, find text, plan an edit, and prove (I-1) that nothing
// outside the edit changed. No Forge, network or file imports anywhere under src/engine (test/boundary/imports.test.ts).
export { plan, MAX_PAGE_BYTES, type PlanInput, type PlanItem, type PlanResult } from './plan';
export { findForComposer, buildAnchor, pageText, occurrenceInMarker, type OccurrenceView, type NewAnchor, type PageText } from './anchor';
export { analyze, locate, findOccurrences, type AnchorInput } from './locate';
export { normalizeText } from './normalize';
export { escapeText, escapeAttr } from './entities';
export { InvariantError, verifyUnrelatedPreserved } from './invariants';
export { TokenizeError } from './tokenize';
export { canonicalStorage, storageHash } from './canonical';
