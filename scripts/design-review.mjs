// Read one deliberately selected Native export and MP4. Never open a live
// workspace or write a project. stdout contains only the question or a proposed note.
import {createHash} from 'node:crypto';
import {constants} from 'node:fs';
import {open} from 'node:fs/promises';
import {basename} from 'node:path';
import {prepareDesignReview,assessDesignReview} from '../apps/web_planning/src/design-review.mjs';
import {parseAndValidatePortableProjectV01,MAX_PORTABLE_PROJECT_BYTES_V01} from '../lib/vnext/portability/portable-project.ts';
import {readSelectedWorkSources} from '../lib/intake/selected-work-source-comparison.ts';
import {readReviewFile} from '../apps/augnes_apps/scripts/host-review-input.mjs';

async function selectedBytes(path,limit){
  const file=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
  try{
    const stat=await file.stat();
    if(!stat.isFile()||stat.size<1||stat.size>limit)throw Error('input_size');
    const bytes=Buffer.alloc(stat.size+1);
    let used=0;
    while(used<bytes.length){
      const {bytesRead}=await file.read(bytes,used,bytes.length-used);
      if(!bytesRead)break;
      used+=bytesRead;
    }
    if(used!==stat.size)throw Error('input_changed');
    return bytes.subarray(0,used);
  }finally{await file.close();}
}

async function review([action,projectPath,packetId,clipPath,resultPath,...rest]){
  if(!projectPath||!packetId||!clipPath||rest.length||
    !(action==='prepare'&&!resultPath||action==='assess'&&resultPath))throw Error('usage');
  const project=parseAndValidatePortableProjectV01(await selectedBytes(projectPath,MAX_PORTABLE_PROJECT_BYTES_V01));
  const record=project.records.find(row=>row.record_kind==='task_context_packet'&&row.record_id===packetId);
  if(!record)throw Error('select_packet');
  const packet=record.payload;
  const number=/^work-definition-revision:([0-9]+):/.exec(packet.work_ref.external_id);
  if(!number||packet.packet_id!==packetId||packet.integrity.fingerprint!==record.fingerprint)throw Error('select_revision');
  const revision=Number(number[1])+1;
  const bytes=await selectedBytes(clipPath,262144);
  const sha=createHash('sha256').update(bytes).digest('hex');
  const file={name:basename(clipPath),bytes:bytes.length,digest:'sha256:'+sha};
  if(!readSelectedWorkSources(packet).some(entry=>entry.compatibility_source_ref?.external_id===file.name+' · SHA-256 '+sha))
    throw Error('source_mismatch');
  const request=await prepareDesignReview({origin:'augnes-native',workspace_id:record.workspace_id,project_id:record.project_id,
    work_id:packetId,revision,fingerprint:record.fingerprint},file);
  if(!resultPath)return request;
  const result=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await readReviewFile(resultPath,4096)));
  return assessDesignReview(request,result,file,revision);
}

try{
  const value=await review(process.argv.slice(2));
  process.stdout.write(JSON.stringify(value,null,2)+'\n');
}catch(error){
  const messages={
    usage:'Use prepare PROJECT PACKET_ID MP4 or assess PROJECT PACKET_ID MP4 RESULT_JSON.',
    select_packet:'Choose a packet ID from this portable project.',
    select_revision:'Choose a recorded revision of the original work.',
    source_mismatch:'The selected note must identify the original filename and its SHA-256.',
    design_review_mismatch:'The recording or question differs from the selected revision.',
    invalid_design_review:'Check the returned observation and its timing.'
  };
  console.error(Object.hasOwn(messages,error.message)?messages[error.message]:'Check the selected project, recording and result files.');
  process.exitCode=1;
}
