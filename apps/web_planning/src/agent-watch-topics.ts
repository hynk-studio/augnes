import { createHash } from 'node:crypto';
import type { Environment } from './access';
import type { Entry } from './agent-watch';

// Keep live displays consistent with historical fixed comparisons, including rounding ties.
export const roundedShare=(n:number)=>Number(n.toFixed(3));

// Stable identifiers and full supplier labels, with compact display names.
// The host rejects changes to this roster before approving a new edition.
export const subjects = [
  ['1435fa0e-a9fb-52e5-ba5c-ca24b76d4591', 'content-creation', 'Content & copywriting', '콘텐츠 제작·카피라이팅',
    'Content Creation & Copywriting'],
  ['39405e0b-b8e2-5b7c-ace5-729b55cc1dee', 'other-unclear', 'Other / unclear', '기타·분류 불명',
    'Other / Unclear'],
  ['3a3ba6de-0edb-5c86-9d03-d5180269b1ca', 'document-processing', 'Document processing', '문서 처리·정보 추출',
    'Document Processing & Extraction'],
  ['3ffc4c09-9334-5bdf-91f6-a6e5f61cecfa', 'business-operations', 'Business operations', '업무 프로세스·운영',
    'Business Process & Operations'],
  ['42073483-01f2-5296-8b40-d9bc35102076', 'meeting-intelligence', 'Conversation & meeting analysis', '대화·회의 분석',
    'Conversation & Meeting Intelligence'],
  ['42156d02-d3e5-5a57-a309-e531a2a810d3', 'sales-operations', 'Sales & revenue operations', '영업·매출 관리',
    'Sales & Revenue Operations'],
  ['4bba0afb-b918-5e01-b26e-fa2da661c5f9', 'education', 'Education & learning', '교육·학습',
    'Education & Learning'],
  ['61600610-d9a1-5a50-bb9d-a036200a56d4', 'customer-support', 'Customer support', '고객 지원',
    'Customer Support & Service Operations'],
  ['88e1ef49-95e9-5582-bfd4-62db852237e3', 'knowledge-retrieval', 'Knowledge & enterprise search', '지식·기업 정보 검색',
    'Knowledge Retrieval & Enterprise Search'],
  ['8c2a5143-11f9-5ac1-92e4-3d795f3b152e', 'platform-integrity', 'Trust & platform safety', '신뢰·플랫폼 안전',
    'Trust & Safety / Platform Integrity'],
  ['a37f732a-33c0-5535-8a42-f9a0b1e19163', 'personal-ai-assistant', 'Personal AI assistant', '개인 AI 비서',
    'Personal AI Assistant'],
  ['a9a21c7d-9a10-5f45-80a3-b44b44cd0881', 'companionship', 'Companionship & conversation', '동반자·일상 대화',
    'Companionship & General Conversation'],
  ['d30ef852-913f-5031-a515-5adb24883390', 'data-analysis', 'Data analysis & BI', '데이터 분석·비즈니스 인텔리전스',
    'Data Analysis & Business Intelligence'],
  ['d79c36ee-368d-5a09-a147-9d2b124cfa2a', 'infrastructure', 'DevOps & infrastructure', '데브옵스·인프라 운영',
    'DevOps & Infrastructure Operations'],
  ['dba267ab-ee0b-52a8-b0e7-e49c39877dee', 'research', 'Research & intelligence', '연구·정보 분석',
    'Research & Intelligence'],
  ['dd6275e8-d4ce-5c2a-b6da-4f55ba1f94a4', 'cybersecurity', 'Cybersecurity', '사이버 보안·위협 탐지',
    'Cybersecurity & Threat Detection'],
  ['e509219a-676b-5523-a84f-1479ccedb49c', 'emotional-support', 'Relationships & emotional support', '관계·정서 지원',
    'Existential, Relational, and Emotional Support'],
  ['f1286a7a-ec7b-55b6-b252-9606092d40cd', 'software-development', 'Software development', '소프트웨어 개발',
    'Software Development'],
  ['f2dcbf38-4da5-597d-b555-82b061fa4347', 'hobbies', 'Hobbies & lifestyle', '취미·생활',
    'Hobbies & Lifestyle'],
  ['facea3c8-6af6-5018-ab06-06ee2347f0d2', 'compliance', 'Compliance & regulation', '규정 준수·규제',
    'Compliance & Regulatory'],
].map(([id,slug,en,ko,label])=>({id,slug,en,ko,label,path:'/agent-watch/'+slug}));
export type Subject = typeof subjects[number];
export const support = subjects.find(s=>s.slug==='customer-support')!;

type Vectors = [number[],number[]];
export type Matrix = (Vectors|null)[];

export function topicMatrix(env:Environment,rows:Entry[]):Matrix|undefined {
  const raw=env.AGENT_WATCH_TOPICS;
  if (!raw || raw.length>65536 || !env.AGENT_WATCH_TOPICS_REVIEW) return;
  const hash=createHash('sha256').update('augnes.agent-watch.topics.v1\n'+raw).digest('hex');
  if (env.AGENT_WATCH_TOPICS_REVIEW!=='sha256:'+hash) return;
  try {
    const {pairs}=JSON.parse(raw);
    const ids=subjects.map(s=>s.id), index=subjects.indexOf(support);
    const series=env.AGENT_WATCH_REVIEW?.slice(7);
    if (raw!==JSON.stringify({series,ids,pairs}) || !Array.isArray(pairs) || pairs.length!==rows.length) return;
    for (const [i,row] of rows.entries()) {
      const pair=pairs[i];
      if ('hold' in row) {
        if (pair!==null) return;
        continue;
      }
      if (!Array.isArray(pair) || pair.length!==2) return;
      for (const [k,vector] of pair.entries()) {
        if (!Array.isArray(vector) || vector.length!==ids.length ||
            vector.some(v=>!Number.isInteger(v) || v<0 || v>10000) ||
            vector[index]!==row.support[k] || vector.reduce((a,b)=>a+b,0)!==row.pool[k]) return;
      }
      if (pairs[i-1] && pair[0].some((v:number,k:number)=>v!==pairs[i-1][1][k])) return;
    }
    return pairs;
  } catch { return; }
}

// Each host edition commits to a source file and pair. Namespace its pin
// by UUID so even topics with identical percentages cannot share a check.
export function topicPin(subject:Subject,pin:string) {
  if (subject===support) return pin;
  return createHash('sha256').update('augnes.agent-watch.topic.v1\n'+subject.id+'\n'+pin).digest('hex');
}
