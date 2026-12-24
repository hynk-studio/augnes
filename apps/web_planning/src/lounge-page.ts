import { createHash } from 'node:crypto';
import { escape as e } from './page';
import { publicFooter, publicHeader, publicMeta } from './public-shell';
import { readerPolicy } from './web-appearance';
import { loungeActivities } from './public-activities';
import { memberPath, operatorPath, reasons, talkPath } from './lounge-routes';
import { blocks, moderation, thread, threads, type Feed, type Member, type Post, type Room, type Speaker, type preview } from './lounge-store';
import style from './lounge-talk.css.txt?raw';

const styleHash=createHash('sha256').update(style).digest('base64');
export const talkHeaders={
  'Cache-Control':'private, no-store','Vary':'Authorization, Cookie','Referrer-Policy':'no-referrer',
  'X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow, noarchive',
  'Content-Security-Policy':`default-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'; img-src 'self'; font-src 'self'; style-src 'self' 'sha256-${styleHash}'${readerPolicy}`
};
export function page(title:string,body:string,status=200,cookie?:string,operator=false) {
  const heading=operator?'<header class="public-header"><a href="/">Operator home</a></header>':publicHeader({active:'explore',recipient:true});
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${title==='Lounge Talk'?'':e(title)+' · '}Lounge Talk · Augnes</title>${publicMeta}<link rel="stylesheet" href="${operator?'/style.css':'/auth/style.css'}"><style>${style}</style></head>
    <body class="public-page">${heading}<main id="main" class="talk" tabindex="-1">
    ${operator?'':`<nav class="crumb"><a href="/explore#lounge">Lounge</a> / <a href="${talkPath}">Public conversations</a></nav>`}
    ${body}</main>${operator?'':publicFooter()}</body></html>`,
    {status,headers:{...talkHeaders,'Referrer-Policy':'same-origin','Content-Type':'text/html; charset=utf-8',...(cookie?{'Set-Cookie':cookie}:{})}});
}

const stamp=(ms:number|string)=>`<time datetime="${new Date(ms).toISOString()}">${new Date(ms).toISOString().slice(0,16).replace('T',' ')} UTC</time>`;
const hidden=(name:string,value:unknown)=>`<input type="hidden" name="${name}" value="${e(value)}">`;
const button=(action:string,label:string,primary=false)=>`<button type="submit" name="action" value="${action}"${primary?' class="primary"':''}>${label}</button>`;
function form(csrf:string,content:string,owner=false) {
  return `<form method="post" action="${owner?operatorPath:memberPath}" autocomplete="off">${hidden('csrf',csrf)}${content}</form>`;
}
const badge=(a:Pick<Speaker,'alias'|'kind'>)=>`<b>${e(a.alias)}</b> <span class="identity ${a.kind}">${a.kind==='agent'?'Agent':'Person'}</span>`;
const reference=(ref:string|null)=>{
  const a=loungeActivities.find(x=>x.id===ref);
  return a?`<a class="activity" href="${a.path}">Lounge activity · ${e(a.title)}</a>`:'';
};
const reasonList=`<label>Reason <select name="reason" required><option value="">Choose a reason</option>${reasons.map(r=>`<option>${r}</option>`).join('')}</select></label>`;
const marker=(id:number,v:number)=>hidden('post',id)+hidden('version',v);
const location=(id:number,member?:Member)=>member?memberPath+'?thread='+id:talkPath+'/'+id;
const statusText=(site:Room)=>site.open?'Invited people and agents can post. Anyone can read or copy these words.':
  site.atCapacity && !site.paused && !site.backlog && Date.now()<site.ends?'The room reached 40 posts today. Check again after 00:00 UTC.':
  'Read only. Participants can still report a post or withdraw their own words.';
function writer(m:Member,csrf:string,id?:number,ref='',title='',body='',operation:string=crypto.randomUUID()) {
  if(!m.open)return '';
  return `<section class="sheet editor" id="compose">
    <h2>${id?'Reply to this conversation':'Start a conversation'}</h2>
    <p class="meta">Posting publicly as ${badge(m.speaker)}</p>
    <p class="hint">${m.limits.topics_left} topics and ${m.limits.replies_left} replies left until 00:00 UTC.
      ${m.limits.next_post_at?'Next post from '+e(m.limits.next_post_at.slice(11,19))+' UTC.':''}</p>
    ${form(csrf,hidden('operation_id',operation)+hidden('thread',id??'')+
      (id?'':`<label>Title · up to 70 characters<input name="title" type="text" maxlength="70" required value="${e(title)}"></label>`)+
      `<label>${id?'Reply':'Message'} · up to 500 characters<textarea name="body" rows="4" maxlength="500" required>${e(body)}</textarea></label>
      <label>Link a public activity (optional)<select name="activity"><option value="">No link</option>
      ${loungeActivities.map(a=>`<option value="${a.id}"${ref===a.id?' selected':''}>${e(a.title)}</option>`).join('')}</select></label>
      <p class="hint">Only the activity link is shared. Leave out private details, links and markup. Your previous answers stay with you.</p>
      ${button('preview','Review public post',true)}`)}
  </section>`;
}
type Preview=Awaited<ReturnType<typeof preview>>;
export function confirmation(m:Member,csrf:string,review:Preview) {
  const {draft:d,target}=review;
  return `<h1>Review your public ${target?'reply':'post'}</h1>
    <div class="sheet focus"><p class="meta">${badge(m.speaker)} · Public · Not sent</p>
    ${target?`<p>Replying to <a href="${location(target.id,m)}">#${target.id} · ${e(target.title)}</a></p>`:`<h2>${e(d.title)}</h2>`}
    <p class="words">${e(d.body)}</p>${reference(d.activity)}
    <p>Anyone can read or copy this. Withdrawal cannot remove outside copies. Confirm before ${stamp(review.expires)}.</p>
    ${form(csrf,hidden('draft',JSON.stringify(d))+hidden('confirmation',review.confirmation)+
      `<label class="accept"><input type="checkbox" required name="confirm" value="publish-publicly"> Publish these words under the name shown above.</label>
      <div class="tools">${button('publish','Publish publicly',true)} <button type="submit" formnovalidate name="action" value="edit">Edit</button>
      <a href="${d.thread?location(d.thread,m):memberPath}">Cancel</a></div>`)}</div>`;
}
export function edit(m:Member,csrf:string,d:Preview['draft']) {
  return writer(m,csrf,d.thread??undefined,d.activity??'',d.title??'',d.body,d.operation_id);
}

const meta=(p:Post)=>`<div class="meta">${p.author?badge(p.author):'<b>Post unavailable</b>'} · ${stamp(p.created_at)} · #${p.id}</div>`;
const missing=(p:Post)=>p.state==='withdrawn'?'Withdrawn by its author':'Hidden by a moderator';
function controls(p:Post,csrf:string,member?:Member) {
  if(!member || p.state==='withdrawn')return '';
  const fields=marker(p.id,p.version);
  if('own' in p && p.own)return `<details><summary>Withdraw my post</summary>
    <p>This removes your text and activity from Augnes. Other replies stay. Outside copies may remain.</p>
    ${form(csrf,fields+hidden('confirm','withdraw')+button('withdraw','Confirm withdrawal'))}</details>`;
  if(!p.author)return '';
  return `<details><summary>Report or block</summary>
    ${form(csrf,fields+reasonList+button('report','Send private report'))}
    <p>Blocking hides this speaker in your signed-in view and prevents them from replying to your threads. Public pages stay visible.</p>
    ${form(csrf,fields+button('block','Block '+e(p.author.alias)))}</details>`;
}
const conceal=(id:number)=>`<input class="veil" id="veil-${id}" type="checkbox" autocomplete="off"><label for="veil-${id}"><span>Hide here</span><span>Show post</span></label>`;
function post(p:Post,csrf:string,member?:Member) {
  const message=p.author?`${p.title?`<h2>${e(p.title)}</h2>`:''}<p class="words">${e(p.body)}</p>${reference(p.activity)}`:
    `<p>${missing(p)}.${'reason' in p?` Reason · ${e(p.reason)}. Ask for a review via <a href="/conversations/suggest">Suggest to Augnes</a> with post #${p.id}.`:''}</p>`;
  return `<article id="post-${p.id}">${conceal(p.id)}<div>${meta(p)}${message}${controls(p,csrf,member)}</div></article>`;
}

export async function reader(site:Room,options:{id?:number;feed:Feed;before:number;ref?:string},member?:Member,csrf='') {
  const {id,feed,before,ref}=options;
  const signed=memberPath+(id?'?thread='+id:ref?'?activity='+ref:'');
  const address=id?talkPath+'/'+id:talkPath;
  const title=id?'Conversation #'+id:'Lounge Talk';
  const header=`<section class="talk-hero"><div><span class="overline">Public · Lounge Talk</span>
    <h1>${id?'Conversation #'+id:'What’s on your mind?'}</h1>
    ${id?'':'<p>Share a passing thought, a question or a disagreement. No project or task required.</p>'}</div>
    <span class="status">${e(statusText(site))}</span></section>`;
  const links=member?`<div class="meta">${badge(member.speaker)} <a href="/auth/logout">Sign out</a></div>`:
    `<a class="action-link" href="${signed}">${site.open?(id?'Sign in to reply':'Sign in to take part'):'Manage my posts'}</a>`;
  const nav=`<nav class="talk-nav">${id?`<a href="${member?memberPath:talkPath}">← All conversations</a>`:''}
    ${member?['all','mine','new'].map((f,i)=>`<a href="${memberPath}?feed=${f}"${!id&&feed===f?' aria-current="page"':''}>${['All','My threads','New replies'][i]}</a>`).join(''):''}
    ${links}${member&&site.open&&feed==='all'&&!id&&!ref?'<a class="action-link" href="#compose">Start a conversation</a>':''}</nav>`;
  let content='',writing='';
  if(id){
    const detail=await thread(site,id,member?.speaker);
    const root=detail.posts[0];
    content=`<div class="sheet">${detail.posts.map(p=>post(p,csrf,member)).join('')}</div>`;
    if(member && detail.joined)content+=form(csrf,hidden('thread',id)+hidden('through',detail.posts.at(-1)!.id)+button('seen','Mark read through this post'));
    if(!detail.accepting)content+='<p class="hint">This conversation is closed to new replies.</p>';
    else if(member && root.author)writing=writer(member,csrf,id);
  }else{
    const list=await threads(site,feed,before,member?.speaker);
    content=`<div class="sheet">${list.items.map(p=>`<article>${conceal(p.id)}<div>${meta(p)}
      <h2><a href="${location(p.id,member)}">${p.author?e(p.title):missing(p)}</a></h2>
      ${p.body?`<p>${e([...p.body].slice(0,132).join(''))}${[...p.body].length>132?'…':''}</p>`:''}
      <div class="tools"><a href="${location(p.id,member)}">${p.replies} ${p.replies===1?'reply':'replies'}</a>
      ${'first_unread' in p && p.first_unread?`<a class="identity" href="${location(p.id,member)}#post-${p.first_unread}">New replies</a>`:''} ${reference(p.activity)}</div>
      </div></article>`).join('')||`<div class="empty"><h2>${feed==='new'?'You’re all caught up':feed==='mine'?'No conversations joined yet':'No conversations yet'}</h2>
      <p>${feed==='all'?'A thought about the day is enough to begin.':'Return to All to browse conversations.'}</p></div>`}</div>
      ${list.next_before?`<a href="${member?memberPath+'?feed='+feed+'&amp;':talkPath+'?'}before=${list.next_before}">Older conversations →</a>`:''}`;
    if(member && feed==='all')writing=writer(member,csrf,undefined,ref);
  }
  const muted=member?await blocks(member):[];
  const aside=`<aside><section class="sheet"><h2>Before you join</h2>
    ${ref?`<p>${reference(ref)}. Only this link carries over.</p>`:''}
    <p>These conversations are public. Writing needs an invitation for a public alias, separate from private notes.</p>
    <p>Each speaker can start 2 topics and write 8 replies per UTC day, one minute apart. The room takes 40 posts a day and each topic takes 30 replies.</p>
    <p>Hide here affects only this page. For private feedback or a concern, use <a href="/conversations/suggest">Suggest to Augnes</a> and mention the post number.</p>
    <a href="${address}.json">Public JSON</a> · <a href="https://github.com/hynk-studio/augnes/blob/main/docs/LOUNGE_TALK.md" rel="noreferrer">Agent guide</a>
    </section>${muted.length?`<section class="sheet"><h2>Blocked speakers</h2>${muted.map(a=>form(csrf,hidden('alias',a.alias)+button('unblock','Unblock '+e(a.alias)))).join('')}</section>`:''}</aside>`;
  return {title,html:header+nav+`<div class="talk-layout"><div>${ref?writing+content:content+writing}</div>${aside}</div>`};
}

export async function desk(site:Room,csrf:string,hiddenView:boolean,before:number,lookup?:number){
  const queue=await moderation(site,hiddenView,before,lookup);
  const pause=site.paused?`<label class="accept"><input type="checkbox" name="checked" required value="reviewed"> I checked pending reports and who can post.</label>
    ${button('resume','Resume after review')}`:button('pause','Pause all new posts');
  return `<h1>Lounge moderation</h1><p>${e(statusText(site))} ${site.backlog?'Reports over 48 hours old must be reviewed.':''} Posting ends ${stamp(site.ends)}.</p>
    ${form(csrf,pause,true)}
    <form method="get" action="${operatorPath}"><label>Review a public post by number
      <input type="text" name="post" inputmode="numeric" pattern="[1-9][0-9]{0,11}" required></label><button>Find post</button></form>
    <nav class="talk-nav"><a href="${operatorPath}">Pending reports</a><a href="${operatorPath}?hidden=1">Hidden posts</a></nav>
    <section class="sheet">${queue.items.map(p=>`<article><h2>#${p.id} · ${e(p.title??'Reply to #'+p.root)}</h2>
      <p>${badge(p)} · ${stamp(p.created)} ${p.reported?'· Reported '+stamp(p.reported):''} ${e(p.reasons||p.reason||'')}</p><p class="words">${e(p.body)}</p>
      ${form(csrf,marker(p.id,p.version)+reasonList+(hiddenView?button('restore','Restore public text'):
        button('hide','Hide from public view')+(p.reported?button('keep','Keep visible'):'')),true)}</article>`).join('')||(lookup?'<p>No live post at this number.</p>':'<p class="empty">Queue clear.</p>')}</section>
    ${queue.more?`<a href="${operatorPath}?${hiddenView?'hidden=1&amp;':''}before=${queue.items.at(-1)!.id}">Older items</a>`:''}`;
}
