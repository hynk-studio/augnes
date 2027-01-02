import { locales, messages, translate } from '../../../design/i18n/catalogue.mjs';
import archive from './news-watch-ai-history.json';
import { featuredCase } from './news-watch-story';
import { loungeActivities, palmerActivity } from './public-activities';
import { studySearchIndex } from './public-research';
import { newsWatchStartPath } from './public-shell';
import { directoryTerm, type readDirectory } from './project-directory';

type Project = Awaited<ReturnType<typeof readDirectory>>['projects'][number];
type Field = 'id'|'title'|'publisher'|'label'|'text'|'question'|'keywords'|'purpose'|'listing';
type Match = {field:Field; value:string; exact:boolean; observation?:string};
export type DiscoveryItem = {
  kind:'study'|'news'|'activity'|'project'|'request';
  id:string; title:string;
  match:Match;
  evidence:{url:string; edition?:string|number; publisher?:string; date?:string};
  action:{kind:'read'|'try'|'view_project'|'read_terms'; href:string};
};

function normalize(value:string) {
  return value.normalize('NFKC').trim().toLowerCase().replace(/\s+/gu,' ');
}

function labels(...keys:(keyof typeof messages)[]) {
  return keys.flatMap(key=>locales.map(({tag})=>translate(tag,key)));
}

function fields(field:Field,...values:string[]) {
  return values.map(value=>({field,value,key:normalize(value)}));
}
type Index = (ReturnType<typeof fields>[number] & {observation?:string})[];

// Index the same released labels once, without putting translation tables
// or the archive in a search response. Connect sometimes adds a project name.
const connect = {
  watch:'connect.fallingwaterWatchTwoClips', play:'connect.codaBridgeFlipOneBeat',
  check:'connect.codaBridgeTestAClaim',
} as const;
const activities = loungeActivities.map(a=>({
  activity:a,
  index:[
    ...fields('id',a.id,'lounge-'+a.id),
    ...fields('title',a.title),
    ...fields('label',...labels(`explore.${a.id}`,`explore.${a.id}Format`,'explore.lounge'),
      ...(a.id==='check'?[]:labels(`explore.${a.id}InLounge`)),
      ...labels(connect[a.id]).flatMap(label=>[label,label.slice(label.indexOf('·')+1).trim()])),
    ...fields('question',...labels(`explore.${a.id}Prompt`,`explore.${a.id}Next`)),
    ...fields('text',a.project,a.format,a.prompt),
  ],
}));
const studies = studySearchIndex.map(({study,text,observations,initial,edition})=>{
  const palmer=study.url===palmerActivity.path.split('#')[0];
  const id=study.url.split('/').pop()!;
  const index=[
    ...fields('id',id,study.url,...(palmer?[palmerActivity.id]:[])),
    ...fields('title',study.subject,study.question),
    ...fields('label',...(palmer?labels('palmer.palmerPenguins','palmer.doPenguinsWithDeeperBillsTendToBe',
      'connect.palmerPenguinsReviewAStudy'):id==='openrefine-recipes'?labels('demo.example'):[])),
    ...fields('text',...text),
    ...observations.map(row=>({...fields('text',row.text)[0],observation:row.id})),
  ];
  return {id,study,initial,edition,index};
});
const historyLabels=labels('explore.history','explore.graph').map(normalize);
const sources=archive.nodes.map(node=>{
  const question=archive.questions.find(q=>q.id===node.id);
  const index=[
    ...fields('id',node.id),
    ...fields('title',node.title),
    ...fields('publisher',node.source),
    ...fields('label',...(node.id===featuredCase.question?labels('home.watchStory','home.watchStudy'):[])),
    ...fields('question',...(question?[question.question]:[])),
    ...fields('text',node.summary),
  ];
  return {node,index};
});

// Require a word start for Latin terms. An acronym such as METR cannot
// match millimetre or AlphaGeometry. Keep unsegmented Asian text searchable.
function hasTerm(value:string,term:string) {
  if (!/^[a-z0-9]/.test(term)) return value.includes(term);
  for (let i=value.indexOf(term);i>=0;i=value.indexOf(term,i+1)) {
    if (i && /[\p{L}\p{N}]/u.test(value[i-1])) continue;
    if (term.length>4 || !/[a-z0-9]/.test(value[i+term.length]??'')) return true;
  }
  return false;
}

function match(index:Index,query:string,includes=hasTerm):Match|null {
  const exact=index.find(f=>f.key===query);
  if(exact)return {field:exact.field,value:exact.value,exact:true,observation:exact.observation};
  const terms=query.split(' ');
  const matches=terms.map(term=>index.find(f=>f.field!=='id' && includes(f.key,term)));
  if(matches.some(f=>!f))return null;
  const first=matches[0]!;
  return {field:matches.every(f=>f!.field===first.field)?first.field:'text',
    value:[...new Set(matches.map(f=>f!.value))].join(' · '),exact:false,
    observation:matches.find(f=>f!.observation)?.observation};
}

function priority(reason:Match) {
  if(reason.field==='id')return 0;
  if(reason.exact)return 1;
  return reason.field==='text'?3:2;
}

export function historyMatches(query:string) {
  return !query || historyLabels.includes(query) || query.split(/[ -]+/).every(term=>
    ['ai','history','news','watch','timeline','graph','artificial','intelligence'].includes(term));
}

export function searchPublicText(query:string,recipient:boolean,open:boolean) {
  const items:DiscoveryItem[]=[];
  const results:(typeof studies[number]['study'])[]=[];
  let observation:string|undefined;
  if(!open)for(const {id,study,initial,edition,index} of studies) {
    const reason=query?match(index,query):null;
    if(query && !reason)continue;
    results.push(study);
    if(reason) {
      const row=reason.observation??initial;
      observation??=row;
      items.push({kind:'study',id,title:study.subject,match:reason,
        evidence:{url:study.url+'#observation-'+row,edition},action:{kind:'read',href:study.url}});
    }
  }
  const news:DiscoveryItem[]=[];
  if(recipient && query && !open) {
    for(const {activity,index} of activities) {
      const reason=match(index,query);
      if(reason)items.push({kind:'activity',id:activity.id,title:activity.title,match:reason,
        evidence:{url:activity.path},action:{kind:'try',href:activity.path}});
    }
    for(const {node,index} of sources) {
      const reason=match(index,query);
      if(!reason)continue;
      const url=newsWatchStartPath+'#'+node.id;
      const story=reason.field==='label' && node.id===featuredCase.question;
      news.push({kind:'news',id:node.id,title:node.title,match:reason,
        evidence:{url,edition:archive.asOf,publisher:node.source,date:node.date},
        action:{kind:'read',href:story?featuredCase.home:url}});
    }
  }
  news.sort((a,b)=>priority(a.match)-priority(b.match));
  items.push(...news.slice(0,12));
  return {studies:results,observation,items,newsCount:news.length};
}

// Work only with the already authorized, paged public projection. A title,
// related exercise or link to a result cannot establish an opening.
export function projectItem(project:Project,query:string):DiscoveryItem {
  const question=project.request_title && project.request_title!==project.name
    ? project.request_title : project.open_question;
  const request=project.request_url;
  const requestId=request?.split('/').pop();
  const index=[
    ...fields('id',project.id,...(requestId?[requestId]:[])),
    ...fields('title',project.name),
    ...fields('question',...(question?[question]:[])),
    ...fields('keywords',project.keywords),
    ...fields('purpose',project.purpose),
  ];
  const reason=query && match(index,query,directoryTerm);
  return {
    kind:request?'request':'project',id:requestId??project.id,title:question??project.name,
    match:reason || {field:'listing',value:project.name,exact:false},
    evidence:{url:project.project_url,edition:project.revision},
    action:request?{kind:'read_terms',href:request}:{kind:'view_project',href:project.project_url},
  };
}

export function rankResults(items:DiscoveryItem[]) {
  return items.sort((a,b)=>priority(a.match)-priority(b.match));
}
