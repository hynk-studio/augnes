// Read one deliberately selected Native export and MP4. Never open a live
// workspace or write a project. stdout contains only the question or a proposed note.
import {createHash} from 'node:crypto';
import {basename} from 'node:path';
import {prepareRecordingReview,assessRecordingReview} from '../apps/web_planning/src/recording-review.mjs';
import {parseAndValidatePortableProjectV01,MAX_PORTABLE_PROJECT_BYTES_V01} from '../lib/vnext/portability/portable-project.ts';
import {readSelectedWorkSources} from '../lib/intake/selected-work-source-comparison.ts';
import {readReviewFile,readReviewSource} from '../apps/augnes_apps/scripts/host-review-input.mjs';

const decode=bytes=>new TextDecoder('utf-8',{fatal:true}).decode(bytes);

async function review([action,projectPath,packetId,clipPath,questionPath,resultPath,...rest]){
  if(!projectPath||!packetId||!clipPath||!questionPath||rest.length||
    !(action==='prepare'&&!resultPath||action==='assess'&&resultPath))throw Error('usage');
  const project=parseAndValidatePortableProjectV01(await readReviewSource(projectPath,MAX_PORTABLE_PROJECT_BYTES_V01));
  const record=project.records.find(row=>row.record_kind==='task_context_packet'&&row.record_id===packetId);
  if(!record)throw Error('select_packet');
  const packet=record.payload;
  const number=/^work-definition-revision:([0-9]+):/.exec(packet.work_ref.external_id);
  if(!number||packet.packet_id!==packetId||packet.integrity.fingerprint!==record.fingerprint)throw Error('select_revision');
  const revision=Number(number[1])+1;
  const bytes=await readReviewSource(clipPath,262144);
  const sha=createHash('sha256').update(bytes).digest('hex');
  const file={name:basename(clipPath),bytes:bytes.length,digest:'sha256:'+sha};
  if(!readSelectedWorkSources(packet).some(entry=>entry.compatibility_source_ref?.external_id===file.name+' · SHA-256 '+sha))
    throw Error('source_mismatch');
  const question=questionPath==='-' ? undefined : decode(await readReviewFile(questionPath,1024)).trim();
  const request=await prepareRecordingReview({origin:'augnes-native',workspace_id:record.workspace_id,project_id:record.project_id,
    work_id:packetId,revision,fingerprint:record.fingerprint},file,question);
  if(!resultPath)return request;
  const result=JSON.parse(decode(await readReviewFile(resultPath,4096)));
  return assessRecordingReview(request,result,file,revision);
}

try{
  const value=await review(process.argv.slice(2));
  process.stdout.write(JSON.stringify(value,null,2)+'\n');
}catch(error){
  const messages={
    usage:'Use prepare PROJECT PACKET_ID MP4 QUESTION_TXT or assess PROJECT PACKET_ID MP4 QUESTION_TXT RESULT_JSON. Use - for the two study clips.',
    select_packet:'Choose a packet ID from this portable project.',
    select_revision:'Choose a recorded revision of the original work.',
    source_mismatch:'The selected note must identify the original filename and its SHA-256.',
    recording_review_mismatch:'The recording or question differs from the selected revision.',
    invalid_recording_review:'Check the question, returned observation and timing.'
  };
  console.error(Object.hasOwn(messages,error.message)?messages[error.message]:'Check the selected project, recording and result files.');
  process.exitCode=1;
}
