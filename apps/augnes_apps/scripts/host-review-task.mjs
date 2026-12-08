import {fileURLToPath} from 'node:url';
import {prepareProjectReview} from '../../web_planning/src/evidence-review-contract.mjs';
import {preparePalmerEvidence, serializePalmerHostReview} from '../../web_planning/src/palmer-host-review.mjs';
import {prepareHostPacket, sameHostReviewBinding} from '../../web_planning/src/palmer-host-exchange.mjs';
import {supportedReviewHost} from '../../web_planning/src/palmer-review-basis.mjs';
import {readReviewFile} from './host-review-input.mjs';
import {planningDraft} from './planning-notes.mjs';
import {digest, openFileTaskBytes, validWebId} from './web-file-client.mjs';

const csvPath = fileURLToPath(new URL('../../web_planning/src/agentic-review-data.csv.txt', import.meta.url));
const fingerprint = /^sha256:[a-f0-9]{64}$/;
const messages = {
  invalid_setup: 'Choose the owner task setup for the configured private Web origin.',
  setup_changed: 'The selected setup changed. Reopen the intended private task.',
  invalid_host: 'Choose a supported host for this review.',
  invalid_binding: 'Use the complete binding prepared for this task and host.',
  refresh_required: 'The bound revision changed. Prepare and review the current evidence before a new submission.',
  invalid_claims: 'Return both measured judgments with their required evidence IDs.',
  evidence_unavailable: 'The packaged Palmer source or its review method could not be verified.',
  file_selection_conflict: 'The selected work already has this filename or has reached its file limit.',
  private_task_unavailable: 'The selected private task could not be read with the current Web connection.',
  save_refused: 'The selected private work refused this file save.',
  save_unconfirmed: 'The save could not be confirmed. Retry the identical binding and judgments to check it.',
};

export class HostReviewError extends Error {
  constructor(code) {
    const safe = Object.hasOwn(messages, code) ? code : 'private_task_unavailable';
    super(messages[safe]);
    this.name = 'HostReviewError';
    this.code = safe;
  }
}

function exact(value, fields) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).length === fields.length && fields.every(field => Object.hasOwn(value, field));
}
function validVersion(n) { return Number.isSafeInteger(n) && n > 0 && n < Number.MAX_SAFE_INTEGER; }

async function readSetup(path, pinned) {
  let bytes;
  try { bytes = await readReviewFile(path, 4096); }
  catch { throw new HostReviewError(pinned ? 'setup_changed' : 'invalid_setup'); }
  const setupDigest = digest(bytes);
  if (pinned && pinned !== setupDigest) throw new HostReviewError('setup_changed');
  try {
    const setup = JSON.parse(new TextDecoder('utf-8', {fatal:true}).decode(bytes));
    if (!exact(setup, ['format','origin','workspace_id','project_id','work_id']) || setup.format !== 'augnes_web_file_task.v1'
      || ![setup.workspace_id,setup.project_id,setup.work_id].every(validWebId)
      || typeof setup.origin !== 'string' || setup.origin !== process.env.AUGNES_WEB_ORIGIN) throw new Error();
    const url = new URL(setup.origin);
    if (url.origin !== setup.origin || !(url.protocol === 'https:' || (url.protocol === 'http:' && url.hostname === '127.0.0.1')))
      throw new Error();
    return {setup, bytes, setupDigest};
  } catch { throw new HostReviewError('invalid_setup'); }
}

async function evidencePacket(target, host) {
  try {
    const evidence = await preparePalmerEvidence(await readReviewFile(csvPath, 64 * 1024));
    return await prepareHostPacket(target, host, evidence);
  } catch { throw new HostReviewError('evidence_unavailable'); }
}

async function currentHead(task, setup) {
  let head;
  try { head = await task.planning.current(); }
  catch { throw new HostReviewError('private_task_unavailable'); }
  if (!head || ['workspace_id','project_id','work_id'].some(key => head[key] !== setup[key])
    || !validVersion(head.revision) || !fingerprint.test(head.fingerprint)) throw new HostReviewError('private_task_unavailable');
  return head;
}

async function confirmedFile(task, binding, file, bytes) {
  const retained = await task.getSavedFile(binding.revision + 1, file.name, {parentFingerprint:binding.fingerprint, file});
  if (!retained) return null;
  if (!retained.bytes.equals(bytes)) throw new HostReviewError('save_unconfirmed');
  return {outcome:'saved', revision:retained.revision.revision, fingerprint:retained.revision.fingerprint, file:retained.file};
}

export async function openHostReviewTask(setupPath, host, expectedSetupDigest) {
  if (!supportedReviewHost(host)) throw new HostReviewError('invalid_host');
  if (expectedSetupDigest !== undefined && (typeof expectedSetupDigest !== 'string' || !fingerprint.test(expectedSetupDigest))) throw new HostReviewError('invalid_setup');
  const {setup, setupDigest} = await readSetup(setupPath, expectedSetupDigest);
  const {origin, workspace_id, project_id, work_id} = setup;
  const target = {origin,workspace_id,project_id,work_id};

  // Every action checks its operator-selected file and starts an independent private session.
  async function connect() {
    const selected = await readSetup(setupPath, setupDigest);
    try { return await openFileTaskBytes(selected.bytes, setupDigest); }
    catch { throw new HostReviewError('private_task_unavailable'); }
  }
  async function prepare() {
    const head = await currentHead(await connect(), setup);
    return evidencePacket({...target, revision:head.revision, fingerprint:head.fingerprint}, host);
  }
  async function submit(input) {
    if (!exact(input, ['binding','claims']) || !exact(input.binding, ['revision','fingerprint','challenge']))
      throw new HostReviewError('invalid_binding');
    const {claims} = input, binding = {...input.binding};
    if (!validVersion(binding.revision) || typeof binding.fingerprint !== 'string' || !fingerprint.test(binding.fingerprint))
      throw new HostReviewError('invalid_binding');
    const expected = {revision:binding.revision, fingerprint:binding.fingerprint};
    const packet = await evidencePacket({...target,...expected}, host);
    if (!sameHostReviewBinding(binding, packet.binding)) throw new HostReviewError('invalid_binding');
    let raw;
    try { raw = Buffer.from(serializePalmerHostReview(packet.evidence, host, claims)); }
    catch { throw new HostReviewError('invalid_claims'); }
    const basis = {workspace_id, project_id, work_id, ...expected};
    const attachment = await prepareProjectReview(raw, basis).catch(() => { throw new HostReviewError('invalid_claims'); });
    const bytes = Buffer.from(attachment.text);
    const file = {name:attachment.name, role:'source', bytes:bytes.length, digest:digest(bytes)};
    const task = await connect();
    const head = await currentHead(task, setup);
    if (head.revision !== expected.revision || head.fingerprint !== expected.fingerprint) {
      if (head.revision > expected.revision) {
        let prior;
        try { prior = await confirmedFile(task, binding, file, bytes); }
        catch { throw new HostReviewError('save_unconfirmed'); }
        if (prior) return prior;
      }
      throw new HostReviewError('refresh_required');
    }

    let draft;
    try { draft = planningDraft(head); }
    catch { throw new HostReviewError('private_task_unavailable'); }
    if (draft.files.length >= 8 || draft.files.some(entry => entry.name === file.name)) throw new HostReviewError('file_selection_conflict');
    draft.files.push({name:file.name, role:file.role, data:bytes.toString('base64')});
    let saving = false, acknowledged, failure;
    try {
      const pending = await task.planning.prepare(expected, draft);
      if (typeof pending?.ticket !== 'string' || !pending.ticket) throw new HostReviewError('private_task_unavailable');
      saving = true;
      const result = await task.planning.save(pending);
      if (result?.outcome !== 'saved' || result.saved?.work_id !== work_id || result.saved.revision !== expected.revision + 1
        || result.saved.predecessor !== expected.fingerprint || !fingerprint.test(result.saved.fingerprint)) throw new HostReviewError('save_unconfirmed');
      acknowledged = result.saved.fingerprint;
    } catch (error) { failure = error; }

    // A concurrent or unacknowledged save is only confirmed by its exact successor and original bytes.
    // This branch never issues a second write or moves the review to a newer head.
    try {
      const receipt = await confirmedFile(task, binding, file, bytes);
      if (acknowledged && receipt?.fingerprint !== acknowledged) throw new HostReviewError('save_unconfirmed');
      if (receipt) return receipt;
    } catch { throw new HostReviewError(saving ? 'save_unconfirmed' : 'private_task_unavailable'); }
    if (failure?.status === 409 && ['refresh_required','conflict'].includes(failure.message)) throw new HostReviewError('refresh_required');
    if ([400,409,413,422].includes(failure?.status)) throw new HostReviewError('save_refused');
    if ([401,403,404].includes(failure?.status)) throw new HostReviewError('private_task_unavailable');
    throw new HostReviewError(saving ? 'save_unconfirmed' : 'private_task_unavailable');
  }
  return Object.freeze({setupDigest, prepare, submit});
}
