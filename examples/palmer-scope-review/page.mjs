// SPDX-License-Identifier: MPL-2.0
import sample from './sample.json' with {type:'json'};
import {checkAnswer,localReview,prepareReview} from './caller.mjs';

const byId = id => document.getElementById(id);
const element = (tag,text) => {
  const item = document.createElement(tag);
  item.textContent = text;
  return item;
};
byId('claims').replaceChildren(...sample.claims.map(claim => element('li',claim.text)));
byId('data').textContent = JSON.stringify(sample,null,2);
for (const row of sample.rows) {
  const tr = byId('fits').tBodies[0].insertRow();
  const header = element('th',row.label);
  header.scope = 'row';
  tr.append(header);
  tr.insertCell().textContent = row.n;
  const axis = element('span','');
  axis.className = 'axis';
  axis.setAttribute('aria-hidden','true');
  const bar = element('span','');
  bar.style.width = Math.abs(row.slope) / 4 + '%';
  if (row.slope < 0) bar.className = 'negative';
  axis.append(bar);
  tr.insertCell().append(axis);
  tr.insertCell().textContent = (row.slope > 0 ? '+' : '') + row.slope.toFixed(2).replace('-','−');
}

const dialog = byId('consent');
function confirmRead(urls) {
  byId('files').replaceChildren(...urls.map(url => element('li',new URL(url).pathname)));
  return new Promise(resolve => {
    dialog.addEventListener('close',() => resolve(dialog.returnValue === 'allow'),{once:true});
    dialog.returnValue = '';
    dialog.showModal();
  });
}
byId('deny').onclick = () => dialog.close('deny');
byId('allow').onclick = () => dialog.close('allow');

function clearResult() {
  byId('message').textContent = '';
  byId('message').removeAttribute('data-error');
  byId('results').hidden = true;
  byId('results').replaceChildren();
}

async function choose(online) {
  const buttons = ['baseline','check','connect','local'].map(byId);
  for (const button of buttons) button.disabled = true;
  let usable = false;
  let approved = false;
  try {
    const request = await prepareReview(online ? {approveContact:async urls => {
      approved = await confirmRead(urls);
      if (approved) byId('source').textContent = 'Checking the public definition…';
      return approved;
    }} : {});
    clearResult();
    byId('answer').value = '';
    byId('request').value = JSON.stringify(request.messages,null,2);
    byId('instructions').textContent = request.messages[0].content;
    byId('digest').textContent = request.method_revision;
    byId('source').textContent = online ? 'Read from augnes.com · reviewer matches the bundled edition.' :
      'Bundled reviewer · local only.';
    byId('local').hidden = !online;
    usable = true;
  } catch {
    if (online && !approved) {
      usable = Boolean(byId('request').value);
      const source = byId('source');
      source.textContent = 'Cancelled. No request sent. ' +
        source.textContent.replace(/^Cancelled\. No request sent\. /,'');
    } else {
      clearResult();
      byId('local').hidden = false;
      byId('instructions').textContent = byId('digest').textContent = byId('request').value = '';
      byId('source').textContent = 'Could not verify the method. Retry or choose the bundled reviewer.';
    }
  } finally {
    byId('connect').disabled = byId('local').disabled = false;
    byId('baseline').disabled = byId('check').disabled = !usable;
  }
}

function display(answer,agent) {
  clearResult();
  try {
    const result = checkAnswer(answer);
    byId('message').textContent = agent ? 'Agent answer checked · both judgments and all citations match.' :
      'Local rules · two proposals for review.';
    for (const [i,claim] of result.claims.entries()) {
      const row = element('p',i === 0 ? 'Both pooled slopes are negative.' :
        'All six within-group slopes are positive.');
      row.prepend(element('strong',(claim.assessment === 'retain' ? 'Retain' : 'Revise') + ' claim ' + (i+1) + '. '));
      row.append(element('small','Cited rows · ' + claim.evidence.join(', ')));
      byId('results').append(row);
    }
    byId('results').hidden = false;
  } catch (error) {
    byId('message').dataset.error = '';
    byId('message').textContent = error instanceof SyntaxError ? 'Paste one valid JSON object.' : error.message;
  }
  byId('message').scrollIntoView({block:'nearest'});
}

byId('answer').oninput = clearResult;
byId('baseline').onclick = () => display(localReview(),false);
byId('check').onclick = () => display(byId('answer').value,true);
byId('connect').onclick = () => choose(true);
byId('local').onclick = () => choose(false);
await choose(false);
