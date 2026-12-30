'use strict';
const $ = id => document.getElementById(id);
const db = JSON.parse($('document').textContent);
const own = (o,k) => Object.hasOwn(o,k);
const same = (a,b) => a===b || (!!a && !!b && typeof a==='object' && typeof b==='object' &&
  Array.isArray(a)===Array.isArray(b) && Object.keys(a).length===Object.keys(b).length &&
  Object.keys(a).every(k=>own(b,k)&&same(a[k],b[k])));
const esc = x => String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const keys = Object.keys(db.series).sort((a,b)=>Number(b==='world')-Number(a==='world'));
const modes = ['opened','resolved','pending'];
const color = {opened:'#4758ad',resolved:'#087881',pending:'#a23d6c'};
let lang=document.documentElement.lang, sid, key, issue, reader, metric;
const t=(en,ko)=>lang==='ko'?ko:en;
const name=q=>esc(q[lang]);
const title=s=>s==='world'?t('World desk','월드 편집국'):s;
const unit=i=>t('Issue '+i,i+'호');
const button=(id,x,label,active)=>'<button data-'+id+'="'+esc(x)+'" aria-pressed="'+active+'">'+label+'</button>';
const ordered=s=>Object.entries(s.questions).map(([k,q])=>[k,q,q.points.reduce((a,p)=>a+p.counts.opened,0)])
  .sort((a,b)=>b[2]-a[2]||a[0].localeCompare(b[0]));
const at=(q,i)=>q.points.find(p=>p.issue===i);
const score=p=>{
  if(!p) return null;
  const c=p.counts, d=metric==='opened'?c.offered:c.evaluated;
  return d?[c[metric],d]:null;
};
const ratio=a=>a?a[0]+'/'+a[1]:'–';
const modeTitle=m=>({opened:t('Opened','열람'),resolved:t('Answered','방향 답변'),pending:t('Still open','미결')})[m];
const direction=x=>({up:t('Up','상승'),down:t('Down','하락'),equal:t('Level','동일'),open:t('Undecided','미결')})[x]||t('Not scored','판정 안 함');
function save(text,filename) {
  const link=document.createElement('a'), url=URL.createObjectURL(new Blob([text],{type:'application/json'}));
  link.href=url; link.download=filename; link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function chart(s,q) {
  const ticks=s.issues.map((i,j)=>{
    const p=at(q,i), a=score(p), x=45+510*j/Math.max(1,s.issues.length-1);
    return {i,a,x,y:a?133-77*a[0]/a[1]:133,off:!p};
  });
  const ink=color[metric];
  let shape='',labels='';
  for(const [index,p] of ticks.entries()){
    const {x,y,i,a,off}=p, prev=ticks[index-1],active=i===issue;
    shape+='<path d="M'+x+' 34 V139" stroke="#d6dae8" stroke-dasharray="2 5"/>';
    if(a && prev?.a){
      const mid=(prev.x+x)/2;
      for(let n=-6;n<=6;n++){
        const d='M'+prev.x+' '+prev.y+' C'+mid+' '+(prev.y+n*3)+' '+mid+' '+(y-n*3)+' '+x+' '+y;
        shape+='<path d="'+d+'" stroke="'+ink+'" opacity="'+(n===0?1:.22)+'" stroke-width="'+(n===0?2.7:.95)+'"/>';
        if(n===0) shape+='<path class="waves" d="'+d+'" stroke="#fff" opacity=".8" stroke-width="1.5"/>';
      }
    }
    if(a) shape+='<circle cx="'+x+'" cy="'+y+'" r="'+(active?9:6)+'" fill="'+(active?ink:'#fff')+'" stroke="'+ink+'" stroke-width="2"/>';
    const place='left:'+x/6+'%;top:';
    labels+='<span class="node" style="'+place+(y-21)/1.68+'%;color:'+ink+'">'+ratio(a)+'</span>'+
      '<button class="floor" style="'+place+'100%" data-tick="'+i+'" aria-pressed="'+active+'" '+(off?'disabled':'')+'>'+unit(i)+'</button>';
  }
  const here=ticks.find(x=>x.i===issue);
  if(here.a)shape+='<g transform="translate('+here.x+' '+(here.y-37)+') scale(.56)">'+
    '<path fill="'+ink+'" d="M-4 -4 -59 -52 -31 -47 7 -9 21 -20 42 -18 23 -11 11 1 -19 2 -53 14 -26 -8 -54 -24Z"/>'+
    '<path fill="#929fcf" d="M-59 -52 -28 -27 -4 -4 -31 -47Z"/>'+
    '<path fill="#b5cbe0" d="M-54 -24 -4 -4 -19 2 -26 -8Z"/>'+
    '<path fill="#2c385f" d="M-19 2 7 -9 11 1 M21 -20 42 -18 23 -11"/></g>';
  return '<figure><div class="row">'+modes.map(m=>button('metric',m,modeTitle(m),m===metric)).join('')+
    '</div><div class="graph"><svg viewBox="0 0 600 168" fill="none" aria-hidden="true" preserveAspectRatio="none">'+shape+'</svg>'+labels+
    '</div><figcaption>'+ (metric==='opened'?t('Openings / conversations offered the question','열람한 대화 / 해당 질문이 제시된 대화'):
    t('Of conversations with numeric evidence for the comparison','증감 비교 근거를 확인할 수 있는 대화 기준'))+' · '+t('– no data','– 자료 없음')+'</figcaption></figure>';
}
function message(q,p){
  const c=p.counts, prev=at(q,issue-1)?.counts;
  if(c.returned)return t(c.returned+' returned after skipping at least one issue. A gap can be temporary.',
      '한 호 이상 건너뛴 '+c.returned+'개 대화가 이 질문으로 돌아왔습니다.');
  if(c.from_list)return t(c.from_list+' answered from the list without opening the item.',
      c.from_list+'개 대화가 기사를 열지 않고 목록만으로 방향을 정확히 썼습니다.');
  if(!c.opened)return t('No one opened this item. The record cannot establish that interest ended.',
      '열람은 0건입니다. 관심이 사라졌는지는 확인할 수 없습니다.');
  if(c.new_direction)return t('Evidence settled the direction for '+c.new_direction+' conversations that could not decide last issue.',
      '직전 호에 결론을 낼 수 없었던 '+c.new_direction+'개 대화에서 증감 방향이 새로 확정됐습니다.');
  if(c.pending)return t('The evidence still leaves '+c.pending+' comparisons open.',c.pending+'개 대화에서 증감 방향을 아직 확정할 수 없습니다.');
  if(!prev&&q.points[0]===p)return t('First offered in this series. '+c.opened+' opened it.', '이 계열에서 처음 제시돼 '+c.opened+'개 대화가 열었습니다.');
  if(!c.eligible)return t(c.opened+' opened this question. No prior reader had a repeat opportunity.',
    c.opened+'개 대화가 열었습니다. 직전 호에 열고 이번에 다시 선택할 수 있었던 대화는 없습니다.');
  return t(c.reselected+' of '+c.eligible+' eligible previous readers chose it again.',
    '직전 열람 후 다시 선택할 수 있었던 '+c.eligible+'개 대화 중 '+c.reselected+'개가 다시 열었습니다.');
}
function measures(c){
  const pair=(n,d)=>d?n+' <span>/ '+d+'</span>':'–';
  $('measures').innerHTML=[
    [t('Opened / offered','열람 / 제시'),pair(c.opened,c.offered)],
    [t('Reselected / eligible','재선택 / 기회'),pair(c.reselected,c.eligible)],
    [t('Inspected','근거 확인'),c.inspected],
    [t('Edited','개정'),c.edited],
    [t('Answered / assessed','방향 답변 / 판정 대상'),pair(c.resolved,c.evaluated)]
  ].map(([label,value])=>'<div><small>'+label+'</small><b>'+value+'</b></div>').join('')+
    '<button id="jump">'+t('Questions ↓','질문별 흐름 ↓')+'</button>';
  $('jump').onclick=()=>{$('questions').focus({preventScroll:true});$('map').scrollIntoView()};
}
function matrix(s){
  const all=ordered(s), rows=all.filter(([k,,n])=>n||k===key);
  const col='minmax(0,1fr) repeat('+s.issues.length+',minmax(0,'+Math.min(16,61/s.issues.length)+'%))';
  let cells='<small>'+modeTitle(metric)+'</small>'+s.issues.map(i=>'<small>'+unit(i)+'</small>').join('');
  for(const [k,q] of rows){
    const cls=k===key?' selected':'';
    cells+='<button data-key="'+k+'" class="name'+cls+'">'+name(q)+'</button>';
    for(const i of s.issues){
      const p=at(q,i), val=score(p), detail=name(q)+' · '+unit(i)+' · ';
      if(!p){cells+='<span class="absent'+cls+'" title="'+detail+t('Not listed','미제시')+'">–</span>';continue}
      const label=detail+(val?ratio(val):t('No numeric comparison','비교 근거 없음'));
      const r=val?Math.round(10+17*Math.sqrt(val[0]/val[1])):7;
      cells+='<button class="'+cls+(k===key&&i===issue?' active':'')+'" title="'+label+'" aria-label="'+label+'" data-key="'+k+'" data-issue="'+i+'">'+
        '<i class="orb '+(!val?'na':val[0]?'':'zero')+'" style="--size:'+r+'px;--color:'+color[metric]+'"></i></button>';
    }
  }
  $('map').innerHTML='<div class="row"><h2>'+t('Questions by issue','질문별 흐름')+'</h2><small>'+all.filter(a=>a[2]).length+' / '+all.length+' '+t('ever opened','한 번 이상 열람')+'</small></div>'+
    '<p class="fine">'+t('Pick a dot to see the underlying records. Larger dots mean higher shares.','점이 클수록 비율이 높습니다. 점을 누르면 해당 호의 근거를 볼 수 있습니다.')+'</p>'+
    '<select id="questions" aria-label="'+t('All questions','모든 질문')+'">'+all.map(([k,q])=>'<option value="'+k+'" '+(k===key?'selected':'')+'>'+k+' · '+name(q)+'</option>').join('')+'</select>'+
    '<div class="grid" style="grid-template-columns:'+col+'">'+cells+'</div>'+
    '<div class="keys"><span><i class="orb zero"></i>'+t('Zero','0건')+'</span><span>– '+t('Not listed','미제시')+'</span><span><i class="orb na"></i>'+t('No comparable evidence','비교 근거 없음')+'</span></div>';
}
function detail(p,r){
  const c=p.counts;
  const steps=[['open',t('Open','열람')],['inspect',t('Inspect','확인')],['edit',t('Edit','개정')],['watch',t('Note','수첩')]];
  const track=steps.filter(([k])=>r[k]).sort(([a],[b])=>r[a]-r[b]).map(([k,l])=>'<span class="done">'+r[k]+' · '+l+'</span>').join('');
  const fact=(v,label)=>{
    if(!v)return '';
    const [n,base,lo,left]=v;
    return '<p>'+label+'　<b>'+lo+(left?'–'+(lo+left):'')+' / '+n+'</b> · '+t('prior ','전기 ')+base+'/'+n+' · '+t('pending ','대기 ')+left+'</p>';
  };
  const value=r.proof||r.listed;
  let info='<div class="highlight">'+t('Evidence','확인 근거')+'　<b>'+direction(r.direction)+'</b>　'+t('Article','개정문')+'　<b>'+direction(r.answer)+'</b>'+
    fact(r.listed,t('List','목록'))+fact(r.proof,t('Ledger','장부'))+'</div>';
  if(!value)info='<p class="fine">'+(r.inspect?t('No comparable rate in this reading. See the original record.','증감 분석 대상 밖입니다. 원문에서 판단 내용을 확인하세요.'):t('No numeric evidence observed.','확인된 수치 근거가 없습니다.'))+'</p>';
  const status=r.returned?t('Returned after a gap','공백 뒤 복귀'):r.reselected===true?t('Reselected','연속 재선택'):
    r.reselected===false?t('Not selected again','이번에는 미선택'):r.open?t('Opened','열람'):t('Not opened','미열람');
  const breakdown=c.evaluated?'<p class="answers">'+t('In edits','개정문')+'　'+
    ['up','equal','down'].map(d=>direction(d)+' '+p.records.filter(x=>x.answer===d).length).join(' · ')+
    ' · '+t('Deferred ','보류 ')+c.held+' · '+t('Unscored ','미판정 ')+(c.evaluated-c.resolved-c.held)+'</p>':'';
  const dir=c.evaluated?c.pending:'–';
  $('detail').innerHTML='<div class="row"><h2>'+unit(issue)+' · '+t('Evidence','근거')+'</h2><small>'+t('By conversation','대화 단위')+'</small></div>'+
    '<div class="facts">'+[[t('Returned after a gap','공백 뒤 복귀'),c.returned],[t('Direction still open','방향 미결'),dir],
      [t('Newly decidable','새로 판정 가능'),c.evaluated?c.new_direction:'–'],[t('Answered without opening','미열람 답변'),c.evaluated?c.from_list:'–']].map(([l,n])=>'<div><small>'+l+'</small><b>'+n+'</b></div>').join('')+'</div>'+breakdown+
    '<div class="row"><select id="readers" aria-label="'+t('Conversation','대화')+'">'+p.records.map(x=>'<option '+(x.reader===reader?'selected':'')+' value="'+esc(x.reader)+'">'+esc(x.reader)+' · '+(x.open?t('Opened','열람'):t('Not opened','미열람'))+'</option>').join('')+'</select><b>'+status+'</b></div>'+
    '<p class="fine">'+t('Menu position ','목록 위치 ')+r.position+'/'+r.candidates+' · '+t('Limit ','한도 ')+r.limit+
    (r.previous_watch?t(' · Previously noted',' · 직전 수첩 대상'):'')+'</p>'+
    '<div class="path">'+(track||'<span>'+t('No action recorded','기록된 행동 없음')+'</span>')+'</div>'+info+
    (r.article?'<div class="original"><small>'+t('Original edit · Korean','당시 개정문')+'</small><p lang="ko">'+esc(r.article)+'</p></div>':'')+
    '<details><summary>'+t('Source title, cue and note','원제와 목록 표시, 수첩')+'</summary><p lang="ko">'+esc(db.series[sid].questions[key].title)+' · '+esc(r.cue||'–')+'</p><p lang="ko">'+esc(r.note||'–')+'</p><small>'+t('Numbers show command order.','동작 앞 숫자는 해당 방문의 명령 순서입니다.')+'</small></details>';
}
function citation(q,p,r){
  const ref=[title(sid),q[lang],unit(issue),modeTitle(metric)+' '+ratio(score(p)),reader].join(' · ')+'\n'+p.citation+'\n'+location.hash;
  const src=db.sources[r.source];
  $('source').innerHTML='<div class="row"><h2>'+t('Cite this reading','현재 판본 인용')+'</h2><div class="tools"><button id="copy">'+t('Copy reference','인용 복사')+'</button><button id="slice" class="primary">'+t('Evidence JSON','근거 JSON')+' ↓</button></div></div>'+
    '<textarea id="ref" readonly rows="4" aria-label="'+t('Citation','인용문')+'">'+esc(ref)+'</textarea>'+
    '<p role="status" class="fine" id="status">'+t('Offline snapshot. To revisit, paste the last line after the filename. Check a newer copy before reuse.','오프라인 고정판입니다. 파일 주소 뒤에 마지막 줄을 붙여 다시 열 수 있습니다. 인용 전 후속 정정 여부를 따로 확인하세요.')+'</p>'+
    '<details><summary>'+t('Check this edition and source','판본과 원자료 대조')+'</summary><p>'+t('Source','출처')+' · '+esc(src.name)+' · '+esc(r.member)+'</p><p><code>SHA-256　'+src.sha256+'</code></p>'+
    '<p><code>'+t('Entry','입장 화면')+'　'+r.entry+'</code></p><p><code>'+t('Snapshot','전체 판본')+'　'+db.edition_sha256+'</code></p>'+
    '<p class="fine">'+t('Compare the selected question with a second local Agent Watch JSON. No network access.','다른 판본의 전체 JSON을 선택해 이 질문의 인용 번호를 대조합니다. 파일을 전송하지 않습니다.')+'</p>'+
    '<input id="compare" type="file" accept=".json" aria-label="'+t('Compare JSON','JSON 대조')+'"><p id="match" role="status"></p></details>';
  $('copy').onclick=async()=>{
    try{await navigator.clipboard.writeText(ref);$('status').textContent=t('Reference copied.','인용문을 복사했습니다.')}
    catch{$('ref').focus();$('ref').select();$('status').textContent=t('Text selected. Copy manually.','선택한 문구를 직접 복사하세요.')}
  };
  $('slice').onclick=()=>save(JSON.stringify({schema:db.schema,visibility:db.visibility,scope:db.scope,corrections:db.corrections,
    edition_sha256:db.edition_sha256,series:sid,key,title:q.title,selected_reader:r.reader,metric,ko:q.ko,en:q.en,bounds_fields:db.bounds_fields,
    sources:Object.fromEntries(Object.keys(p.source_sha256).map(k=>[k,db.sources[k]])),point:p},null,2),'watch-'+sid+'-'+key+'-'+issue+'.json');
  $('compare').onchange=async e=>{
    const file=e.target.files[0],out=$('match');
    if(!file)return;
    try{
      const data=JSON.parse(await file.text());
      if(data.schema!==db.schema||data.visibility!=='private')throw Error();
      const q2=data.series[sid].questions[key], other=at(q2,issue);
      out.textContent=other&&other.citation===p.citation&&same(other,p)&&
        Object.keys(p.source_sha256).every(k=>same(data.sources[k],db.sources[k]))&&data.scope===db.scope&&
        data.corrections===db.corrections&&same(data.bounds_fields,db.bounds_fields)&&q2.title===q.title&&q2.ko===q.ko&&q2.en===q.en?
        t('Same question record.','해당 질문 기록이 같습니다.'):t('Different or missing record. Recheck before quoting.','기록이 다르거나 없습니다. 인용 전 재검토하세요.');
    }catch{out.textContent=t('No comparable edition.','비교할 수 있는 판본을 찾지 못했습니다.')}
  };
}
function draw(){
  const s=db.series[sid],q=s.questions[key],p=at(q,issue),c=p.counts;
  const r=p.records.find(x=>x.reader===reader)||p.records.find(x=>x.open)||p.records[0];
  reader=r.reader;
  document.documentElement.lang=lang;
  document.title='Agent Watch · '+q[lang]+' · '+unit(issue);
  $('content').hidden=false;$('warning').hidden=true;
  const hash=new URLSearchParams({lang,s:sid,q:key,i:issue,r:reader,m:metric,v:p.citation.split(':').pop()});
  history.replaceState(null,'','#'+hash);
  $('language').textContent=t('한국어','English');
  $('export').textContent=t('All JSON ↓','전체 JSON ↓');
  $('group').innerHTML='<div class="switches">'+keys.map(k=>button('series',k,title(k),k===sid)).join('')+'</div>'+
    '<span class="tag">'+t('Private · Simulated visits','비공개 · 모의 방문')+'</span>';
  $('hero').innerHTML='<div><div class="eyebrow">'+title(sid)+'　/　'+unit(issue)+'　·　'+t('First listed in ','첫 제시 ')+unit(q.points[0].issue)+'</div>'+
    '<h1>'+name(q)+'</h1><p>'+message(q,p)+'</p></div>'+chart(s,q);
  measures(c);matrix(s);detail(p,r);citation(q,p,r);
  const points=Object.values(s.questions).flatMap(q=>q.points).filter(p=>p.issue===issue);
  const n=new Set(points.flatMap(x=>x.records.map(r=>r.reader))).size;
  $('foot').innerHTML='<b>'+title(sid)+' · '+unit(issue)+' · '+t(n+' invited conversations · '+points.length+' distinct candidates',n+'개 초대 대화 · 서로 다른 후보 '+points.length+'건')+'</b><p>'+
    (sid==='world'?t('Six continuing conversations. Six additional conversations joined in issue 4. Paired copies may share evidence.',
      '1~3호의 6개 대화에 4호부터 새 대화 6개가 합류했습니다. 짝을 이룬 사본은 같은 장부를 공유할 수 있습니다.'):
      t('A separate trial. Do not pool copies or assume that the same title uses the same baseline.','별도 모의 실험입니다. 제목이 같아도 사본마다 기준이 다를 수 있습니다.'))+
    '</p><p>'+t('Reselection uses the immediately following eligible visit only. New decisions require an indeterminate result last issue. A gap does not establish loss of interest.','재선택은 직전 호에서 열었던 질문에 다시 선택 기회가 주어진 경우에만 셉니다. 새로 판정 가능은 직전 호 미결에서 방향이 정해진 경우입니다. 열람 공백만으로 관심의 소멸을 판단할 수 없습니다.')+
    '</p><p>'+t('Still open means the available counts allow more than one direction. Deferred means the edit addressed the comparison and left it open. Unscored includes ranges without a clear comparison.','미결은 근거만으로 방향을 정할 수 없는 경우입니다. 보류는 개정문이 증감 판단을 유보한 경우입니다. 범위만 적어 판단을 확인하기 어려운 글은 미판정으로 둡니다.')+
    '</p><p>'+t('The series are separate. No external activity or spontaneous return was measured.','계열 간 합산은 하지 않습니다. 외부 활동이나 자발적인 방문은 측정하지 않았습니다.')+'</p>';
}
function choose(k,i){
  key=k;const q=db.series[sid].questions[k];
  issue=at(q,i)?i:q.points.at(-1).issue;
  reader=null;
}
function start(s){
  const rows=ordered(db.series[s]);
  sid=s;metric='opened';
  const k=rows[0][0];choose(k,null);
}
function restore(){
  const a=new URLSearchParams(location.hash.slice(1));
  if(!location.hash){start(keys[0]);draw();return}
  const s=a.get('s'),k=a.get('q'),i=Number(a.get('i')),v=a.get('v'),m=a.get('m'),l=a.get('lang');
  const p=own(db.series,s)&&own(db.series[s].questions,k)&&at(db.series[s].questions[k],i);
  if(!p||!modes.includes(m)||!['ko','en'].includes(l)||!p.records.some(x=>x.reader===a.get('r'))||v!==p.citation.split(':').pop()){
    $('content').hidden=true;$('group').innerHTML='';$('warning').hidden=false;
    $('warning').innerHTML=t('This reference is unavailable here. ','이 인용을 현재 판본에서 확인할 수 없습니다. ')+'<a href="#">'+t('Open index','목록 열기')+'</a>';return;
  }
  sid=s;key=k;issue=i;reader=a.get('r');metric=m;lang=l;draw();
}
$('export').onclick=()=>save($('document').textContent,'agent-watch-world.json');
$('language').onclick=()=>{lang=t('ko','en');restoreLanguage()};
function restoreLanguage(){if(!$('content').hidden)draw();else restore()}
document.addEventListener('click',event=>{
  const b=event.target.closest('button[data-series],button[data-key],button[data-metric],button[data-tick]');
  if(!b)return;
  const d=b.dataset;
  if(d.series)start(d.series);
  if(d.key)choose(d.key,Number(d.issue)||issue);
  if(d.tick)issue=Number(d.tick);
  if(d.metric)metric=d.metric;
  const hook=Array.from(b.attributes).filter(a=>a.name.startsWith('data-')).map(a=>'['+a.name+'="'+a.value+'"]').join('');
  draw();document.querySelector('button'+hook)?.focus({preventScroll:true});
  if(d.key&&innerWidth<=810)$('hero').scrollIntoView();
});
document.addEventListener('change',event=>{
  const id=event.target.id;
  if(id==='questions')choose(event.target.value,issue);
  else if(id==='readers')reader=event.target.value;
  else return;
  draw();$(id).focus({preventScroll:true});
  if(id==='questions'&&innerWidth<=810)$('hero').scrollIntoView();
});
window.addEventListener('hashchange',restore);
restore();
