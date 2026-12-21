// A Web revision is the event. An optional declaration is still an ordinary
// selected note, under the existing attribution, history and export budgets.
// A pin stores only a seal. The sealed revision includes workspace, project,
// author, work and revision. A seal admits no read. Only compare within a
// bounded set of independently readable works. Never infer a link from prose.
const chronicleKinds=['Observation','Citation','Decision','Correction','Objection','Recheck','Reuse','Handoff','Joint task','Outlook','Result'];
const chroniclePrefix='augnes.chronicle.v1|';
function chronicleDay(day){
  return /^\d{4}-\d\d-\d\d$/.test(day)&&Number.isFinite(Date.parse(day))&&new Date(day).toISOString().startsWith(day+'T');
}
function chronicleDeclaration(note){
  const value=note.compatibility_source_ref?.external_id;
  if(!value?.startsWith(chroniclePrefix)||note.trust_class!=='user_declaration')return null;
  const parts=value.split('|');
  const [,kind,day,pin,source,context]=parts;
  if(!(parts.length===5||parts.length===6&&context==='detail')||!chronicleKinds.includes(kind)||!source.trim()||
      day!=='-'&&(kind!=='Observation'||!chronicleDay(day))||
      pin!=='-'&&!/^sha256:[0-9a-f]{64}$/.test(pin))return null;
  return {kind,source,detail:!!context,occurred_on:day==='-'?null:day,observed_at:note.external_ref?.observed_at??null,
    pin:pin==='-'?null:pin,text:note.bounded_summary,source_ref:note.source_ref};
}
function chronicleProvenance(note){
  const source=note.compatibility_source_ref?.external_id;
  // A pin may no longer resolve in the selected, currently authorized scope.
  return source?.startsWith(chroniclePrefix)?chronicleDeclaration(note)?.source||'Unverified note':source;
}

// Also loaded verbatim by the two private clients.
if(typeof module!=='undefined')module.exports={chronicleDay,chronicleDeclaration,chronicleProvenance};
