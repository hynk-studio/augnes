// Both the Operator and the reviewer receive whole, already disclosed notes
// from their existing snapshot owners. Following a reference chooses one of
// those notes; it never opens a locator or resolves a different revision.
const binding = /^sha256:[a-f0-9]{64}$/u;
const identifier = /^(?:[A-Za-z0-9]+(?:[._/-][A-Za-z0-9]+)*|#[0-9]+)$/u;

export const sourceReferenceStepSchema = {
  type: "object", additionalProperties: false,
  required: ["from_source_binding", "reference", "to_source_binding"],
  properties: {
    from_source_binding: { type: "string", pattern: binding.source },
    reference: { type: "string", minLength: 1, maxLength: 64, allOf: [{ pattern: identifier.source }, { pattern: "[0-9]" }] },
    to_source_binding: { type: "string", pattern: binding.source },
  },
};

export function validSourceReferenceStep(step) {
  if (!step || typeof step !== "object" || Array.isArray(step) ||
      Object.keys(step).sort().join(",") !== "from_source_binding,reference,to_source_binding") return false;
  const { from_source_binding, reference, to_source_binding } = step;
  return typeof from_source_binding === "string" && binding.test(from_source_binding) &&
    typeof to_source_binding === "string" && binding.test(to_source_binding) && from_source_binding !== to_source_binding &&
    typeof reference === "string" && reference.length <= 64 && identifier.test(reference) && /[0-9]/u.test(reference);
}

export function sourceReferenceOccurrences(text) {
  // Case and internal punctuation are part of the number. A Korean particle
  // or sentence-final period can immediately follow it. RT46-A does not
  // contain the stand-alone reference RT46.
  return typeof text === "string" ? [...text.matchAll(/#?[A-Za-z0-9]+(?:[._/-][A-Za-z0-9]+)*/gu)] : [];
}

function containsReference(text, reference) {
  return sourceReferenceOccurrences(text).some(match => match[0] === reference);
}

function locatorContainsReference(locator, reference) {
  if (containsReference(locator, reference)) return true;
  // A public URL can identify the record by its final path component(s).
  // Keep the literal spelling and compare at a slash boundary.
  const url = URL.parse(locator);
  return (url?.protocol === "https:" || url?.protocol === "http:") &&
    url.pathname.replace(/\/+$/u, "").endsWith(`/${reference}`);
}

export function openSourceReference(sources, step) {
  if (!validSourceReferenceStep(step)) return null;
  const origin = sources.filter(source => source.source_binding === step.from_source_binding);
  const target = sources.filter(source => source.source_binding === step.to_source_binding);
  if (origin.length !== 1 || target.length !== 1 || !containsReference(origin[0].excerpt_text, step.reference)) return null;
  const note = target[0];
  if (containsReference(note.excerpt_text, step.reference) ||
      (note.source_locator_status === "included_export_safe" && locatorContainsReference(note.source_locator, step.reference))) return note;
  return null;
}
