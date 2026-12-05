export { plan, MAX_PAGE_BYTES, type PlanInput, type PlanItem, type PlanResult } from './plan';
export { findForComposer, buildAnchor, pageText, occurrenceInMarker, type OccurrenceView, type NewAnchor, type PageText } from './anchor';
export { analyze, locate, findOccurrences, type AnchorInput } from './locate';
export { normalizeText } from './normalize';
export { escapeText, escapeAttr } from './entities';
export { InvariantError, verifyUnrelatedPreserved } from './invariants';
export { TokenizeError } from './tokenize';
export { canonicalStorage, storageHash } from './canonical';
