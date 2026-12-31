// A Web revision is the event. An optional declaration is still an ordinary
// selected note, under the existing attribution, history and export budgets.
// A pin stores only a seal. The sealed revision includes workspace, project,
// author, work and revision. A seal admits no read. Only compare within a
// bounded set of independently readable works. Never infer a link from prose.
const chronicleKinds=['Observation','Citation','Decision','Correction','Objection','Recheck','Reuse','Handoff','Joint task','Outlook','Result'];
const chroniclePrefix='augnes.chronicle.v1|';
// One explicit decision per authored note. The existing source_ref together
// with its first revision seal identifies the statement, including on a save
// with several decisions. No title, work locator or grant enters the note.
const chronicleDecisionPrefix='augnes.chronicle.v2|';
// v3 adds opt-in question and decision changes. Old clients retain
// the entire selected note. No other work is located or opened by an ID.
const chronicleUpdatePrefix='augnes.chronicle.v3|';
// A v4 declaration names an expectation or one attributed response. No
// reading of an older note can supply a confidence or a missing relationship.
const chronicleOutlookPrefix='augnes.chronicle.v4|';
// A voice is a declaration about this statement, never an account ID.
// The only continuity is a confirmed, exact link to a previous statement.
const chronicleOpinionPrefix='augnes.chronicle.v5|';
// v6 describes a single trial. Roles describe what the writer used each
// saved item for. Nothing in a note can certify a result or a performer.
const chronicleTrialPrefix='augnes.chronicle.v6|';
const chronicleTrialChoices={
  material:['Method','Adapted method','Answer only'],
  input:['Different input','Same input','Unknown'],
  outcome:['Not tested','In progress','Succeeded','Failed','Inconclusive'],
  account:['Self-report','Witness account','Attributed account'],
  performer:['Original performer','Successor','Other performer','Unknown'],
  assistance:['No assistance','Original provider helped','Other help or supervision','Unknown'],
  finding:['Not checked','Supports result','Disputes result','Inconclusive']
};
const chronicleVoices=['My statement','Self-report','Attributed account','Successor'];
const chronicleEdits=['Revises','Replaces','Withdraws'];
const chronicleOpinionLink=s=>s.basis?.find(b=>chronicleEdits.includes(b.role)||b.role==='Rebuts');
const chronicleOutlookId=id=>id?.startsWith(chronicleOutlookPrefix)||id?.startsWith(chronicleOpinionPrefix);
const chronicleOutlookStatement=s=>s?.version===4||s?.version===5;
const chronicleAssessments=['Match','Partial match','Mismatch','Conditions changed',
  'Insufficient observations','Conflicting evidence','Cannot assess'];
const chronicleResultChecks=['Supports report','Disputes report','Inconclusive'];
const chronicleForecastFields={reason:'Reason',conditions:'Conditions',due:'Review on (UTC)',
  horizon:'Review event or window',criterion:'Test',reconsider:'Reconsider if',confidence:'Confidence',probability:'Probability'};
const chronicleIsForecast=s=>s?.kind==='Forecast'||s?.kind==='Outlook';
const chronicleQuestionActions=['Continue','Await evidence','Defer','Partial answer','Resolve','Withdraw','Replace','Reword','Reopen'];
const chronicleEvidenceStages=['Requested','Received','Checked','Meets condition','Does not meet condition'];
const chronicleStructured=id=>id?.startsWith(chronicleDecisionPrefix)||id?.startsWith(chronicleUpdatePrefix)||chronicleOutlookId(id)||id?.startsWith(chronicleTrialPrefix);
const chroniclePrompts=s=>s.open?[s.open,...(s.additional||[])]:[];
const chronicleShortQuestion=id=>'Q'+(Number(id.at(-1))+1)+' · '+id.slice(7,15);
// The default review has no effect on the declared basis. A writer can
// adopt only the examined change. A scope describes their application.
// It never acts as a machine rule about someone else's statement.
const chronicleEffects={
  Add:'Use both',Partial:'Replace part',Replace:'Replace this basis',
  Narrow:'Change scope only',Retire:'Stop using this basis',
  Restate:'Revise decision text only',Withdraw:'Withdraw this decision',
  Reinstate:'Reinstate this decision',Confirm:'Confirm previous terms'
};
const chronicleTakes=mode=>['Add','Partial','Replace'].includes(mode);
function chronicleEffectAllowed(outcome,mode){
  if(mode==='Withdraw')return outcome==='Withdraw';
  if(mode==='Restate')return outcome==='Revise in part';
  return ['Keep','Revise conditions','Revise in part'].includes(outcome)&&Object.hasOwn(chronicleEffects,mode);
}
function chronicleEffectText(effect){
  if(!effect)return '';
  return [chronicleEffects[effect.mode],effect.role,effect.scope,effect.remaining&&'Still applies · '+effect.remaining,
    effect.wording].filter(Boolean).join(' · ');
}
function chronicleDescriptions(s){
  if(s.version===6)return chronicleTrialFields(s).map(([label,value])=>label+' · '+value);
  if(chronicleOutlookStatement(s)){
    const action=s.action??chronicleOpinionLink(s)?.role;
    return [
      s.voice?'Declared · '+s.voice:'Earlier attribution · identity unknown',
      ...(action?['Declared action · '+action]:[]),
      ...(s.change||s.change_reason?['Reason for change · '+(s.change?.why??s.change_reason??s.text)]:[]),
      ...Object.entries(chronicleForecastFields).filter(([key])=>s[key]!==undefined)
      .map(([key,name])=>name+' · '+s[key]+(key==='probability'?'%':'')),
      ...(s.intervention?['May have changed the outcome']:[]),
      ...(s.occurred_on?['Occurred · '+s.occurred_on]:[]),
      ...(s.observed_at?['Observed · '+s.observed_at]:[])];
  }
  return [...(s.effect?[chronicleEffectText(s.effect)]:[]),...chroniclePrompts(s).map(q=>'Question raised · '+q),
    ...(s.updates||[]).map(u=>[u.action,chronicleShortQuestion(u.question),
      u.wording,u.evidence,u.cite&&'Evidence pinned'].filter(Boolean).join(' · '))];
}
const chronicleBasisRoles=['Observation','Condition','Support','Counterevidence','Prior decision','Verification','Context only'];
const chronicleBasisLimit=5;
// A registrant identifies one affected source. Only a distinct review
// in the deciding work can record the response to one exact change.
const chronicleChangeKinds=['Correction','Withdrawal','Condition change','Objection','Observation','Verification'];
const chronicleOutcomes=['Keep','Revise conditions','Revise in part','Withdraw','Request evidence','Defer','Does not apply'];
const chronicleReviewRoles=['Decision under review','Basis under review','Change examined'];
function chronicleRelation(kind,basis,outcome){
  if(kind==='Decision')return outcome===undefined&&basis.every(b=>chronicleBasisRoles.includes(b.role))&&
    basis.some(b=>b.role!=='Context only');
  if(kind==='Review')return chronicleOutcomes.includes(outcome)&&basis.length===3&&
    basis.every((b,i)=>b.role===chronicleReviewRoles[i]&&(i===1||b.note)&&!b.scope);
  return chronicleChangeKinds.includes(kind)&&outcome===undefined&&basis.length===1&&basis[0].role==='Change target';
}
function chronicleDecision(note){
  const id=note.compatibility_source_ref?.external_id;
  if(!chronicleStructured(id)||note.trust_class!=='user_declaration')return null;
  if(chronicleOutlookId(id))return chronicleOutlookDeclaration(note,id);
  if(id.startsWith(chronicleTrialPrefix))return chronicleTrialDeclaration(note,id);
  const modern=id.startsWith(chronicleUpdatePrefix);
  const [,kind,source,...extra]=id.split('|');
  const words=(s,max)=>typeof s==='string'&&s.trim()&&[...s].length<=max;
  if(extra.length||!words(source,125)||!words(note.bounded_summary,2000))return null;
  let data;
  try{data=JSON.parse(note.bounded_summary);}catch{return null;}
  if(!words(data?.text,2000)||data.open!==undefined&&!words(data.open,240)||
     !Array.isArray(data.basis)||!data.basis.length||data.basis.length>chronicleBasisLimit)return null;
  const seal=value=>typeof value==='string'&&/^sha256:[0-9a-f]{64}$/.test(value);
  const seen=new Set(),basis=[];
  for(const item of data.basis){
    if(!seal(item?.pin)||item.note!==undefined&&!seal(item.note)||
        item.scope!==undefined&&!words(item.scope,140))return null;
    const key=item.pin+'/'+(item.note||'');
    if(seen.has(key))return null;
    seen.add(key);
    basis.push({role:item.role,pin:item.pin,note:item.note,scope:item.scope});
  }
  // A malformed, edited, duplicated-key or unknown version remains a note.
  // Match the writer exactly before interpreting any part as a relationship.
  // Identical review words can be deliberately recorded again after a
  // different outcome. Keep a per-composition nonce in that note only.
  // Re-selecting the saved note still carries its original identity.
  const follow=modern&&kind==='Follow-up';
  if(data.occurrence!==undefined&&((kind!=='Review'&&!follow)||typeof data.occurrence!=='string'||
    !/^[a-f0-9]{24}$/.test(data.occurrence)))return null;
  const value={text:data.text,basis,open:data.open,outcome:data.outcome,occurrence:data.occurrence};
  if(follow){
    // A reply to a correction names just one question and one change.
    // Its new evidence (if any) is a separate pin, never implied by a check.
    const check=basis[1]?.role==='Answer change examined';
    const proof=basis[check?2:1];
    if(basis.length>(check?3:2)||basis[0].role!=='Decision followed'||!basis[0].note||
       check&&(!basis[1].note||data.updates?.length!==1)||
       proof&&proof.role!=='Answer evidence'||basis.some(b=>b.scope)||
       data.outcome!==undefined||!data.open&&!data.updates)return null;
  }else if(!chronicleRelation(kind,basis,data.outcome))return null;
  const answerPin=follow&&basis.at(-1).role==='Answer evidence';
  if(modern){
    if(kind==='Decision'){
      if(!data.additional)return null;
    }else if(!data.occurrence||(!follow&&kind!=='Review'))return null;
    if(data.additional!==undefined){
      if(!data.open||!Array.isArray(data.additional)||!data.additional.length||data.additional.length>4||
         data.additional.some(q=>!words(q,240)))return null;
      value.additional=data.additional;
    }
    if(data.updates!==undefined){
      if(kind==='Decision'||!Array.isArray(data.updates)||!data.updates.length||data.updates.length>5)return null;
      const ids=new Set();
      value.updates=[];
      for(const change of data.updates){
        // The question slot belongs to its first authored statement. The
        // expected update is checked against this work's history on read.
        if(typeof change?.question!=='string'||!/^sha256:[0-9a-f]{64}:[0-9]$/.test(change.question)||
           ids.has(change.question)||!seal(change.after)||!chronicleQuestionActions.includes(change.action)||
           (['Replace','Reword'].includes(change.action)?!words(change.wording,240):change.wording!==undefined)||
           change.evidence!==undefined&&!chronicleEvidenceStages.includes(change.evidence)||
           change.cite!==undefined&&(change.cite!==true||!change.evidence||follow&&!answerPin))return null;
        ids.add(change.question);
        const {question,after,action,wording,evidence,cite}=change;
        value.updates.push({question,after,action,wording,evidence,cite});
      }
    }
    if(answerPin&&!value.updates?.some(u=>u.cite))return null;
    if(data.effect!==undefined){
      const {after,mode,role,scope,remaining,wording}=data.effect||{};
      if(kind!=='Review'||!seal(after)||!chronicleEffectAllowed(data.outcome,mode))return null;
      if(chronicleTakes(mode)){
        if(!chronicleBasisRoles.includes(role)||role==='Context only'||
           (mode==='Partial'||scope!==undefined)&&!words(scope,140))return null;
      }else if(role!==undefined||scope!==undefined)return null;
      if(['Partial','Narrow'].includes(mode)?!words(remaining,140):remaining!==undefined)return null;
      if(mode==='Restate'||wording!==undefined){
        if(data.outcome!=='Revise in part'||!words(wording,360))return null;
      }
      value.effect={after,mode,role,scope,remaining,wording};
    }
  }
  if(JSON.stringify(value)!==note.bounded_summary)return null;
  if(modern)value.version=3;
  return {...value,kind,source,source_ref:note.source_ref,detail:false,pin:null,occurred_on:null,
    observed_at:note.external_ref?.observed_at??null};
}
function chronicleSummary(note){
  if(note.compatibility_source_ref?.external_id?.startsWith(chronicleTrialPrefix))
    return chronicleDecision(note)?.text||'Unverified trial note · inspect the saved text in Workspace';
  if(chronicleOutlookId(note.compatibility_source_ref?.external_id))
    return chronicleDecision(note)?.text||'Unverified outlook note · inspect the saved text in Workspace';
  return chronicleStructured(note.compatibility_source_ref?.external_id)?
    chronicleDecision(note)?.text||'Unverified decision note · inspect the saved text in Workspace':note.bounded_summary;
}
// Show the statement identity in a comparison. Two revisions can have
// identical prose yet different pins. An opaque *local* note identifier
// disambiguates them even when the target is outside the reader's scope.
function chronicleComparison(note){
  const s=chronicleDecision(note);
  if(!s)return chronicleSummary(note);
  return [s.kind,s.outcome,s.text,...s.basis.map(item=>[item.role,item.scope].filter(Boolean).join(' · ')),
    ...chronicleDescriptions(s),'Statement · '+s.source_ref].filter(Boolean).join('\n');
}
function chronicleDay(day){
  return /^\d{4}-\d\d-\d\d$/.test(day)&&Number.isFinite(Date.parse(day))&&new Date(day).toISOString().startsWith(day+'T');
}

// Keep the wire representation deterministic. Unknown, duplicate or edited
// keys do not acquire links. The complete JSON consumes one normal note.
function chronicleOutlookValue(kind,data,version=4){
  const {text,occurrence,conditions,outcome}=data;
  const basis=data.basis.map(({role,pin,note})=>({role,pin,note}));
  const value={text,basis,occurrence,conditions};
  if(version===5){
    value.voice=data.voice;
    if(data.change){
      const {expected,confirm,why}=data.change;
      value.change={expected,confirm,why};
    }
  }
  if(kind==='Forecast'){
    const {reason,due,horizon,criterion,reconsider,confidence,probability}=data;
    return {...value,reason,due,horizon,criterion,reconsider,confidence,probability};
  }
  if(kind==='Observation'||kind==='Action')value.occurred_on=data.occurred_on;
  if(kind==='Action')value.intervention=data.intervention;
  if(kind==='Assessment'||kind==='Result check')value.outcome=outcome;
  return value;
}
function chronicleOutlookDeclaration(note,id){
  const [,kind,source,...extra]=id.split('|');
  const words=(s,n)=>typeof s==='string'&&s.trim()&&[...s].length<=n;
  if(id.length>256||extra.length||!words(source,125)||/[\r\n]/.test(source)||
    !words(note.bounded_summary,2000))return null;
  let data;
  try{data=JSON.parse(note.bounded_summary);}catch{return null;}
  if(!words(data?.text,2000)||!Array.isArray(data.basis)||data.basis.length>chronicleBasisLimit||
    typeof data.occurrence!=='string'||!/^[a-f0-9]{24}$/.test(data.occurrence))return null;
  const seal=v=>typeof v==='string'&&/^sha256:[0-9a-f]{64}$/.test(v);
  const seen=new Set();
  for(const b of data.basis){
    if(!seal(b?.pin)||b.note!==undefined&&!seal(b.note))return null;
    const key=b.pin+'/'+(b.note||'');
    if(seen.has(key))return null;
    seen.add(key);
  }
  const modern=id.startsWith(chronicleOpinionPrefix),version=modern?5:4;
  const value=chronicleOutlookValue(kind,data,version);
  if(JSON.stringify(value)!==note.bounded_summary)return null;
  for(const key of ['reason','conditions','horizon','criterion','reconsider','confidence'])
    if(value[key]!==undefined&&!words(value[key],key==='confidence'?120:400))return null;
  for(const day of [value.due,value.occurred_on])
    if(day!==undefined&&(typeof day!=='string'||!chronicleDay(day)))return null;
  const {basis,probability,outcome}=value;
  const anchor=(i,role)=>basis[i]?.role===role&&basis[i].note;
  // Targets and predecessors share the existing five-pin allowance. The
  // work and statement must resolve at read time. No locator grants access.
  const index=kind==='Assessment'?1:kind==='Result check'?2:0;
  const action=modern&&basis[index]?.role;
  const edit=chronicleEdits.includes(action),reply=action==='Rebuts';
  let start=index;
  if(modern){
    if(!chronicleVoices.includes(value.voice))return null;
    if(edit||reply){
      if(!['Assessment','Result check','Forecast','Retraction'].includes(kind)||!basis[start++].note)return null;
      if(edit&&anchor(start,'Original statement'))start++;
    }
    // Withdrawal uses the statement itself for the reason. No replacement
    // outcome or evidence may be smuggled into a withdrawal.
    if(edit){
      if(value.voice==='Attributed account'||value.change?.confirm!=='my-statement'||!seal(value.change.expected))return null;
      if(action==='Withdraws'){
        if(kind==='Forecast'||basis.length!==start||value.change.why!==undefined||outcome!==undefined||
           value.conditions!==undefined)return null;
      }else if(!words(value.change.why,400))return null;
    }else if(value.change!==undefined)return null;
  }
  if(kind==='Forecast'){
    if(probability!==undefined&&(!Number.isFinite(probability)||probability<0||probability>100||value.confidence!==undefined))return null;
    if(!basis.every((b,i)=>i<start||['Grounds','Condition','Counterevidence'].includes(b.role)||
      i===0&&b.note&&(b.role==='Alternative to'||!modern&&b.role==='Revises')))return null;
  }else if(kind==='Retraction'){
    if(!anchor(0,'Withdraws')||basis.length!==(modern?start:1))return null;
  }else if(!anchor(0,'Forecast addressed'))return null;
  else if(kind==='Result check'||kind==='Assessment'){
    const check=kind==='Result check';
    if(check&&!anchor(1,'Report checked'))return null;
    if(action!=='Withdraws'&&(check?!chronicleResultChecks.includes(outcome):
      !chronicleAssessments.includes(outcome)||chronicleAssessments.indexOf(outcome)<3&&basis.length<=start))return null;
    if(!basis.slice(start).every(b=>b.role==='Evidence examined'&&b.note))return null;
  }else if(['Observation','Action','Result'].includes(kind)){
    if(value.intervention!==undefined&&value.intervention!==true)return null;
    if(!basis.every(b=>b.role==='Grounds'||b.note&&
        (b.role==='Forecast addressed'||kind==='Action'&&b.role==='Decision acted on')))return null;
  }else return null;
  return {...value,version,kind,source,source_ref:note.source_ref,detail:false,pin:null,
    occurred_on:value.occurred_on??null,observed_at:note.external_ref?.observed_at??null};
}
// Keep a reported result and the writer's check together in short labels,
// including when a later decision cites the trial as evidence.
function chronicleReportedOutcome(s){
  const finding=s.version===6?s.finding:s.trial?.finding;
  return finding?[s.outcome,finding].join(' · '):s.outcome;
}
function chronicleTrialFields(s){
  return [['Input comparison',s.input],['Original conditions',s.conditions],['Trial environment',s.environment],
    ['Account',s.account],['Performed by',s.actor],['Role',s.performer],['Assistance',s.assistance],
    ['Who helped and how',s.help],['Reported result',s.result],['Reported check',s.finding],
    ['Checked by',s.checker],['How it was checked',s.check],['Limits',s.limits]].filter(([,value])=>value);
}

// Serialize only fields that apply. Switching to an untested task cannot
// silently carry an earlier result, helper or check into the draft.
function chronicleTrialValue(d){
  const {text,occurrence,input,conditions,environment,outcome,limits}=d;
  const basis=d.basis.map(({role,pin,note,file})=>({role,pin,note,file}));
  const value={text,basis,occurrence,input,conditions,environment,outcome,limits};
  if(outcome!=='Not tested'){
    const {account,performer,actor,assistance,help,result,finding,checker,check}=d;
    Object.assign(value,{account,performer,actor,assistance,result});
    if(['Original provider helped','Other help or supervision'].includes(assistance))value.help=help;
    if(outcome!=='In progress'){
      value.finding=finding;
      if(finding!=='Not checked')Object.assign(value,{checker,check});
    }
  }
  return value;
}
function chronicleTrialDeclaration(note,id){
  const [,kind,source,...extra]=id.split('|');
  const words=(v,max=400)=>typeof v==='string'&&v.trim()&&[...v].length<=max;
  const seal=v=>typeof v==='string'&&/^sha256:[a-f0-9]{64}$/.test(v);
  if(kind!=='Trial'||extra.length||!words(source,125)||/[\r\n]/.test(source)||id.length>256||
    !words(note.bounded_summary,2000))return null;
  let d;
  try{d=JSON.parse(note.bounded_summary);}catch{return null;}
  if(!Array.isArray(d?.basis)||d.basis.length<2||d.basis.length>4||
    typeof d.occurrence!=='string'||!/^[a-f0-9]{24}$/.test(d.occurrence)||
    ![d.text,d.conditions,d.environment,d.limits].every(v=>words(v)))return null;
  const choice=key=>chronicleTrialChoices[key].includes(d[key]);
  if(!choice('input')||!choice('outcome')||!chronicleTrialChoices.material.includes(d.basis[0]?.role)||
    d.basis[1]?.role!=='Input')return null;
  const roles=[d.basis[0].role,'Input'];
  if(d.outcome!=='Not tested'){
    if(!choice('account')||!choice('performer')||!choice('assistance')||
      !words(d.actor,125)||!words(d.result)||
      ['Original provider helped','Other help or supervision'].includes(d.assistance)&&!words(d.help))return null;
    const evidence=d.outcome==='Failed'?'Failure record':d.outcome==='In progress'?'Run record':'Output';
    if(d.basis[2]?.role===evidence)roles.push(evidence);
    if(d.outcome!=='In progress'){
      if(!choice('finding'))return null;
      if(d.finding!=='Not checked'){
        if(!words(d.checker,125)||!words(d.check))return null;
        if(d.basis[roles.length]?.role==='Check evidence')roles.push('Check evidence');
      }
    }
  }
  // A file slot is meaningful only on its exact, separately admitted save.
  // The same save may contain the procedure, input and a distinct output.
  if(d.basis.length!==roles.length||d.basis.some((b,i)=>b?.role!==roles[i]||!seal(b.pin)||
    b.note!==undefined&&!seal(b.note)||b.file!==undefined&&(b.note!==undefined||
    !Number.isInteger(b.file)||b.file<0||b.file>=8)))return null;
  const value=chronicleTrialValue(d);
  if(JSON.stringify(value)!==note.bounded_summary)return null;
  return {...value,version:6,kind,source,source_ref:note.source_ref,detail:false,pin:null,
    occurred_on:null,observed_at:note.external_ref?.observed_at??null};
}
function chronicleDeclaration(note){
  const value=note.compatibility_source_ref?.external_id;
  if(chronicleStructured(value))return chronicleDecision(note);
  if(!value?.startsWith(chroniclePrefix)||note.trust_class!=='user_declaration')return null;
  const parts=value.split('|');
  const [,kind,day,pin,source]=parts;
  const detail=parts.length>5&&parts.at(-1)==='detail';
  if(detail)parts.pop();
  // Optional file pins extend only Citation and Reuse. Older readers
  // reject these suffixes rather than broadening them to the whole save.
  let file,destination;
  if(parts.length>5){
    const slot=/^file:([0-7])$/.exec(parts[5]);
    if(!slot||!['Citation','Reuse'].includes(kind)||pin==='-'||parts.length>7||value.length>256)return null;
    file=Number(slot[1]);
    if(parts.length===7){
      const into=/^to:([1-9][0-9]{0,8}):([0-7]):([0-9a-f]{64})$/.exec(parts[6]);
      if(!into||kind!=='Reuse')return null;
      destination={revision:Number(into[1]),index:Number(into[2]),fingerprint:'sha256:'+into[3]};
      if(destination.fingerprint===pin&&destination.index===file)return null;
    }
  }
  if(parts.length<5||!chronicleKinds.includes(kind)||!source.trim()||
      day!=='-'&&(kind!=='Observation'||!chronicleDay(day))||
      pin!=='-'&&!/^sha256:[0-9a-f]{64}$/.test(pin))return null;
  return {kind,source,detail,...(file===undefined?{}:{file,destination}),occurred_on:day==='-'?null:day,observed_at:note.external_ref?.observed_at??null,
    pin:pin==='-'?null:pin,text:note.bounded_summary,source_ref:note.source_ref};
}
function chronicleProvenance(note){
  const source=note.compatibility_source_ref?.external_id;
  // A pin may no longer resolve in the selected, currently authorized scope.
  return source?.startsWith(chroniclePrefix)||chronicleStructured(source)?chronicleDeclaration(note)?.source||'Unverified note':source;
}

// Also loaded verbatim by the two private clients.
if(typeof module!=='undefined')module.exports={chronicleDay,chronicleDeclaration,chronicleProvenance,chronicleSummary};
