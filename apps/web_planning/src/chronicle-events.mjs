const chronicleSame=(ref,r)=>ref&&r&&ref.work_id===r.work_id&&ref.revision===r.revision&&ref.fingerprint===r.fingerprint;
// Shared by the lazy browser module and the private Worker preview. Inputs
// come from validated histories. The caller supplies the same note parser
// used by the editor and shared work so this module has no DOM dependency.
function chronicleRef(r){
  return {workspace_id:r.workspace_id,project_id:r.project_id,work_id:r.work_id,revision:r.revision,fingerprint:r.fingerprint};
}
function chronicleWork(r){return r.project_id+'/'+r.work_id;}
function chronicleQuestion(event,note){
  return event.followUps.find(q=>q.ref.source_ref===note.source_ref);
}

function summaryFor(parse){
  return note=>parse(note)?.text??note.bounded_summary;
}
function chronicleEvents(chain,questionOccurrences,parse,summary=summaryFor(parse)){
  const appeared=new Set(),verified=new Set(questionOccurrences.map(pair=>pair.join('/')));
  const questions=new Map(),pins=new Map();
  let available=null,previousQuestions=[],previousBindings=new Map();
  return chain.map((r,i)=>{
    const exchange=r.exchange,use=r.return_use,review=r.return_reassessment;
    const judgment=review||use,update=r.continuation,prior=chain[i-1];
    // A carried comparison, inherited method or repeated observation is not
    // another judgment, another discovery or another participant's work.
    const comparison=chronicleSame(r.relations?.review?.target,prior)?r.relations.review:null;
    const origin=i===0?r.relations?.origin:null;
    const handoff=update?.handoff,request=r.contribution_request;
    const added=r.sources.filter(note=>!prior?.sources.some(old=>old.source_ref===note.source_ref));
    const fresh=added.filter(note=>{
      const material=r.relations?.materials.find(m=>m.source_ref===note.source_ref);
      return !appeared.has(note.source_ref)&&(!material||material.kind==='authored');
    });
    const statements=fresh.map(parse).filter(Boolean).sort((a,b)=>Number(a.detail)-Number(b.detail)||
      Number(!!b.basis)-Number(!!a.basis));
    const followUps=[],introduced=[];
    for(const [index,note] of r.sources.entries()){
      if(!verified.has(r.revision+'/'+index)){
        const carried=previousQuestions.find(q=>q.ref.source_ref===note.source_ref);
        if(carried)followUps.push(carried);
        continue;
      }
      const question={...JSON.parse(note.bounded_summary),ref:{work_id:r.work_id,revision:r.revision,
        fingerprint:r.fingerprint,source_ref:note.source_ref}};
      followUps.push(question);
      introduced.push(question);
      questions.set(r.revision+'/'+note.source_ref,question);
    }
    previousQuestions=followUps;
    for(const note of fresh)appeared.add(note.source_ref);
    if(!available||r.recorded_at>available)available=r.recorded_at;
    // Canonical sources are sorted by seal, not by the author's emphasis.
    // A correction co-saved with an unrelated decision has its own
    // subject. Describe decisions separately from the mixed save.
    const decisions=statements.filter(s=>!s.detail&&(s.kind==='Decision'||s.kind==='Review'));
    if(decisions.length)statements.sort((a,b)=>Number(decisions.includes(b))-Number(decisions.includes(a)));
    const main=statements[0];
    const subject=statements.filter(s=>!s.detail);
    const idea=fresh.find(s=>s.why_included==='New candidate');
    const correction=fresh.find(s=>s.why_included==='Changed assumption / user correction'&&s.trust_class==='user_declaration');
    const label=review?'Reassessment':use?'Return decision':comparison?'Comparison':
      exchange?.kind==='return'?'Return':exchange?'Request':request?'Contribution brief':
      handoff?'Handoff':update?'Continuation':origin?'Branch':introduced.length?'Follow-up question':
      main?.kind||(correction?'Correction':idea?'Working idea':i?'Revision':'Started');
    const title=judgment?.rationale||comparison?.rationale||exchange?.message||request?.brief||update?.report||
      introduced[0]?.question||subject.map(s=>s.text).join('\n')||main?.text||(correction&&summary(correction))||(idea&&summary(idea))||r.definition.goal;
    const decisionKind=decisions.length?(decisions.some(s=>s.kind!==decisions[0].kind)?'Decisions and reviews':decisions[0].kind):undefined;
    const decisionText=decisions.map(s=>[s.outcome,s.text].filter(Boolean).join(' · ')).join('\n');
    const lane=judgment||comparison||handoff?.kind==='decision'||label==='Decision'||decisions.length?2:exchange||request||update?1:0;
    const links=[],carried=[],bindings=new Map();
    function link(role,ref,project=r,detail={}){
      if(!ref)return;
      const target=project.project_id===r.project_id&&project.author_ref===r.author_ref&&ref.revision<r.revision&&
        chronicleSame(ref,chain[ref.revision-1])?ref.revision:null;
      links.push({role,ref:{project_id:project.project_id,work_id:ref.work_id,revision:ref.revision,
        fingerprint:ref.fingerprint},target,author:project.author_ref,note:ref.source_ref,...detail});
    }
    // Reuse the first event in this run of a native binding. Keep distinct
    // notes, files and roles separate, even on the same source revision.
    function bind(key,role,ref,detail){
      if(!ref)return;
      const id=JSON.stringify([role,key,ref.work_id,ref.revision,ref.fingerprint,ref.source_ref]);
      let via=previousBindings.get(id);
      if(via)carried.push(via);
      else{
        via={n:r.revision,index:links.length};
        link(role,ref,r,detail);
      }
      bindings.set(id,via);
    }
    if(exchange?.kind==='request')link('Request basis',prior);
    link('Original request',exchange?.basis);
    const original=use?.original&&{kind:'return',index:use.index,file:use.original.file};
    link('Returned work',use?.returned,r,{selection:original,output:use?.output});
    link('Original request',use?.request);
    link('Request basis',use?.request_basis);
    link('Source at review',use?.source_head);
    link('Prior review',review?.previous);
    link('Initial use',review?.use);
    const evidence=review?.evidence;
    link('Selected evidence',evidence?.ref,r,{selection:evidence?.file&&{kind:evidence.kind,index:evidence.index,file:evidence.file}});
    link('Evidence at review',review?.evidence.source_head);
    const retained=r.relations?.review;
    if(comparison||retained&&chronicleSame(retained.target,prior?.relations?.review?.target)){
      bind(retained.target.fingerprint,'Compared source',retained.source);
      bind(retained.source.fingerprint,'Compared target',retained.target);
    }
    bind(null,'Branch origin',r.relations?.origin?.source);
    for(const m of r.relations?.materials??[]){
      bind(m.source_ref,'Note '+m.kind,m.from);
    }
    for(const m of r.relations?.file_materials??[]){
      const renamed=original&&chronicleSame(m.from,use.returned)&&use.output?.name===m.file.name&&use.output.digest===m.file.digest;
      bind([m.file.name,m.file.digest],'File '+m.kind,m.from,renamed?{selection:original,output:m.file}:{file:m.file});
    }
    previousBindings=bindings;
    if(request?.workspace_id===r.workspace_id)link('Disclosed request',request?.request,request);
    const contribution=exchange?.contributor?.project;
    link('Returned from',contribution?.work,contribution);
    link('Candidate',handoff?.candidate);
    link('Acceptance',handoff?.acceptance);
    link('Decision · handoff',handoff?.decision);
    for(const q of introduced){
      if(q.previous&&questions.has(q.previous.revision+'/'+q.previous.source_ref))link('Previous question',q.previous);
      link('Question basis',q.basis,r,{note:q.source_ref??undefined});
    }
    // A later save that keeps or reselects an authored pin is not a new use.
    for(const note of r.sources){
      const material=r.relations?.materials.find(m=>m.source_ref===note.source_ref);
      const via=pins.get(note.source_ref);
      if(via&&(!material||material.kind==='authored'))carried.push(...via);
    }
    // Readers and the Worker exchange link indices. Append file
    // declarations after all legacy pins, including v6 trials.
    const tier=s=>s.file!==undefined?2:Number(s.version===6);
    for(const s of [...statements].sort((a,b)=>tier(a)-tier(b))){
      const kept=[];
      // A claimed output must resolve to an earlier file of the declaring
      // work. Never replace a missing output by another slot or its head.
      let destination;
      if(s.destination){
        const {revision,index,fingerprint}=s.destination;
        const saved=revision<r.revision&&chain[revision-1];
        const file=saved?.files?.[index];
        if(!file||saved.fingerprint!==fingerprint||saved.work_id!==r.work_id)continue;
        destination={ref:chronicleRef(saved),index,file};
      }
      for(const item of s.basis??(s.pin?[{pin:s.pin,file:s.file}]:[])){
        kept.push({n:r.revision,index:links.length});
        links.push({role:item.role==='Context only'?'Context only':s.kind,ref:{fingerprint:item.pin},declared:s.source_ref,target:null,
          basisRole:item.role,note:item.note,scope:item.scope,slot:item.file,destination});
      }
      if(kept.length)pins.set(s.source_ref,kept);
    }
    // Keep all older link indices. The request and the return each seal
    // their own selection order. Neither records which inputs were used.
    if(request?.files&&request.workspace_id===r.workspace_id&&request.files.length===r.files?.length){
      for(const [dest,{index,original}] of request.files.entries())
        link('Retained copy',request.request,request,{selection:{kind:'request',index,file:original.file},output:r.files[dest]});
    }
    if(exchange?.kind==='return'&&contribution?.indices&&contribution.indices.length===exchange.artifacts?.length){
      for(const [dest,index] of contribution.indices.entries()){
        const output=exchange.artifacts[dest].file;
        link('Returned file',contribution.work,contribution,{selection:{kind:'file',index,file:output},output,returnIndex:dest});
      }
    }
    const nextNote=added.find(n=>n.why_included==='Next check');
    // Keep the participant's own step separate from the disclosed conditions.
    const ownNext=request&&nextNote?.trust_class==='user_declaration'&&summary(nextNote);
    const next=judgment?.next_action||comparison?.next_question||exchange?.next_action||ownNext||request?.next_action||
      update?.next_action||(nextNote&&summary(nextNote));
    // A continuation binds the submitting sign-in to its report only.
    // It carries the prior source selection without claiming its voices.
    const attribution={author_ref:r.author_ref,successor:update?.principal_ref,successor_authentication:update?.authentication,
      return_contributor:exchange?.contributor?.principal_ref,material_contributor:use?.contributor?.principal_ref};
    return {r,n:r.revision,id:r.fingerprint,work:chronicleWork(r),available,label,lane,title,links,next,judgment,comparison,
      handoff,attribution,origin,added,statements,followUps,carried,decisionKind,decisionText};
  });
}

function chronicleFamily(role){
  if(['Branch origin','Compared source','Compared target','Joint task','Handoff','Acceptance','Candidate','Decision · handoff'].includes(role))return 'Work';
  if(['Disclosed request','Returned from','Retained copy','Returned file'].includes(role))return 'Contribution';
  return 'Evidence';
}
function chronicleFile(event,link){
  if(!link.file&&!link.selection)return;
  const match=(a,b)=>a&&a.name===b.name&&a.digest===b.digest&&a.role===b.role&&a.bytes===b.bytes;
  const selection=link.selection??{kind:'file',index:event.r.files?.findIndex(f=>match(f,link.file)),file:link.file};
  const {kind,index,file}=selection;
  const actual=kind==='file'?event.r.files?.[index]:(kind==='return'||kind==='request')&&event.r.exchange?.kind===kind?
    event.r.exchange.artifacts[index]?.file:null;
  // The exchange writer assigns “results” on return, regardless of the
  // source file’s role. Always present the original role at its own slot.
  if(link.role==='Returned file'&&kind==='file'&&actual&&file.role==='results')
    return match(actual,{...file,role:actual.role})?{kind,index,file:actual}:null;
  return match(actual,file)?selection:null;
}

export {chronicleSame,chronicleRef,chronicleWork,chronicleQuestion,chronicleEvents,chronicleFamily,chronicleFile};

// Match only after both records are admitted. Native locators bind the
// scope and, when present, the particular note or file. A declaration
// proves only that its author pinned this version, never that it is true.
export function chronicleEdge(from,to,link){
  if(!from||!to||!link||from.r.workspace_id!==to.r.workspace_id||from.id!==link.ref.fingerprint||
      from.work===to.work&&(from.n>=to.n||link.destination&&from.n>link.destination.ref.revision))return;
  // Statement pins bind an authored occurrence, never a carried copy,
  // another statement on the same save, or a text match.
  if(link.declared&&link.note&&!from.statements.some(s=>s.source_ref===link.note))return;
  // The revision seal binds the ordered manifest. A missing slot cannot
  // fall back to a different file, a name match or the entire revision.
  const ref=link.ref;
  let selection=chronicleFile(from,link);
  if(link.slot!==undefined){
    const file=from.r.files?.[link.slot];
    if(!file)return;
    selection={kind:'file',index:link.slot,file};
  }
  if(!link.declared&&(ref.project_id!==from.r.project_id||ref.work_id!==from.r.work_id||
      ref.revision!==from.n||link.author!==from.r.author_ref||
      link.note&&!from.r.sources.some(s=>s.source_ref===link.note)||selection===null))return;
  return {from,to,link,role:link.role,family:chronicleFamily(link.role),declared:link.declared,note:link.note,
    selection,output:link.output,clockConflict:from.r.recorded_at>to.r.recorded_at,
    prefixConflict:from.available>to.r.recorded_at,
    tied:from.work!==to.work&&from.r.recorded_at===to.r.recorded_at};
}

// A report check is about the report. A decision used as evidence
// in that check has not itself been reviewed.
export function chronicleReview(role,basis){
  if(['Revises','Replaces','Withdraws','Rebuts'].includes(basis))return true;
  if(role==='Assessment')return basis==='Forecast addressed';
  if(role==='Result check')return basis==='Report checked';
  return ['Correction','Withdrawal','Condition change','Objection','Verification','Review','Recheck','Prior review','Initial use'].includes(role);
}

// Attachment-free fields only. Neither the pin nor any other work's
// identity may escape before a separate authorized match.
function outlookFields(s){
  if(s?.version!==4&&s?.version!==5)return;
  const {reason,conditions,due,horizon,criterion,reconsider,confidence,probability,intervention,occurred_on,observed_at}=s;
  // A preview may not contain the target or its intervening history.
  // Describe intent only. Do not include raw pins or the expected head.
  const action=s.basis?.find(b=>['Revises','Replaces','Withdraws','Rebuts'].includes(b.role))?.role??s.action;
  return {version:s.version,voice:s.voice,actor:'unverified',action,
    change_reason:s.change?s.change.why??s.text:s.change_reason,
    reason,conditions,due,horizon,criterion,reconsider,confidence,probability,intervention,occurred_on,observed_at};
}

// Only declarations describe a trial. Access to a file, a similar goal,
// a return decision or a sign-in does not establish that anyone ran it.
function chronicleTrialReport(s){
  // Reprojecting an authorized preview has only the pin-free report.
  if(s?.kind==='Trial'&&s.trial)return s.trial;
  if(s?.version!==6)return;
  const {input,conditions,environment,limits,account,performer,actor,assistance,help,result,finding,checker,check}=s;
  return {material:s.basis[0].role,reported_outcome:s.outcome,input,conditions,environment,limits,account,performer,actor,assistance,help,
    result,finding,checker,check,identity:'unverified',independent_reproduction:'unverified'};
}

export function chronicleReference(edge,event){
  const source=edge.declared&&edge.note&&edge.from.statements.find(s=>s.source_ref===edge.note);
  return {family:edge.family,role:edge.role,ref:chronicleRef(event.r),event:event.label,
    recorded_at:event.r.recorded_at,available_at:event.available,source_recorded_later:edge.clockConflict||undefined,
    source_prefix_later:edge.prefixConflict||undefined,inter_work_order:edge.tied?'unknown_at_same_time':undefined,
    basis:edge.declared?'declared_pin':'saved_reference',note:edge.note,declaration:edge.declared,
    source_statement:source?{ref:chronicleRef(edge.from.r),statement:source.source_ref,
      kind:source.kind,source:source.source,text:source.text,outcome:source.outcome,outlook:outlookFields(source),trial:chronicleTrialReport(source)}:undefined,
    evidence_role:edge.link.basisRole,application:edge.link.scope,
    pin_scope:edge.declared?(edge.note?'statement':edge.link.slot!==undefined?'file':'whole_revision'):undefined,
    material:edge.selection,output:edge.output,declared_destination:edge.link.destination,
    required_notes:edge.note?edge.from.r.relations?.materials.find(m=>m.source_ref===edge.note)?.dependencies:undefined};
}

// The revision may contain several unrelated declarations. A response
// about this source is the linked statement, not the first note in the save.
export function chronicleResponse(edge){
  const {to,declared,role}=edge;
  const statement=to.statements.find(s=>s.source_ref===declared);
  const decision=['Initial use','Prior review','Returned work','Decision · handoff'].includes(role)?
    to.judgment?.decision??to.handoff?.outcome:null;
  return {...chronicleReference(edge,to),source:statement?.source,statement:statement?.text,open_question:statement?.open,outcome:statement?.outcome,
    outlook:outlookFields(statement),trial:chronicleTrialReport(statement),
    attributed_to:statement?{work_author:to.r.author_ref,successor:to.attribution.successor}:undefined,
    decision:decision??null};
}

export function chronicleHandoff(h){
  return h&&{kind:h.kind,source:h.source,decision_authority:h.decision_authority,
    changed_target:h.changed_target,delivered_to:h.delivered_to};
}

function entry(event){
  return {ref:chronicleRef(event.r),event:event.label,recorded_at:event.r.recorded_at,available_at:event.available,
    summary:event.title,source:event.statements.length===1?event.statements[0].source:undefined,next_action:event.next??null};
}

export function chronicleChanges(original,through){
  const a=original.r.definition,b=through.r.definition;
  const goal=a.goal!==b.goal;
  const changed=JSON.stringify([a.success_criteria,a.non_goals])!==JSON.stringify([b.success_criteria,b.non_goals]);
  return {goal_changed:goal,conditions_changed:changed,
    through_conditions:changed||goal?{goal:b.goal,criteria:b.success_criteria,exclusions:b.non_goals}:undefined};
}

// The same revision may contain a method file, an output file, and a
// decision about something else. File replies belong to their own slot.
function chronicleRelatedPin(subject,material,reply){
  if(material)return reply.selection?.kind===material.kind&&reply.selection.index===material.index;
  return !subject||!reply.selection&&(!reply.note||reply.note===subject);
}

// Limit the transport to the cited save, its conditions, and a few direct
// responses. Never replace an exact citation with the head of the work.
export function chroniclePreview(edge,visible,parse,provenance,reverse=false,summary=summaryFor(parse)){
  const e=reverse?edge.to:edge.from,{r}=e,last=visible.at(-1);
  const replies=[];
  // The receiver's manifest reindexes the contributor's selected files.
  const returned=edge.link.returnIndex;
  const target=reverse?(returned===undefined?undefined:{kind:'return',index:returned}):edge.selection;
  for(const candidate of visible.slice(e.n)){
    for(const link of candidate.links){
      const response=chronicleEdge(e,candidate,link);
      if(!response)continue;
      // A whole-revision reply is still discoverable. A specific reply
      // addressing a *different* statement is outside this preview.
      if(!chronicleRelatedPin(reverse?edge.declared:edge.note,target,response))continue;
      replies.push(response);
    }
  }
  replies.sort((a,b)=>Number(chronicleReview(b.role,b.link.basisRole))-Number(chronicleReview(a.role,a.link.basisRole))||b.to.n-a.to.n);
  const adjacent=[visible[e.n-2],visible[e.n],last].filter((event,index,all)=>
    event&&event!==e&&all.indexOf(event)===index&&!replies.some(reply=>reply.to===event));
  const note=r.sources.find(s=>s.source_ref===(reverse?edge.declared:edge.note)),file=!reverse&&edge.selection?.file;
  const subject=note?{source:provenance(note),summary:chronicleQuestion(e,note)?.question??summary(note),
    statement:note.source_ref}:file?{source:'File',summary:file.name}:
    // A whole save with several voices has no representative author,
    // statement or observation clock. Keep them on their own notes.
    e.statements.length===1?{statement:e.statements[0].source_ref}:{};
  return {reference:chronicleReference(edge,e),original:{...entry(e),...subject,author_ref:r.author_ref,
    revision_summary:e.title,goal:r.definition.goal,follow_up_questions:e.followUps,
    handoff:chronicleHandoff(e.handoff),handoff_as_of:e.handoff?.as_of,first_available_at:e.handoff?.first_available_at,
    review_trigger:e.handoff?.next_review,
    conditions:{criteria:r.definition.success_criteria,exclusions:r.definition.non_goals,
      context:e.judgment?.context,limits:e.judgment?.limits,reported_check:e.judgment?.reported_check},
    decision:e.judgment?.decision??e.handoff?.outcome??null,
    sources:r.sources.map(note=>({source_ref:note.source_ref,source:provenance(note),trust:note.trust_class,
      introduced:e.statements.some(s=>s.source_ref===note.source_ref)||undefined,open:parse(note)?.open,
      kind:parse(note)?.kind||note.why_included,outcome:parse(note)?.outcome,outlook:outlookFields(parse(note)),trial:chronicleTrialReport(parse(note)),text:chronicleQuestion(e,note)?.question??summary(note),
      occurred_on:parse(note)?.occurred_on??null,observed_at:note.external_ref?.observed_at??null}))},
    through:entry(last),newer_revisions:last.n-e.n,
    ...chronicleChanges(e,last),
    nearby_saves:adjacent.map(entry),
    direct_responses:replies.slice(0,6).map(reply=>({...entry(reply.to),...chronicleResponse(reply)})),
    more_responses:replies.length>6,applicability:'unverified'};
}

// Walk only the links on each receiving occurrence. A mention, a proof
// used by another proof, or a carried note cannot establish another use.
export function chronicleUsePreview(source,visible,parse,provenance,summary=summaryFor(parse),statement,fileIndex){
  const uses=[];
  for(const event of visible){
    for(const link of event.links){
      // An individual statement is narrower than its revision. Filter
      // before ranking and truncating so sibling uses cannot crowd it out.
      if(statement&&(!link.declared||link.note!==statement))continue;
      const edge=chronicleEdge(source,event,link);
      if(!edge)continue;
      // The same slot in a return belongs to a separate manifest.
      if(fileIndex!==undefined&&(edge.selection?.kind!=='file'||edge.selection.index!==fileIndex))continue;
      uses.push(edge);
    }
  }
  if(!uses.length)return null;
  const rank=edge=>edge.role==='Decision'&&edge.link.basisRole?2:chronicleReview(edge.role,edge.link.basisRole)?1:0;
  uses.sort((a,b)=>rank(b)-rank(a)||b.to.n-a.to.n);
  const first=uses[0];
  const preview=chroniclePreview(first,visible,parse,provenance,true,summary);
  const linked=new Set(uses.map(edge=>edge.to.id));
  return {...preview,direction:'response',
    nearby_saves:preview.nearby_saves.filter(item=>!linked.has(item.ref.fingerprint)),
    based_on:chronicleRef(source.r),link_index:first.to.links.indexOf(first.link),
    other_uses:uses.slice(1,6).map(edge=>({...entry(edge.to),...chronicleResponse(edge)})),
    more_uses:uses.length>6};
}
