import { escape } from './page';

export function citationBox(ko:boolean,url:string,fixed:string,recheck:string,json:string,text:string,watch?:string) {
  const t=(en:string,kr:string)=>ko?kr:en;
  return `<section aria-labelledby="cite"><h2 id="cite">${t('Cite or share this comparison','이 비교 인용·공유하기')}</h2>
      <p>${t('The link keeps the language, denominator and edition. Check for corrections before reuse.',
        '공유 링크는 언어와 분모, 판본을 유지합니다. 다시 인용하기 전에 정정 여부를 확인하세요.')}</p>
      <div class="public-actions">
        <button type="button" id="copy-link" hidden data-done="${t('Link copied','링크를 복사했습니다')}" data-manual="${t('Link selected. Copy it manually.','선택된 링크를 직접 복사하세요.')}">${t('Copy link','링크 복사')}</button>
        <button type="button" id="copy-citation" hidden data-done="${t('Copied','복사했습니다')}" data-manual="${t('Text selected. Copy it manually.','선택된 인용문을 직접 복사하세요.')}">${t('Copy citation','인용문 복사')}</button>
        <span role="status" id="copy-status"></span>
        <input id="fixed-url" type="text" dir="ltr" hidden readonly aria-label="${t('Fixed link','고정 링크')}" value="${escape(url)}">
        <a class="action-link" href="${recheck}">${t('Check for corrections','정정 여부 확인')} →</a>
        ${watch?`<a class="aw-follow-topic" href="${watch}">${t('Watch this topic','이 주제 관심 목록')} →</a>`:''}
        <a href="${fixed}">${t('Fixed edition','고정 판본')}</a><a type="application/json" href="${json}">${t('Fixed JSON','고정 JSON')}</a>
      </div>
      <textarea id="citation" readonly rows="10" aria-labelledby="cite" dir="ltr">${escape(text)}</textarea></section>`;
}
