import { conversationsEnabled, type Access } from './access';
import { escape } from './page';
import type { ownerListing } from './project-directory';
import { listingEditorFile } from './project-listing-assets';
import { findingKinds, overviewLimit, resourceKinds, type ListingMaterial, type ProjectMilestone, type ProjectResource } from './project-overview';
import { languagePicker } from './web-language';
import { appearanceButton, appearanceHead } from './web-appearance';
import { workspaceAssetRoot } from './workspace-brand';

type OwnerListing = Awaited<ReturnType<typeof ownerListing>>;
export interface ListingFeedback {
  kind: 'validation' | 'conflict';
  message: string;
  field?: string;
  draft?: ListingMaterial;
}
interface ListingOptions {
  publicUrl?: string;
  preview?: string;
  draft?: ListingMaterial;
}

const labels:Record<string,string> = {
  name:'Public project name', purpose:'Project introduction', keywords:'Search keywords',
  result_url:'Main result link', publication_id:'Published request link or ID',
  goal:'Main question or goal', background:'Why this matters', status:'Current status',
  highlight:'Key result', uncertainty:'What remains uncertain', next_question:'Next question',
  kind:'Type', label:'Resource name', url:'Public link', format:'Format', version:'Version or edition',
  terms:'Terms of use', directions:'How to find it inside the site or app',
  title:'Entry title', date:'Date', question:'Question or goal', work:'What you did',
  finding:'Type of finding', observation:'Result or interpretation', decision:'What you decided and why', limits:'Limits and uncertainties',
  resources:'Related resources', request_focus:'History entry to review',
};

function fieldName(path:string) {
  const parts=path.split('.'), field=labels[parts.at(-1)!] ?? 'Selected text';
  if(parts[2]==='resources' || parts[2]==='history')
    return (parts[2]==='resources'?'Resource ':'History entry ')+(Number(parts[3])+1)+' · '+field;
  return field;
}

function unsavedEntry(draft:ListingMaterial) {
  const {overview,...base}=draft;
  const pairs=(values:Record<string,unknown>)=>Object.entries(values).map(([k,v])=>
    v ? `<dt>${escape(labels[k])}</dt><dd class="note-text">${escape(v)}</dd>` : '').join('');
  const {history=[],resources=[],...text}=overview??{};
  return `<details><summary>Compare your unsaved entry</summary>
    <dl>${pairs({...base,...text})}</dl>
    ${resources.map(({id,kind,...info},i)=>`<h3>Resource ${i+1}</h3><dl>${pairs({kind:resourceKinds[kind],...info})}</dl>`).join('')}
    ${history.map((item,i)=>`<h3>History entry ${i+1}</h3><dl>${pairs({...item,request_focus:item.request_focus?'Selected':'',
      finding:item.finding && findingKinds[item.finding],
      resources:item.resources.map(id=>'Resource '+(resources.findIndex(r=>r.id===id)+1)).join(', ')})}</dl>`).join('')}
  </details>`;
}

function note(key:string,value:string|undefined, prefix='', rows=2,max=500) {
  return `<label>${labels[key]}<textarea name="${prefix}${key}" rows="${rows}" maxlength="${max}">${escape(value)}</textarea></label>`;
}
const urlInput='inputmode="url" autocapitalize="none" spellcheck="false" maxlength="1000"';

function resourceRow(id:string,index:number,row?:ProjectResource,open=false) {
  const key='resource.'+index+'.';
  return `<details class="listing-row"${row?'':' data-spare'}${open?' open':''}>
    <summary>Resource ${index} · ${escape(row?.label || 'Add a resource')}</summary>
    <input type="hidden" name="${key}id" value="${escape(id)}">
    <div class="plan-fields">${note('label',row?.label,key,1,120)}
      <label>Type<select name="${key}kind">
        ${Object.entries(resourceKinds).map(([kind,label])=>`<option value="${kind}"${(row?.kind??'evidence')===kind?' selected':''}>${label}</option>`).join('')}
      </select></label></div>
    <label>Public link<input name="${key}url" ${urlInput} value="${escape(row?.url)}"></label>
    <button type="button" data-main-result hidden>Use as main result</button>
    <div class="plan-fields">${note('format',row?.format,key,1,80)}${note('version',row?.version,key,1,80)}</div>
    ${note('terms',row?.terms,key)}${note('directions',row?.directions,key)}
    <label><input type="checkbox" name="${key}remove" value="1">Remove this resource and its history links</label>
  </details>`;
}

function historyRow(choices:{id:string;label:string}[],index:number,row?:ProjectMilestone,open=false) {
  const key='history.'+index+'.';
  return `<details class="listing-row"${row?'':' data-spare'}${open?' open':''}>
    <summary>Entry ${index} · ${escape(row?.title || 'Add a history entry')}</summary>
    <div class="plan-fields">${note('title',row?.title,key,1,120)}
      <label>Date<input type="date" name="${key}date" value="${escape(row?.date)}"></label></div>
    ${note('question',row?.question,key)}${note('work',row?.work,key)}
    <label>Type of finding<select name="${key}finding">
      <option value=""${row?.finding?'':' selected'}>Observation</option>
      ${Object.entries(findingKinds).map(([kind,label])=>`<option value="${kind}"${row?.finding===kind?' selected':''}>${label}</option>`).join('')}
    </select></label>
    ${note('observation',row?.observation,key)}
    <fieldset><legend>Related resources</legend>
      <div data-links>${choices.map(({id,label},i)=>`<label><input type="checkbox" name="${key}link.${id}" value="1"${row?.resources.includes(id)?' checked':''}>Resource ${i+1} · ${escape(label || 'Fill in the public link above')}</label>`).join('')}</div>
    </fieldset>
    ${note('decision',row?.decision,key)}${note('limits',row?.limits,key)}${note('next_question',row?.next_question,key)}
    <label><input type="checkbox" name="${key}remove" value="1">Remove this history entry</label>
  </details>`;
}

function editFields(fields:ListingMaterial|null, selectedRequest:string|undefined, invalid:boolean, canManageRequests:boolean) {
  const text=fields?.overview, resources=text?.resources??[], history=text?.history??[];
  const publication=selectedRequest??fields?.publication_id;
  const focus=publication && publication===fields?.publication_id ? history.findIndex(item=>item.request_focus) : -1;
  const choices=resources.map(({id,label})=>({id,label}));
  let next=1;
  while(choices.some(r=>r.id==='r'+next))next++;
  if(choices.length<overviewLimit)choices.push({id:'r'+next,label:''});
  return `<h2 id="listing-start" tabindex="-1">Project introduction</h2>
    <p>Start with a name and a sentence about the project. The rest is optional.</p>
    <label for="listing-name">Public project name</label>
    <input id="listing-name" name="name" required maxlength="120" value="${escape(fields?.name)}">
    <label for="listing-purpose">What does the project aim to do?</label>
    <textarea id="listing-purpose" name="purpose" required maxlength="500" rows="3">${escape(fields?.purpose)}</textarea>
    ${note('goal',text?.goal)}
    <button type="button" id="listing-choose" hidden aria-expanded="false" aria-controls="listing-copy">Use a goal from saved work</button>
    <div class="listing-copy" id="listing-copy" hidden>
      <p>Private to you. Choose a goal to copy into this draft. Edit out private details before publishing. Later changes to the work won’t update the copy.</p>
      <div id="listing-library"></div>
      <p role="status" id="listing-copy-status"></p>
      <button type="button" id="listing-more" hidden>More saved goals</button>
    </div>
    <label for="listing-keywords">Search keywords</label>
    <input id="listing-keywords" name="keywords" maxlength="240" value="${escape(fields?.keywords)}">

    <details${invalid?' open':''}><summary>Background and progress</summary>
      ${note('background',text?.background)}
      ${note('status',text?.status,'',1,160)}
      ${note('highlight',text?.highlight)}
      ${note('uncertainty',text?.uncertainty)}${note('next_question',text?.next_question)}
    </details>
    <details${invalid?' open':''}><summary>Results and evidence <span>${resources.length} of ${overviewLimit} resources</span></summary>
      <label for="listing-result">Main result link</label>
      <input id="listing-result" name="result_url" ${urlInput} value="${escape(fields?.result_url)}" aria-describedby="result-hint">
      <p id="result-hint" class="hint">Use public HTTPS links or published Augnes studies. Link to a specific screen or edition when possible.</p>
      <p>Give each resource a name and link. Add directions if the link only opens a home page. Removing a resource leaves the main link above in place.</p>
      <div id="listing-resources">${choices.map(({id},i)=>resourceRow(id,i+1,resources[i],invalid && !!resources[i])).join('')}</div>
      <button type="button" id="add-resource" hidden>Add resource</button>
    </details>
    <details${invalid?' open':''}><summary>Work history <span>${history.length} of ${overviewLimit} entries</span></summary>
      <p>Give each entry a title. Add dates or enter the work in sequence, oldest first. If you checked a result, describe the check and select its evidence.</p>
      <div id="listing-history">${history.map((entry,i)=>historyRow(choices,i+1,entry,invalid)).join('')}
        ${history.length<overviewLimit?historyRow(choices,history.length+1):''}</div>
      <button type="button" id="add-history" hidden>Add history entry</button>
    </details>
    <noscript><p>Preview to add another resource or history entry.</p></noscript>
    ${canManageRequests || publication?`<details${invalid || selectedRequest?' open':''}><summary>Contribution request <span id="listing-request-state">${publication?'Selected':''}</span></summary>
      <label for="listing-request">Published request link or ID</label>
      <input id="listing-request" name="publication_id" ${urlInput} value="${escape(publication)}" aria-describedby="request-hint">
      <p id="request-hint" class="hint">${canManageRequests?'Paste a request from this project or choose one in Manage public requests. The project shows it while it accepts applications.':'This site is not accepting applications.'} Clear the field to unlink it without withdrawing the request.</p>
      <label for="request-history">History entry to review (optional)</label>
      <input type="hidden" name="history_request" value="${escape(publication)}">
      <select id="request-history" name="request_history" aria-describedby="history-hint">
        <option value="">No specific entry</option>
        ${history.map((item,i)=>`<option value="${i+1}"${i===focus?' selected':''}>${i+1} · ${escape(item.title)}</option>`).join('')}
      </select>
      <p id="history-hint" class="hint">While the request is open, it also shows this public entry and its sources. Its revision link stops working when you edit the listing. Changing the request clears the selection.</p>
      <noscript><p>Preview after changing the request or adding history, then choose the entry.</p></noscript>
    </details>`:'<input type="hidden" name="publication_id" value="">'}`;
}

export function listingPage(access:Access,csrf:string,state:OwnerListing,feedback?:ListingFeedback,selectedRequest?:string,
  archived=false,options:ListingOptions={}):string {
  const {listing,revision}=state, {publicUrl}=options;
  const preview=archived?undefined:options.preview;
  const invalid=feedback?.kind==='validation';
  const fields=invalid && feedback.draft ? feedback.draft : options.draft??listing;
  const unsaved=archived ? feedback?.draft??options.draft : feedback?.kind==='conflict' ? feedback.draft : null;
  const project=escape(access.project_id), action='/project-listing/'+project;
  const hidden=`<input type="hidden" name="csrf" value="${escape(csrf)}">
    <input type="hidden" name="revision" value="${revision}">`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Manage public listing · Augnes</title>${appearanceHead}
  ${preview?'<link rel="stylesheet" href="/public-projects/style.css">':''}
  <link rel="stylesheet" href="/style.css">
  ${archived?'':`<script src="${workspaceAssetRoot}${listingEditorFile}" defer></script>`}</head>
  <body><a class="skip" href="#listing-management">Skip to content</a>
  <header><a id="listing-back" class="note-text" href="/?project=${project}">Back to ${escape(access.projectName || 'project')}</a>${languagePicker('participate')}${appearanceButton}<a href="${escape(access.signout)}">Sign out</a></header>
  <main id="listing-management" tabindex="-1">
  <div class="recipient-work"><h1>Manage public listing</h1>
    <div class="project-line"><p>${listing?'Listed in':'Not listed in'} <a href="/public-projects">Public projects</a></p>
      ${archived || preview?'':'<a href="#listing-confirm">Jump to review</a>'}</div>
    ${conversationsEnabled(access.env) && !preview?`<p><a href="/project-notes/${project}">Manage project notes</a> · Each new revision starts with notes closed.</p>`:''}
    ${!listing && !archived?'<p>Your private workspace is saved. Only the details you choose here will appear on the public page. You can return to your project without publishing.</p>':''}
    ${listing && publicUrl?`<a class="listing-address" href="${escape(publicUrl)}">${escape(publicUrl)}</a>`:''}
    ${feedback?`<p class="callout" role="alert">${invalid && feedback.field?`<strong>${escape(fieldName(feedback.field))}</strong> · `:''}${escape(feedback.message)}</p>`:''}
    ${unsaved?unsavedEntry(unsaved):''}
    ${preview?`<div id="listing-preview-intro" class="record-working"><strong>Private preview</strong>
      <p>Only you see these edits. Check the page below, then choose whether to publish.</p>
      <nav class="project-line" aria-label="Preview"><a href="#listing-start">Edit draft</a><a href="#listing-confirm">Review and publish</a></nav></div>`:''}
  </div>
  ${preview?`<section class="public-page" id="listing-preview" aria-label="Visitor preview">${preview}</section>`:''}
  <div class="recipient-work">
  ${archived?'<p class="callout">Archived projects are read-only. Reactivate the project in <a href="/projects">Your projects</a> before publishing. Reactivation keeps the project private.</p>':`
  <form id="listing-editor" method="post" action="${action}" data-project="${project}" data-limit="${overviewLimit}">
    ${hidden}
    ${editFields(fields,selectedRequest,invalid,access.env.PUBLIC_REQUEST_MODE==='selected-public-request-v1')}
    <h2 id="listing-confirm" tabindex="-1">Review and publish</h2>
    <p>Anyone can read your selection and its links on the public page and in JSON. Include only material you have permission to share.</p>
    <p id="listing-notice" role="status"></p>
    <div class="actions">
      <button type="submit" name="action" value="preview"${preview?'':' class="primary"'}>Preview as a visitor</button>
      <button type="submit" name="action" value="save"${preview?' class="primary"':''}>${listing?'Update public listing':'Publish listing'}</button>
    </div>
  </form>`}
  ${listing?`<details><summary>Withdraw from the directory</summary>
    <p>This removes your listing and project page. Separate requests and external sites keep their own availability. Copies already shared cannot be recalled.</p>
    <form method="post" action="${action}">${hidden}<input type="hidden" name="action" value="withdraw">
      <button type="submit">Withdraw listing</button></form></details>`:''}
  </div></main></body></html>`;
}
