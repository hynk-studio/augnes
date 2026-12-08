import { directoryEnabled, requestOrigin, type Environment } from './access';
import { fail, Refusal } from './contract';
import { escape } from './page';
import { directoryQuery, readDirectory } from './project-directory';
import { directoryItems } from './project-directory-page';
import { featuredResearchExample, findPublicStudies, publicHeader, renderSpecimen, studySpecimen } from './public-research';

function querySuffix(params:URLSearchParams):string {
  return params.size?'?'+params.toString():'';
}

async function exploreDirectory(env:Environment,params:URLSearchParams,recipient:boolean) {
  if(!directoryEnabled(env))return null;
  const suffix=querySuffix(params);
  const links={html:'/public-projects'+suffix,json:'/public-projects.json'+suffix};
  const settings=recipient && !requestOrigin(env)?{...env,REQUEST_APPLICATION_MODE:undefined}:env;
  try {
    const {projects,next}=await readDirectory(settings,params);
    const after=new URLSearchParams(params);
    if(next)after.set('cursor',next);
    return {...links,status:'available' as const,projects,
      next:next?{html:'/public-projects'+querySuffix(after),json:'/public-projects.json'+querySuffix(after)}:null};
  } catch(error) {
    if(error instanceof Refusal && error.status<500)throw error;
    return {...links,status:'unavailable' as const,projects:[],next:null};
  }
}

export async function publicExplore(env:Environment,params:URLSearchParams,recipient:boolean) {
  if(params.has('cursor'))fail('invalid_directory_query',400);
  const {query,open}=directoryQuery(params);
  const studies=open?[]:findPublicStudies(query);
  const reading=open?null:query?studies[0]?.url:featuredResearchExample.url;
  const directory=await exploreDirectory(env,params,recipient);
  return {
    schema:'augnes.public-explore.v1',query:params.get('q')??'',open_requests_only:open,
    search:{url_template:'/explore.json{?q}',open_requests_template:directory?'/explore.json?open=1{&q}':null},
    studies,specimen:reading?studySpecimen(reading):null,
    directory,
  };
}
type Catalogue=Awaited<ReturnType<typeof publicExplore>>;

export function exploreSearch(hasDirectory:boolean,query='',open=false):string {
  const label=hasDirectory?'Search published studies or listed projects':'Search published studies';
  return `<form action="/explore" method="get" role="search" aria-label="Search public work" class="explore-search">
    <label for="explore-query">${label}</label>
    <input id="explore-query" type="search" name="q" value="${escape(query)}" maxlength="120">
    ${hasDirectory?'<label><input type="checkbox" name="open" value="1"'+(open?' checked':'')+'>Only projects with an open contribution request</label>':''}
    <div class="actions"><button class="primary" type="submit">Search public work</button></div>
  </form>`;
}

export function publicExplorePage(data:Catalogue,env:Environment,params:URLSearchParams,entryPath?:string):string {
  const {studies,directory,query,open_requests_only:open}=data;
  const machine='/explore.json'+querySuffix(params);
  const studyList=studies.length?`<ul>${studies.map(study=>`<li><a href="${study.url}">${study.question}</a>
    <span class="record-context">${study.subject}</span><p>${study.finding}</p></li>`).join('')}</ul>`
    :'<p>No published studies match this search.</p>';
  const projects=directory?.projects??[];
  const emptyProjects=open?'No matching projects have an open contribution request.':query.trim()?'No listed projects match this search.':'No projects are listed yet.';
  const projectResults=!directory?'<p>This site has no public project directory.</p>':
    directory.status==='unavailable'?'<p>The public project directory could not be loaded.</p>':
    projects.length?directoryItems(projects,'h3'):'<p>'+emptyProjects+'</p>';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Explore public work · Augnes</title><link rel="stylesheet" href="/auth/style.css">
  <link rel="alternate" type="application/json" href="${escape(machine)}"></head><body>${publicHeader(env,true,true)}
  <main class="public-entry"><div class="entry-feature"><div><h1>Explore public work</h1>
  ${exploreSearch(!!directory,query,open)}${query||open?'<p><a href="/explore">Clear search</a></p>':''}</div>${data.specimen?renderSpecimen(data.specimen):''}</div>
  <div class="explore-catalog">${open?'':'<section aria-labelledby="study-results"><h2 id="study-results">Published studies</h2>'+studyList+'</section>'}
  <section aria-labelledby="project-results"><h2 id="project-results">${open?'Projects with open requests':'Listed projects'}</h2>
  ${projectResults}${directory?.next?'<p><a rel="next" href="'+escape(directory.next.html)+'">Next projects</a></p>':''}
  ${directory?'<p><a href="'+escape(directory.html)+'">Browse the project directory</a></p>':''}</section></div>
  <p><a href="${escape(machine)}" type="application/json">Read these results as JSON</a>${entryPath?' · <a href="'+entryPath+'" type="application/json">Public entry (JSON)</a>':''}</p>
  </main></body></html>`;
}
