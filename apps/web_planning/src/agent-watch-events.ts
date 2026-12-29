import archive from './news-watch-ai-history.json';
import { escape } from './page';
import { newsWatchStartPath } from './public-shell';

// Public News Watch can add reviewed edges. The dated records come from
// the bundled archive alone. Matching a month establishes no topic link.
export function eventsFor(months:string[]) {
  return {
    as_of:archive.asOf, archive:newsWatchStartPath+'.json', relation:'same_period' as const,
    months:months.map(month=>({
      month,
      events:archive.nodes.filter(n=>n.date.slice(0,7)===month).map(({id,date,title,source,url})=>({
        id,date,title,source,html:newsWatchStartPath+'#'+id,url,
      })),
    })),
  };
}

export function renderEvents(context:ReturnType<typeof eventsFor>,ko:boolean) {
  const count=context.months.reduce((n,m)=>n+m.events.length,0);
  const label=ko?`같은 기간의 기록 ${count}건`:`${count} ${count===1?'record':'records'} · same period`;
  const note=ko?'News Watch의 기록 날짜로 묶었습니다. 시기가 겹친다는 사실만으로 비중 변화의 원인을 알 수는 없습니다.':
    'Grouped by the dates in News Watch. Timing alone cannot explain a change in share.';
  const groups=context.months.map(({month,events})=>{
    const rows=events.map(({date,title,source,html,url})=>{
      const credit=(ko?'원문 열기':'Open source')+' · '+source+' · '+title;
      return `<li><time datetime="${escape(date)}">${escape(date)}</time>
        <a class="at-event" lang="en" href="${escape(html)}">${escape(title)}</a>
        <a class="at-source" href="${escape(url)}" rel="noreferrer" aria-label="${escape(credit)}">${escape(source)} ↗</a></li>`;
    }).join('');
    const empty=ko?'이달은 보관된 기록이 없습니다.':'No archived records for this month.';
    return `<div class="at-month" data-month="${escape(month)}"><h3>${escape(month)}</h3>
      ${rows?`<ul>${rows}</ul>`:`<p class="hint">${empty}</p>`}</div>`;
  }).join('');
  return `<details class="at-events" id="events">
    <summary>News Watch · ${label}</summary>
    <p class="hint">${note} ${ko?'기록 기준일':'Archive as of'} ${escape(context.as_of)}</p>
    ${groups}</details>`;
}
