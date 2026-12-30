'use strict';
const $=id=>document.getElementById(id);
const db=JSON.parse($('data').textContent);
const kinds=['census','api','models','world'];
const visible=k=>db.channels[k]?.state==='included';
const obs=k=>db.channels[k]?.observation;
const group=k=>obs(k)?.series||{};
const e=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const without=(obj,k)=>Object.fromEntries(Object.entries(obj).filter(([x])=>x!==k));
const same=(a,b)=>a===b||(!!a&&!!b&&typeof a==='object'&&typeof b==='object'&&Array.isArray(a)===Array.isArray(b)&&
  Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>Object.hasOwn(b,k)&&same(a[k],b[k])));
let lang=document.documentElement.lang;
const t=(en,ko)=>lang==='ko'?ko:en;
const label=q=>e(q[lang]);
const unit=i=>t('Issue '+i,i+'호');
const who=k=>({census:'U.S. Census Bureau · BTOS Q7',api:'Anthropic · '+t('Direct API','직접 API'),models:'Epoch AI',world:t('World desk · Simulation','월드 편집국 · 모의 실험')})[k];
const state=k=>({hold:t('On hold','보류'),withdrawn:t('Withdrawn','철회'),unavailable:t('Unavailable','확인 불가')})[db.channels[k]?.state]||'';
const why=r=>({method:t('Measurement changed','측정 방법 변경'),coverage:t('Partial coverage','일부 기간만 관측'),sample:t('Survey sample changed','조사 표본 변경'),wording:t('Survey question changed','설문 문항 변경')})[r];
const basis=b=>b==='topics'?t('20 topics','20개 주제 기준'):t('Full sample','전체 표본 기준');
const delta=n=>(n>0?'+':n<0?'−':'')+Math.abs(n)+t(' pp','%p');
const values=p=>p.values.map(x=>x===null?'–':x+'%').join(' → ');
const pair=(n,d)=>d?n+' / '+d:'–';
const period=(k,p)=>k==='world'?unit(p.issue):k==='census'?
  p.observations.map(a=>a.start+' – '+(a.end.slice(0,4)===a.start.slice(0,4)?a.end.slice(5):a.end)).join(' → '):p.from+' → '+p.period;
const keyAt=(k,preferred)=>Object.hasOwn(group(k),preferred)?preferred:Object.keys(group(k))[0];
const at=(q,i)=>q.points.find(p=>p.period===String(i));
function save(data,file){
  const a=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}));
  a.href=url;a.download=file+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1200);
}
function frame(k,key,p){
  const ctx=obs(k),q=ctx.series[key];
  return {schema:db.schema,visibility:db.visibility,corrections:db.corrections,edition:db.edition,
    source:k,context:without(ctx,'series'),key,question:without(q,'points'),point:p};
}
function route(k,key,p){
  const a=new URLSearchParams({lang,source:k,key,period:p.period,v:p.ref?p.ref.split(':').at(-1):'gap-'+p.reason});
  return '#'+a;
}
function choose(k,key,period){
  const q=group(k)[key];
  location.hash=route(k,key,period?at(q,period):q.points.at(-1));
}
function chart(q,p,mini=false){
  const world=!!p.counts, w=mini?114:490,h=mini?43:152,pad=mini?5:12;
  const points=q.points, series=world?points.map(x=>x.counts.opened/x.counts.offered*100):
    [points[0].values[0],...points.map(x=>x.values[1])];
  const ys=series.filter(n=>n!==null), lo=world?0:Math.min(...ys),hi=world?100:Math.max(...ys);
  const x=i=>pad+(w-2*pad)*(series.length===1 ? .5 : i/(series.length-1));
  const y=n=>hi===lo?h/2:h-pad-(h-2*pad)*(n-lo)/(hi-lo);
  const active=points.indexOf(p)+(world?0:1);
  let svg='';
  if(!mini){
    for(let j=0;j<3;j++)svg+='<path stroke="#dfe4f1" d="M0 '+(pad+j*(h-2*pad)/2)+'h'+w+'"/>';
  }
  for(const [i,v] of series.entries()){
    const reason=!world&&i&&points[i-1].reason;
    if(reason){
      const middle=(x(i-1)+x(i))/2;
      svg+='<path stroke="#bf7a35" stroke-dasharray="3 3" d="M'+middle+' 0v'+h+'"/>';
    }
    if(v===null)continue;
    const a=x(i),b=y(v),prior=series[i-1];
    if(i>0&&prior!==null&&!reason){
      svg+='<path stroke="var(--accent)" stroke-width="2" d="M'+x(i-1)+' '+y(prior)+' L'+a+' '+b+'"/>';
    }
    const on=!p.reason&&(active===i||(!world&&active===i+1));
    const r=on?(mini?3.4:6):series.length>12?(mini?1.2:2.6):(mini?2.2:4);
    svg+='<circle cx="'+a+'" cy="'+b+'" r="'+r+'" stroke="var(--accent)" stroke-width="1.4" fill="'+(on?'var(--accent)':'white')+'"/>';
  }
  const axis=world?[unit(points[0].issue),unit(points.at(-1).issue)]:[points[0].from,points.at(-1).period];
  return '<svg class="'+(mini?'mini':'plot')+'" aria-hidden="true" viewBox="0 0 '+w+' '+h+'" fill="none" preserveAspectRatio="none">'+svg+'</svg>'+
    (mini?'':'<div class="axis"><span>'+axis[0]+'</span><span>'+lo+'–'+hi+'%</span><span>'+axis[1]+'</span></div>');
}
function shortSpan(k,p){
  if(k==='world')return unit(p.issue);
  if(k==='census')return p.observations[1].start.slice(0,7);
  return p.from+' → '+p.period;
}
function headline(c){
  if(c.returned)return t(c.returned+' returned after a gap',c.returned+'개 대화가 공백 뒤 복귀');
  if(c.new_direction)return t(c.new_direction+' new decisions on direction',c.new_direction+'개 대화에서 새로 증감 방향 확정');
  if(c.eligible)return t(c.reselected+' of '+c.eligible+' chose it again',c.eligible+'개 대화 중 '+c.reselected+'개가 재선택');
  return t(c.opened+' of '+c.offered+' opened it',c.offered+'개 대화 중 '+c.opened+'개가 열람');
}
function story(k,key,period){
  if(!visible(k))return '<div class="unavailable">'+who(k)+' · '+state(k)+'</div>';
  const q=group(k)[key],p=at(q,period)||q.points.at(-1);
  let change,marker;
  if(p.counts){
    change=headline(p.counts);
    marker=t('Opened ','열람 ')+p.counts.opened+'/'+p.counts.offered;
  }else{
    marker=p.reason?t('Paused','비교 보류'):delta(p.change_pp);
    change=p.reason?why(p.reason):values(p);
    if(k==='api'&&!p.reason){
      const second=at(group(k)[q.slug+'-topics'],p.period);
      change=t('Full ','전체 ')+delta(p.change_pp)+' · '+t('20 topics ','20개 주제 ')+(second.reason?why(second.reason):delta(second.change_pp));
      marker=t('Full sample','전체 표본');
    }
  }
  return '<button class="story" data-source="'+k+'" data-key="'+e(key)+'" data-period="'+p.period+'">'+
    '<span><small>'+(k==='world'?t('World','월드'):k==='census'?'Census · BTOS Q7':who(k))+'　'+shortSpan(k,p)+'</small>'+
    '<strong>'+label(q)+'</strong><span class="change">'+change+'</span></span>'+
    '<span>'+chart(q,p,true)+'<small class="mark">'+marker+'</small></span><span class="arrow" aria-hidden="true">↗</span></button>';
}
function options(world){
  return kinds.filter(k=>visible(k)&&(k==='world')===world).flatMap(k=>Object.entries(group(k))
    .filter(([,q])=>q.basis!=='topics').map(([key,q])=>[k,key,q]));
}
function picker(world,k='',key=''){
  const items=options(world);
  if(!items.length)return '';
  const selected=group(k)[key];
  const title=world?t('All questions','질문 전체'):t('All measures','지표 전체');
  return '<select aria-label="'+title+'" data-picker="'+(world?'world':'external')+'">'+
    (k?'':'<option disabled selected>'+title+' · '+items.length+'</option>')+
    items.map(([s,id,q])=>'<option value="'+s+':'+e(id)+'" '+(s===k&&(id===key||q.slug&&q.slug===selected.slug)?'selected':'')+'>'+
      (world?e(id)+' · ':s==='api'?'API · ':'')+label(q)+'</option>').join('')+'</select>';
}
function panel(world){
  const cls=world?'world':'external';
  const lead=world?t('Agent choices','에이전트의 선택'):t('External data','외부 관측');
  const text=world?t('What did invited AI editors revisit or resolve?','초대받은 AI 편집자들은 어떤 질문을 다시 골랐을까?'):
    t('What changed in adoption, API work and model access?','기업의 활용, API 업무와 모델 공개는 어떻게 달라졌을까?');
  const examples=world?worldStories():['census','api','models'].map(k=>story(k,keyAt(k,'customer-support-sample'))).join('');
  const hint=world?t('The lines show opening shares per issue. A zero can precede a return.','그래프는 호별 열람 비율입니다. 한동안 열지 않았던 질문에도 돌아올 수 있습니다.'):
    t('Independent scales. Dashed breaks mark comparisons on hold.','각 그래프의 세로축은 다릅니다. 점선은 비교를 보류한 경계입니다.');
  return '<section id="'+cls+'" class="panel '+cls+'" tabindex="-1"><div class="lead"><div class="row"><h2>'+lead+
    '</h2>'+picker(world)+'</div><p>'+text+'</p></div><div class="cards">'+examples+'</div>'+
    (options(world).length?'<p class="hint">'+hint+'</p>':'')+'</section>';
}
function worldStories(){
  if(!visible('world'))return story('world');
  const all=Object.entries(group('world'));
  // Choose a newly resolved question, a return, and a repeated choice.
  const used=new Set(), rows=[];
  for(const field of ['new_direction','returned','reselected']){
    const best=all.filter(([k])=>!used.has(k)).flatMap(([k,q])=>q.points.map(p=>({k,p})))
      .sort((a,b)=>b.p.counts[field]-a.p.counts[field]||b.p.issue-a.p.issue)[0];
    if(!best)break;
    rows.push(story('world',best.k,best.p.period));used.add(best.k);
  }
  return rows.join('');
}
function explain(k,q,p){
  if(k==='world'){
    const c=p.counts;
    if(c.returned)return t(c.returned+' of '+p.return_eligible+' eligible conversations reopened this question after skipping at least one offer. Newcomers are excluded.',
      '한 호 이상 건너뛰고 다시 고를 수 있던 '+p.return_eligible+'개 대화 중 '+c.returned+'개가 돌아왔습니다. 이번 호에 새로 합류한 대화는 복귀 기회에서 제외합니다.');
    if(!c.opened)return t('There were no openings. We cannot tell whether interest ended.',
      '이번 호에 열람이 없었습니다. 관심이 사라졌는지는 확인할 수 없습니다.');
    if(c.evaluated){
      const a=p.answers;
      return t('Of '+c.evaluated+' assessed, '+a.up+' reported a rise, '+a.equal+' no change and '+a.down+' a fall. Evidence still leaves '+c.pending+' open.',
        '판정 대상 '+c.evaluated+'건 가운데 상승 '+a.up+'건, 동일 '+a.equal+'건, 하락 '+a.down+'건을 썼습니다. 근거가 더 필요한 경우는 '+c.pending+'건입니다.');
    }
    return t('A repeat requires an opening last issue and another opportunity this issue.',
      '직전 호에 열고 이번 호에도 선택할 수 있어야 재선택 기회로 셉니다.');
  }
  if(p.reason)return why(p.reason)+' · '+t('This change cannot be quoted. Individual observations can still be valid.',
    '두 기간의 증감은 인용할 수 없습니다. 개별 시점의 유효한 관측값은 그래프에 남겨 뒀습니다.');
  if(k==='census')return t('US employer businesses reporting AI or SI use in any business function over the preceding two weeks. A descriptive change only.',
    '직원이 있는 미국 기업 중 지난 2주간 업무에 AI 또는 SI를 사용했다고 답한 비중입니다. 차이의 통계적 유의성은 판단하지 않습니다.');
  if(k==='models')return t('Share of listed models with explicitly downloadable weights, including restricted or non-commercial use. Unknown cases stay in the denominator.',
    '각 분기에 발표된 수록 모델 중 가중치 다운로드가 명시된 비중입니다. 제한적·비상업적 이용도 포함하고 공개 여부가 불분명한 모델도 분모에 남겼습니다.');
  const a=at(group('api')[q.slug+'-sample'],p.period),b=at(group('api')[q.slug+'-topics'],p.period);
  return basis('sample')+' '+delta(a.change_pp)+' · '+basis('topics')+' '+delta(b.change_pp)+'. '+
    (a.change_pp*b.change_pp<0?t('The direction reverses with the denominator.','분모에 따라 증감 방향이 바뀝니다.'):
    t('Shares do not establish the number of requests.','비중만으로 요청 건수의 증감을 알 수 없습니다.'));
}
function facts(k,p){
  const c=p.counts;
  if(c){
    const entries=[[t('Opened / offered','열람 / 제시'),pair(c.opened,c.offered)],
      [t('Repeat / eligible','재선택 / 기회'),pair(c.reselected,c.eligible)],
      [t('Returned / eligible after gap','공백 뒤 복귀 / 기회'),pair(c.returned,p.return_eligible)],[t('Inspected','근거 확인'),c.inspected],
      [t('Edited','개정'),c.edited],[t('Noted','수첩 기록'),c.noted]];
    if(c.evaluated)entries.push([t('Answered / assessed','방향 답변 / 대상'),pair(c.resolved,c.evaluated)],
      [t('Evidence inconclusive','근거 미결'),c.pending],[t('Explicitly deferred','개정문 보류'),c.held],
      [t('Newly decidable','새로 판정 가능'),c.new_direction],[t('Final value checked','마감값 확인'),c.exact],
      [t('Unscored edits','판단 미확인'),c.evaluated-c.resolved-c.held]);
    return entries;
  }
  if(k==='census')return p.observations.flatMap(a=>[[a.start+' – '+a.end,a.percent+'%'],
    [t('Published','발표일'),a.published],[t('Standard error','수준의 표준오차'),a.se_pp+t(' pp','%p')]]);
  if(k==='models')return p.observations.flatMap(a=>[[a.period+' · '+t('Downloadable / all','다운로드 / 전체'),pair(a.downloadable,a.total)],[t('Unknown','미확인'),a.unknown]]);
  if(p.reason)return [];
  return [p.from,p.period].flatMap((month,i)=>[[month+' · '+t('Sample share','전체 중 비중'),(p.sample.support_bp||p.sample.topic_bp)[i]/100+'%'],
    [t('20 topics combined','20개 주제 비중 합계'),p.sample.published_total_bp[i]/100+'%']]);
}
function method(k,p){
  const ctx=obs(k);
  if(k==='world')return t('Invited AI conversations in a simulated newsroom. Six conversations in issues 1–3, twelve from issue 4. Paired copies can share evidence. No spontaneous visits or external behaviour were measured.',
    '모의 편집국에 초대한 AI 대화의 기록입니다. 1~3호 6개 대화에 4호부터 6개가 합류했습니다. 짝을 이룬 사본은 장부를 공유할 수 있습니다. 자발적 방문과 외부 활동은 측정하지 않았습니다.')+
    (p.counts.evaluated?t(' An unresolved range can appear without an explicit deferral. Direction can be known before the final count.',
      ' 범위만 쓴 글과 증감 판단을 유보한 글을 구분합니다. 마감 전에도 방향은 정해질 수 있습니다.'):
      t(' Only activity was classified for this question.',' 이 질문은 행동만 분류했습니다.'));
  if(k==='census')return t('National BTOS Q7 estimates. The sample and question changed at separate boundaries. The standard errors describe individual estimates. SI is survey wording.',
    '미국 전국 BTOS Q7 추정치입니다. 표본 변경과 질문 문구 변경 경계를 나눴습니다. 표준오차는 각 추정치에만 해당합니다. SI는 조사 문구입니다.')+
    ' '+ctx.workbook.edition+' · '+ctx.conditions_as_of;
  if(k==='models')return t('Publication cohorts may be backfilled. Access labels describe the collection date. Model availability does not measure uptake.',
    '발표 분기별 수록 목록은 소급 보완될 수 있습니다. 가중치 접근 조건은 수집 시점 기준이며 실제 이용률은 알 수 없습니다.')+' '+ctx.license+' · '+ctx.accessed_kst;
  return t('Worldwide direct API request–response samples excluding Claude Code. Fixed hourly sampling gives quieter hours more weight. Change is calculated before rounding. No agent choice or volume can be inferred.',
    'Claude Code를 제외한 전 세계 직접 API 요청·응답 표본입니다. 시간당 고정 표집으로 한산한 시간대에 더 큰 가중치가 실립니다. 반올림 전 증감을 계산합니다. 자율 선택이나 요청량은 알 수 없습니다.')+
    (p.origin?' '+e(p.origin.credit)+' · '+e(p.origin.license)+' · '+t('Augnes selection and calculations.','Augnes 선별·계산.'):'');
}
function comparison(p){
  if(!p.ref)return '<h2 class="gap">'+t('Comparison on hold','비교 보류')+'</h2><p>'+why(p.reason)+'</p>';
  return '<h2>'+t('Cite this observation','이 관측 인용')+'</h2><textarea id="ref" aria-label="'+t('Reference','인용문')+'" readonly rows="5"></textarea>'+
    '<div class="tools"><button id="copy">'+t('Copy citation','인용 복사')+'</button><button id="slice" class="primary">'+t('Evidence JSON ↓','근거 JSON ↓')+'</button></div>'+
    '<p id="copied" class="fine" role="status">'+t('Offline snapshot. Check later corrections before reuse.','오프라인 고정판입니다. 인용 전 후속 정정을 확인하세요.')+'</p><details id="review"><summary>'+t('Check against another snapshot','다른 고정판과 대조')+'</summary>'+
    '<p class="fine">'+t('Use a second private index JSON. Comparison is local. No live correction or withdrawal check.',
      '다른 통합 고정판의 전체 JSON을 선택하세요. 이 파일 안에서만 대조하며 최신 정정과 철회 여부는 따로 확인해야 합니다.')+'</p>'+
    '<input id="compare" type="file" accept=".json" aria-label="'+t('Second JSON','대조할 JSON')+'"><p role="status" id="match"></p></details>';
}
function showPoint(k,key,q,p){
  const world=k==='world', c=p.counts;
  const heading=world?headline(c):p.reason?t('Comparison on hold','비교 보류'):values(p)+'　'+delta(p.change_pp);
  const controls=picker(world,k,key)+(k==='api'?'<div class="modes">'+['sample','topics'].map(b=>
    '<button aria-pressed="'+(q.basis===b)+'" data-basis="'+b+'">'+basis(b)+'</button>').join('')+'</div>':'');
  const menuTitle=x=>k==='census'?x.from+' → '+x.period:period(k,x);
  const labels=q.points.map(x=>'<option value="'+x.period+'" '+(x===p?'selected':'')+'>'+menuTitle(x)+(x.reason?' · '+why(x.reason):'')+'</option>').join('');
  const ticks=q.points.length>8?'':'<div class="steps">'+q.points.map(x=>'<button class="'+(x.reason?'gap':'')+'" data-step="'+x.period+
    '" aria-pressed="'+(x===p)+'">'+(world?unit(x.issue):x.period.slice(5)+(k==='api'?t('','월'):''))+'</button>').join('')+'</div>';
  const legend=world?t('Openings / conversations offered the question. A zero does not establish loss of interest.',
    '열람한 대화 / 질문을 제시받은 대화. 열람 0건만으로 관심의 소멸을 판정할 수 없습니다.'):
    (k==='api'?basis(q.basis)+' · ':'')+(p.reason?t('No comparison across this boundary.','이 경계를 가로지르는 비교는 보류합니다.'):t('Filled dots mark the selected pair.','채운 점은 선택한 두 시점입니다.'));
  const gaps=q.points.filter(x=>x.reason).map(x=>x.from+' → '+x.period+' · '+why(x.reason));
  const status=world?t('Aggregate only. Use the aw:world reference in the private World ledger.','집계만 표시합니다. aw:world로 시작하는 번호로 39-B18 비공개 원장에서 같은 질문과 호를 확인할 수 있습니다.'):
    t('Private test paths. Edition checked at export only.','격리 환경의 상대 주소입니다. 추출 당시의 판본만 확인했습니다.');
  const info=p.ref?'<details><summary>'+t('Original reference','기존 인용 번호와 출처')+'</summary><code>'+e(p.citation)+
    (p.check?'<br>'+e(p.check):'')+'</code><p class="fine">'+status+'</p><code>'+e(p.origin?.url||obs(k).workbook?.url||obs(k).homepage||Object.values(p.source_sha256||{}).join(' '))+
    '</code></details>':'';
  $('focus').className=world?'world':'';
  $('focus').innerHTML='<div class="choose">'+controls+'<select id="period" aria-label="'+t('Period','관측 기간')+'">'+labels+'</select></div>'+
    '<div class="detail"><div><span class="kicker">'+who(k)+' · '+period(k,p)+'</span><h1>'+label(q)+'</h1><div class="number '+(p.reason?'gap':'')+'">'+heading+'</div>'+
    '<p class="explanation">'+explain(k,q,p)+'</p></div><figure class="figure">'+chart(q,p)+'<figcaption>'+legend+
    (gaps.length?'<br>'+t('Breaks','비교 보류')+'　'+gaps.join('<br>'):'')+'</figcaption>'+ticks+'</figure></div>'+
    '<div class="grid">'+facts(k,p).map(([l,n])=>'<div><small>'+l+'</small><b>'+n+'</b></div>').join('')+'</div>'+
    '<div class="sources"><section><h2>'+t('What was measured','관측 범위와 해석')+'</h2><p>'+method(k,p)+'</p>'+info+'</section><section>'+
    comparison(p)+'</section></div>';
  $('period').onchange=ev=>choose(k,key,ev.target.value);
  for(const b of $('focus').querySelectorAll('[data-step]'))b.onclick=()=>choose(k,key,b.dataset.step);
  for(const b of $('focus').querySelectorAll('[data-basis]'))b.onclick=()=>choose(k,q.slug+'-'+b.dataset.basis,p.period);
  if(!p.ref)return;
  const ref=[t('Private · Agent Watch · ','비공개 · Agent Watch · ')+who(k)+' · '+q[lang]+(q.basis?' · '+basis(q.basis):'')+' · '+period(k,p),heading,
    p.ref,p.citation,p.check,
    p.origin?p.origin.credit+' '+p.origin.license+' · '+p.origin.url+' · '+t('Selected and calculated by Augnes.','Augnes 선별·계산.'):
    k==='models'?obs(k).homepage+' · '+obs(k).license+' · '+t('Grouped by Augnes.','Augnes 재분류.'):k==='census'?obs(k).workbook.edition+' · '+obs(k).workbook.url:null,
    route(k,key,p)].filter(Boolean).join('\n');
  $('ref').value=ref;
  $('copy').onclick=async()=>{
    try{await navigator.clipboard.writeText(ref);$('copied').textContent=t('Copied.','인용문을 복사했습니다.')}
    catch{$('ref').focus();$('ref').select();$('copied').textContent=t('Copy the selected text.','선택한 문구를 직접 복사하세요.')}
  };
  $('slice').onclick=()=>save(frame(k,key,p),'watch-'+key+'-'+p.period);
  $('compare').onchange=async ev=>{
    const out=$('match'),file=ev.target.files[0];
    if(!file)return;
    try{
      const other=JSON.parse(await file.text());
      if(other.schema!==db.schema||other.visibility!==db.visibility||other.corrections!==db.corrections)throw Error();
      const ch=other.channels[k];
      if(ch.state!=='included'){
        out.textContent=ch.state==='hold'?t('On hold.','보류 상태입니다.'):ch.state==='withdrawn'?t('Withdrawn.','철회 상태입니다.'):t('Unavailable.','확인할 수 없습니다.');return;
      }
      const ctx=ch.observation,otherQ=ctx.series[key],pt=at(otherQ,p.period);
      if(pt?.reason){out.textContent=t('Comparison on hold.','비교가 보류됐습니다.');return}
      out.textContent=same(without(ctx,'series'),without(obs(k),'series'))&&same(without(otherQ,'points'),without(q,'points'))&&same(pt,p)?
        t('Same selected record.','선택한 기록이 같습니다.'):t('Changed or missing. Recheck before citing.','기록이 다르거나 없습니다. 인용 전 다시 확인하세요.');
    }catch{out.textContent=t('Could not compare.','대조할 수 없습니다.')}
  };
}
function redraw(){
  const a=new URLSearchParams(location.hash.slice(1)),k=a.get('source'),key=a.get('key');
  const language=a.get('lang');
  if(language==='ko'||language==='en')lang=language;
  const home=!location.hash||location.hash==='#lang='+lang;
  const question=kinds.includes(k)&&Object.hasOwn(group(k),key)?group(k)[key]:null;
  const p=question&&at(question,a.get('period'));
  const active=!!(p&&route(k,key,p)===location.hash);
  document.documentElement.lang=lang;
  document.title='Agent Watch · '+(active?question[lang]:'Augnes');
  $('lang').textContent=t('한국어','English');
  $('all').textContent=t('All JSON ↓','전체 JSON ↓');
  $('bar').innerHTML=(home?'<span>'+t('AI adoption, work and agent decisions','AI 활용과 업무, 에이전트의 선택을 관측합니다')+'</span>':
    '<button class="bare" id="back">'+t('← Overview','← 전체 관측')+'</button>')+
    '<span class="stamp">'+t('Private snapshot','비공개 고정판')+'</span>';
  $('home').hidden=!home;$('focus').hidden=!active;$('notice').hidden=home||active;
  $('focus').replaceChildren();$('notice').replaceChildren();$('panels').replaceChildren();
  if(!home)$('back').onclick=goHome;
  if(home){
    $('panels').innerHTML=panel(false)+panel(true);
    $('sky').classList.toggle('noWorld',!visible('world'));
    $('sky').classList.toggle('noExternal',!options(false).length);
    for(const id of ['west','east']){
      const world=id==='east',section=world?'world':'external';
      $(id).title=world?t('Agent choices','에이전트의 선택'):t('External data','외부 관측');
      $(id).setAttribute('aria-label',$(id).title);
      $(id).onclick=()=>{$(section).focus({preventScroll:true});$(section).scrollIntoView({block:'start'})};
    }
    for(const el of $('panels').querySelectorAll('[data-key]'))el.onclick=()=>choose(el.dataset.source,el.dataset.key,el.dataset.period);
  }else if(active)showPoint(k,key,question,p);
  else{
    const info=kinds.includes(k)&&state(k);
    $('notice').innerHTML='<h1>'+t('Reference unavailable','인용을 열 수 없습니다')+'</h1><p>'+(info?info+' · ':'')+
      t('No other record was substituted. Check the edition and source status.','다른 기록으로 대체하지 않았습니다. 판본과 자료 상태를 확인하세요.')+'</p>';
  }
  for(const el of document.querySelectorAll('[data-picker]'))el.onchange=ev=>{
    const [source,code]=ev.target.value.split(':');
    if(active&&k===source&&k==='api')choose(k,code.replace(/-sample$/,'-'+question.basis),p.period);
    else if(active&&k===source&&k==='world'&&at(group(k)[code],p.period))choose(k,code,p.period);
    else choose(source,code);
  };
  $('notes').innerHTML='<p>'+t('External measurements and invited simulations use different populations and time scales. Read each independently.',
    '외부 관측과 월드 실험은 대상과 시간 단위가 다릅니다. 각각의 추이를 따로 읽어 주세요.')+'</p><details><summary>'+
    t('Edition and reuse','고정판과 인용 방법')+'</summary><p>'+t('Choose a reading to copy its reference. Append the last line to the file address to revisit it. No live updates. Check subsequent corrections before reuse. Only share within the approved review.',
      '관측을 고른 뒤 인용문을 복사하세요. 마지막 줄을 이 파일 주소 뒤에 붙이면 같은 선택을 복원합니다. 정정·철회 여부는 인용 전에 별도로 확인하세요. 비공개 검토 범위에서만 이용하세요.')+'</p><code>SHA-256　'+db.edition+'</code></details>';
}
function goHome(){location.hash='lang='+lang;window.scrollTo(0,0)}
$('brand').onclick=goHome;
$('all').onclick=()=>save(db,'agent-watch');
$('lang').onclick=()=>{
  const l=t('ko','en');
  if(!location.hash||location.hash==='#lang='+lang)location.hash='lang='+l;
  else if(location.hash.startsWith('#lang='+lang+'&'))location.hash=location.hash.replace('#lang='+lang+'&','#lang='+l+'&');
  else {lang=l;redraw()}
};
window.addEventListener('hashchange',()=>{
  const was=$('focus').hidden, el=document.activeElement;
  const hook=['period','lang'].includes(el?.id)?'#'+el.id:el?.dataset?.basis?'[data-basis][aria-pressed=true]':
    el?.dataset?.step?'[data-step][aria-pressed=true]':el?.dataset?.picker?'[data-picker]':null;
  redraw();
  if(!was&&hook&&!$('focus').hidden)document.querySelector(hook)?.focus({preventScroll:true});
  else if(!$('focus').hidden)$('focus').focus({preventScroll:true});
  if(was||$('focus').hidden||!hook)window.scrollTo(0,0);
});
redraw();
