import { foldMark } from './fold-graphics';
import { messages } from '../../../design/i18n/catalogue.mjs';
import { collaborationLinks, collaborationView } from './collaboration-guide';
import { talkDiscovery } from './lounge-store';
import { beatShortcut, lounge } from './public-lounge';
import { staticNavigation } from './public-navigation';
import { localSetup, newsWatchPath, newsWatchStartPath, publicFooter, publicHeader, publicMeta } from './public-shell';
import { studyPath } from './agentic-review-site';
import { directoryEnabled, openRequestEnabled, requestOrigin, type Environment } from './access';
import { fail, Refusal } from './contract';
import { escape } from './page';
import { projectDiscovery } from './public-project';
import { sharedPageMeta } from './public-project-page';
import { directoryQuery, readDirectoryPage } from './project-directory';
import { directoryItems, intakeMessages, publicSearch } from './project-directory-page';
import { featuredResearchExample, renderSpecimen, studySpecimen } from './public-research';
import { historyMatches, projectItem, rankResults, searchPublicText, type DiscoveryItem } from './public-discovery';

function querySuffix(params:URLSearchParams):string {
  return params.size?'?'+params.toString():'';
}

async function exploreDirectory(env:Environment,params:URLSearchParams,recipient:boolean,showApps:boolean) {
  if(!directoryEnabled(env))return null;
  const suffix=querySuffix(params);
  const links={html:'/public-projects'+suffix,json:'/public-projects.json'+suffix};
  const settings=recipient && !requestOrigin(env)?{...env,REQUEST_APPLICATION_MODE:undefined}:env;
  try {
    const {projects,next,intakeUnavailable}=await readDirectoryPage(settings,params,showApps);
    const after=new URLSearchParams(params);
    if(next)after.set('cursor',next);
    return {...links,status:'available' as const,projects,...(intakeUnavailable?{intake_unavailable:true}:{}),
      next:next?{html:'/public-projects'+querySuffix(after),json:'/public-projects.json'+querySuffix(after)}:null};
  } catch(error) {
    if(error instanceof Refusal && error.status<500)throw error;
    return {...links,status:'unavailable' as const,projects:[],next:null};
  }
}

export async function publicExplore(env:Environment,params:URLSearchParams,recipient:boolean,html=false) {
  if(params.has('cursor'))fail('invalid_directory_query',400);
  const {query,open}=directoryQuery(params);
  const {studies,observation,items,newsCount}=searchPublicText(query,recipient,open);
  const reading=open?null:query?studies[0]?.url:featuredResearchExample.url;
  const directory=await exploreDirectory(env,params,recipient,html && !open);
  // A separate collection shortcut, never a study or an open project request.
  const history = recipient && historyMatches(query);
  const projects=directory?.projects??[];
  if(query || open)items.push(...projects.map(p=>projectItem(p,query)));
  const recruitment=!directory?'directory_disabled':directory.status==='unavailable' || directory.intake_unavailable
    ? 'unavailable' : !openRequestEnabled(env,recipient)?'intake_disabled':
    projects.some(p=>p.request_url)?'open':directory.next?'more_pages':
    query && !projects.length?'no_matching_requests':'none_listed';
  const status=!query && !open?'browse':items.length?'found':history && !open?'collection':
    recruitment==='unavailable'?'unknown':open && !openRequestEnabled(env,recipient)?'disabled':'no_match';
  return {
    schema:'augnes.public-explore.v1',query:params.get('q')??'',open_requests_only:open,
    discovery:{status,recruitment,items:rankResults(items),news_count:newsCount},
    ai_history:history?{title:'AI history',html:newsWatchStartPath,json:newsWatchStartPath+'.json'}:undefined,
    project_overview:directory?projectDiscovery:null,
    search:{url_template:'/explore.json{?q}',open_requests_template:directory?'/explore.json?open=1{&q}':null},
    studies,specimen:reading?studySpecimen(reading,observation):null,
    directory,
    lounge_talk:recipient && !query && !open ? await talkDiscovery(env):undefined,
    collaboration_guide:collaborationLinks,
  };
}
type Catalogue=Awaited<ReturnType<typeof publicExplore>>;

function unfiltered(data:Catalogue) {
  return !data.query && !data.open_requests_only;
}

export function showsLounge(data:Catalogue, recipient:boolean) {
  return recipient && unfiltered(data);
}

export function exploreSearch(hasDirectory:boolean, selection?:Pick<Catalogue,'query'|'open_requests_only'>):string {
  const {query = '', open_requests_only:open = false} = selection ?? {};
  const label=open && hasDirectory?'Search open questions':'Search public work';
  // The home form has no scope links. On Explore the active view supplies
  // the filter, with a hidden open=1 only when searching open questions.
  return publicSearch('/explore', label, query, open, hasDirectory && (!selection || open));
}

function matchNote(item?:DiscoveryItem) {
  if(!item || item.match.field==='listing')return '';
  const {field,value}=item.match;
  const label=field==='publisher'?messages['explore.matchPublisher']:field==='id'?messages['explore.matchId']:
    field==='label'?messages['explore.matchLabel']:field==='title'?messages['explore.matchTitle']:messages['explore.matchText'];
  return `<p class="hint"><span>${label}</span> · <bdi translate="no">${escape(value)}</bdi></p>`;
}

function activityResults(items:DiscoveryItem[],count:number) {
  const news=items.filter(i=>i.kind==='news');
  const lounge=items.filter(i=>i.kind==='activity');
  const section=(title:string,rows:DiscoveryItem[],total=rows.length)=>rows.length?
    `<section><h2>${title} <span class="result-count">${rows.length}${total>rows.length?' / '+total:''}</span></h2>
      <ul class="study-list">${rows.map(item=>{
        const {evidence,action}=item;
        const source=evidence.publisher?
          `${evidence.publisher} · ${evidence.date} · ${item.id} · ${evidence.edition}`:item.id;
        return `<li><span class="record-context" translate="no">${escape(source)}</span>
          <a href="${escape(action.href)}"${item.kind==='news'?' translate="no" lang="en"':''}>${escape(item.title)}</a>
          ${matchNote(item)}
          ${evidence.url!==action.href?`<p><a href="${escape(evidence.url)}">Read the cited observation</a></p>`:''}</li>`;
      }).join('')}</ul>
      ${total>rows.length?`<p class="hint">${messages['explore.moreSources']}</p>
        <a href="${newsWatchStartPath}">Explore the News Watch graph</a>`:''}</section>`:'';
  return section('Lounge',lounge)+section('News Watch',news,count);
}

export function publicExplorePage(data:Catalogue,env:Environment,params:URLSearchParams,entryPath?:string,
  enrollment?:{ start_url:string|null; message:string }|null):string {
  const {studies,directory,query,open_requests_only:open}=data;
  const {items,recruitment,news_count}=data.discovery;
  const activities=activityResults(items,news_count);
  function studyNote(url:string) {
    const hit=items.find(i=>i.kind==='study' && i.action.href===url);
    return hit?`${matchNote(hit)}<p><a href="${escape(hit.evidence.url)}">Read the cited observation</a></p>`:'';
  }
  const machine=escape('/explore.json'+querySuffix(params));
  const startProject=enrollment?.start_url?`<p class="public-actions"><a class="action-link" href="${escape(enrollment.start_url)}">Start a project</a>
    ${escape(enrollment.message)}</p>`:'';
  const resultsLink=`<a href="${machine}" type="application/json">Read these results as JSON</a>`;
  const studyList=studies.length?`<ul class="study-list">${studies.map(study=>`<li>
    <span class="record-context" translate="no" lang="en" dir="ltr">${foldMark('source')}${study.subject}</span>
    <a href="${study.url}" translate="no" lang="en" dir="ltr">${study.question}</a>
    ${studyNote(study.url)}
    <p translate="no" lang="en" dir="ltr">${study.finding}</p>
    ${study.url===studyPath?`<p class="study-options"><a href="${study.url}#review-study">Review the claims</a>
      <a href="${study.url}#resume-review">Saved review and files</a></p>`:''}</li>`).join('')}</ul>`
    :'<p>No published studies match this search.</p>';
  const projects=directory?.projects??[];
  const showLounge=showsLounge(data,!!entryPath);
  // Without a directory there is no All public work tab to exit the open view.
  const clearSearch = query || (open && !directory)
    ? `<a href="${open && directory ? '/explore?open=1' : '/explore'}">Clear search</a>` : '';
  const emptyProjects=open?'No matching projects have an open contribution request.':query.trim()?'No listed projects match this search.':'No projects are listed yet.';
  const projectResults=!directory?'<p>This site has no public project directory.</p>':
    directory.status==='unavailable'?`<div class="notice warning"><strong>The public project directory could not be loaded.</strong>
      <p>Project matches are unknown.</p><a href="/explore${escape(querySuffix(params))}">Try the search again</a></div>`:
    projects.length?directoryItems(projects,{heading:'h3',withActivities:!!entryPath,questionsFirst:open,
      note:p=>matchNote(items.find(i=>i.evidence.url===p.project_url)),
      intakeUnavailable:recruitment==='unavailable'}):'<p>'+emptyProjects+'</p>';
  const history = entryPath && data.ai_history;
  const empty = !studies.length && !projects.length && !activities && directory?.status !== 'unavailable';
  const emptyHeading = open ? (data.discovery.status==='disabled' ? 'Request listings are not available here' : 'No open requests in this selection')
    : messages['explore.noPublicMatches'];
  const emptyHelp = !open ? 'Try fewer words or a broader topic.'
    : directory ? 'Choose All public work to include published studies.' : 'Clear this search to include published studies.';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
  ${publicMeta}<title>Explore · Augnes</title><link rel="stylesheet" href="/auth/style.css">
  ${sharedPageMeta(env,open?'/explore?open=1':'/explore',open?'Open questions':'Explore public work',
    open?'Find public questions accepting contributions.':'Explore published studies and public projects on Augnes.')}
  <link rel="alternate" type="application/json" href="${machine}"></head>
  <body class="public-page explore-page">${publicHeader({env, active:'explore', surface:'explore', recipient:!!entryPath})}
  <main class="public-entry${open?' questions-view':''}" id="main" tabindex="-1">
  <div class="public-title"><h1>${open?'Open questions':'Explore public work'}</h1>
    ${history?`<a class="explore-history" href="${history.html}">
      <svg width="44" height="32" viewBox="0 0 44 32" fill="currentColor" aria-hidden="true">
        <path d="M4 20 16 6 27 24 40 12M4 20 27 24M16 6 40 12" stroke="currentColor" fill="none"/>
        <circle cx="4" cy="20" r="3"/><circle cx="16" cy="6" r="4"/>
        <circle cx="27" cy="24" r="5"/><circle cx="40" cy="12" r="3"/>
      </svg>
      <span><strong>${history.title}</strong><small>Explore the News Watch graph</small></span>
      <span aria-hidden="true">→</span></a>`:''}
  </div>
  ${directory?`<nav class="explore-views" aria-label="Explore views">
    <a href="/explore${query?'?q='+encodeURIComponent(query):''}"${open?'':' aria-current="page"'}>All public work</a>
    <a href="/explore?open=1${query?'&amp;q='+encodeURIComponent(query):''}"${open?' aria-current="page"':''}>${foldMark('question')}Open questions</a>
    </nav>`:''}
  ${open?'<p>Read without signing in. Each request lists who can apply.</p>':''}
  <div class="explore-browse">
    <div class="search-tools">${exploreSearch(!!directory,data)}
      ${clearSearch}</div>
    ${staticNavigation}
    ${showLounge && (studies.length || projects.length) ? `<nav class="explore-jumps" aria-label="Jump to results">
      ${studies.length?'<a href="#study-results">Studies</a>':''}
      ${projects.length?'<a href="#project-results">Projects</a>':''}
      <a href="#lounge">Lounge</a>
      ${beatShortcut}
    </nav>` : ''}
    ${open?'':startProject}
  </div>
  ${showLounge ? lounge(env,projects,!!data.lounge_talk) : ''}
  ${recruitment==='unavailable' && directory?.status==='available'?`<p class="notice warning">${intakeMessages.unavailable}</p>`:''}
  ${!open && recruitment==='intake_disabled'?'<p class="hint">Request listings are not available here</p>':''}
  ${empty && !directory && !open?'<p class="hint">This site has no public project directory.</p>':''}
  ${activities}
  ${empty && history && !open ? '' : empty ? `<section class="notice" aria-labelledby="empty-heading">
    <h2 id="empty-heading">${emptyHeading}</h2>
    <p>${emptyHelp}</p>
    <div class="public-actions">
      <a href="/explore?q=bills">Try the penguin study example</a></div></section>` : `
  <div class="explore-catalog">
    ${open || (activities && !studies.length)?'':`<section aria-labelledby="study-results">
      <h2 id="study-results" tabindex="-1">Published studies <span class="result-count">${studies.length}</span></h2>
      <p class="hint">Examples to explore at your own pace. Look for an open request to contribute.</p>${studyList}
    </section>`}
    <section aria-labelledby="project-results">
      <h2 id="project-results" tabindex="-1">${open?'Open requests':'Listed projects'}${directory?.status === 'available'
        ? ` <span class="result-count">${projects.length}${directory.next ? ' on this page' : ''}</span>` : ''}</h2>
      ${projectResults}
      ${directory?.next?'<p><a rel="next" href="'+escape(directory.next.html)+'">Next projects</a></p>':''}
      ${directory?'<p><a href="'+escape(directory.html)+'">Browse the project directory</a></p>':''}
    </section>
    ${data.specimen?renderSpecimen(data.specimen):''}
  </div>`}${unfiltered(data) ? collaborationView : ''}
  ${entryPath?`<section class="entry-choice" aria-labelledby="own-work"><h2 id="own-work">Start your own work</h2>
    ${open?startProject:''}
    ${empty ? '' : '<p>Sign in to save revisions online.</p>'}
    <div class="public-actions">
      <a href="${newsWatchPath}">Draft in News Watch without signing in</a>
      ${empty ? '<a href="/connect#projects">Web and agent project options</a>' : '<a href="/#private-work">Check project access</a>'}
      ${localSetup}</div>
    ${enrollment && !enrollment.start_url ? `<p class="hint">${escape(enrollment.message)}</p>` : ''}
    <p><a href="${entryPath}" type="application/json">Public entry (JSON)</a></p></section>`:''}
  <p>${resultsLink}</p>
  </main>${publicFooter()}</body></html>`;
}
