import { languagePicker } from './web-language';
import { appearanceButton, appearanceHead } from './web-appearance';
import { escape } from './page';
import { statuses, type conversations, type noteSettings } from './conversations';

type List=Awaited<ReturnType<typeof conversations>>;
type Settings=Awaited<ReturnType<typeof noteSettings>>;
const label=(status:string)=>status==='under_review'?'Under review':status[0].toUpperCase()+status.slice(1);
const time=(at:string)=>`<time datetime="${escape(at)}">${escape(at.slice(0,16).replace('T',' '))} UTC</time>`;
const input=(name:string,value:string|number)=>`<input type="hidden" name="${name}" value="${escape(value)}">`;
const guidance='Use up to 500 characters. Leave out names, contact details, private links, paths and credentials.';
const body=(prompt:string)=>`<label>${prompt}<textarea name="body" rows="4" required maxlength="500" autocomplete="off"></textarea></label>`;

export function conversationPage(title:string,content:string,signout:string,back:string) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${title} · Augnes</title>${appearanceHead}<link rel="stylesheet" href="/style.css"></head>
    <body><a class="skip" href="#messages">Skip to content</a>
    <header><a href="${escape(back)}">${back==='/'?'Workspace':'Back to listing settings'}</a>${languagePicker('participate')}${appearanceButton}<a href="${escape(signout)}">Sign out</a></header>
    <main id="messages" tabindex="-1"><div class="recipient-work"><h1>${title}</h1>${content}</div></main></body></html>`;
}

export function compose(csrf:string,note?:{name:string;history:string[];listing_id:string;revision:number;intake_id:string}) {
  const action=note?'send-note':'send-suggestion';
  return `<p>${note?`To the owner of <strong translate="no">${escape(note.name)}</strong> · Public revision ${note.revision}.
      <a href="/public-projects/${note.listing_id}">Review the project</a>`:
      'To the Augnes operator. This goes directly to the operator, outside project inboxes.'}</p>
    <p class="conversation-privacy">Private to you and the recipient. They see “Email participant” and your message. Your email stays hidden.
      Sending grants no access and makes no changes to a project.</p>
    <form method="post" id="${action}">
      ${input('csrf',csrf)}${input('operation_id',crypto.randomUUID())}${note?input('intake_id',note.intake_id):''}
      ${note?.history.length?`<label>What is this about?
        <select name="history_position"><option value="">The whole project</option>
          ${note.history.map((title,i)=>`<option value="${i+1}">${i+1}. ${escape(title)}</option>`).join('')}
        </select></label>`:''}
      ${body(note?'What did you notice? Mention the step, source or wording if relevant.':'What should Augnes change, and why?')}
      <p class="hint"><span>${guidance}</span> Send up to five messages per UTC day.</p>
      <button class="primary" type="submit" name="action" value="${action}">${note?'Send private note':'Send suggestion'}</button>
    </form><p>Check <a href="/conversations">My conversations</a> with the same email for replies.</p>`;
}

function controls(csrf:string,s:Settings) {
  if(s.archived)return '<p>This project is archived. You can still read earlier notes.</p>';
  if(!s.id)return '<p>No public listing. Publish a page to let visitors leave private notes. Earlier correspondence stays here.</p>';
  const action=s.open?'close-notes':'open-notes';
  return `<h2 translate="no">${escape(s.name)}</h2><p>Private notes are <strong>${s.open?'open':'closed'}</strong> for public revision ${s.revision}. Publishing a new revision closes intake. Existing notes and replies stay here.</p>
    <form id="${action}" method="post">${input('csrf',csrf)}${input('listing_id',s.id)}${input('revision',s.revision)}${input('previous',s.previous)}
      <button type="submit" name="action" value="${action}">${s.open?'Close notes':'Open notes for this revision'}</button>
      <a href="/public-projects/${s.id}">View public page</a></form>`;
}

function reply(csrf:string,item:List['items'][number]) {
  if(item.responses.length>=8)return '<p>All eight updates have been used.</p>';
  return `<details><summary>Reply or update status</summary>
    <form method="post" id="respond-${item.id}">
      ${input('csrf',csrf)}${input('id',item.id)}${input('version',item.responses.length)}
      <label>Status <select name="status" required><option value="">Choose an update</option>
        ${statuses.map(s=>`<option value="${s}">${label(s)}</option>`).join('')}</select></label>
      ${body('What led to this decision? Explain what changed or what remains open.')}
      <p class="hint">Visible to the sender. <span>${guidance}</span> ${8-item.responses.length} updates left.</p>
      <button type="submit" name="action" value="respond">Send reply</button>
    </form></details>`;
}

export function inbox(csrf:string,list:List,review:boolean,filtered:boolean,settings?:Settings) {
  const key=review?'pending=1':'unread=1';
  return `${settings?controls(csrf,settings):''}
    ${review?'<p>Only you and each sender see that conversation. Replies record decisions. They do not grant access, run actions or publish changes.</p>':
      '<p><a href="/conversations/suggest">Suggest to Augnes</a> · <a href="/public-projects">Find a project</a></p><p>Return here with the same email to check replies. Received means delivery, with no reply yet.</p>'}
    <nav class="conversation-filter" aria-label="Show messages">
      <a href="?"${!filtered?' aria-current="page"':''}>All messages</a>
      <a href="?${key}"${filtered?' aria-current="page"':''}>${review?'Awaiting a first reply':'New replies'}</a>
    </nav>
    ${list.items.length?list.items.map(item=>`<article id="message-${item.id}">
      <h2>${item.target==='project'?'Project note · Revision '+item.revision:'Suggestion to Augnes'}</h2>
      <p>${review?(item.sender_kind==='agent'?'Agent':'Email participant'):'Sent'} · ${time(item.created_at)} · <strong>${label(item.status)}</strong></p>
      ${item.target==='project'?`<p class="note-text">${escape(item.listing_name)}${item.history_position?` · Step ${item.history_position} · ${escape(item.history_title)}`:''}</p>
        ${item.current_revision?`<p><a href="/public-projects/${item.listing_id}">${item.revision===item.current_revision?'Open this revision':'A newer revision is available · '+item.current_revision}</a></p>`:
          '<p>This listing is no longer public.</p>'}`:''}
      <p class="note-text">${escape(item.body)}</p>
      ${!review && item.unread?'<strong>New reply</strong>':''}
      ${item.responses.map(r=>`<p><strong>${label(r.status)}</strong> · ${time(r.at)}</p><p class="note-text">${escape(r.body)}</p>`).join('')}
      ${!review && item.unread?`<form method="post" id="read-${item.id}">
        ${input('csrf',csrf)}${input('id',item.id)}${input('version',item.responses.length)}
        <button type="submit" name="action" value="read">Mark replies as read</button></form>`:''}
      ${review && !settings?.archived?reply(csrf,item):''}
    </article>`).join(''):filtered?'<p>You’re all caught up here.</p>':'<p>No messages here yet.</p>'}
    ${list.next_cursor?`<a href="?${filtered?key+'&amp;':''}cursor=${list.next_cursor}">Older messages</a>`:''}`;
}
