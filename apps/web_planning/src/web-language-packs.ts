import { createHash } from 'node:crypto';
import { locales, messages, released } from '../../../design/i18n/catalogue.mjs';

export type Surface = 'nav' | 'home' | 'connect' | 'palmer' | 'news' | 'explore' | 'account' | 'workspace' | 'editor' | 'participate' | 'sharing' | 'settings' | 'inbox';
type Key = keyof typeof messages;
type Pack = { source: string; integrity: string };

// The shared read-only record uses the same renderer as the editor. Reuse
// its reviewed labels without sending the rest of the private editing tools.
export const recordKeys = new Set<Key>([
  'workShared.projectAuthor', 'workShared.ownerSRecordedNextAction', 'workShared.recipientSProposedNextStep',
  'workShared.nextActionInTheRequest', 'workShared.nextActionProposedInTheReturn', 'workShared.nextCheck',
  'workShared.openQuestion', 'workShared.followUpQuestion', 'workShared.nextQuestionFromComparison',
  'editor.provenance', 'editor.savedRevision', 'editor.observed',
  'editor.asOf', 'editor.workingIdea', 'editor.workOwnerReadOnly',
  'editor.workOwner', 'editor.workOwnerYouCanRecordADecision', 'editor.resumeThisWork',
  'editor.noNextStepIsListedForThis', 'editor.recipientYouCanSubmitAnUpdateWithin', 'editor.recipientReadOnlyTheUpdateAllowanceHas',
  'editor.recipientReadOnly', 'editor.download', 'editor.originalRequestFiles',
  'editor.theOriginalRequestIsUnavailableInThis', 'editor.noOriginalRequestFileIsRecorded', 'editor.adoptedFile',
  'editor.noAdoptedFileIsRecorded', 'editor.originalFilesForTheLatest', 'editor.noOriginalFileAccompaniedThisRequest',
  'editor.handoff', 'editor.previousSave', 'editor.recipientReport',
  'editor.proposedNextStep', 'editor.reportedDecisionAuthority', 'editor.nextReview',
  'editor.reportedOutcome', 'editor.reportedDeliveryTo', 'editor.recordedDecision',
  'editor.recordedNextStep', 'editor.savedWorkRecord', 'editor.theCitedNoteIsUnavailableAtThat',
  'editor.sourceAnnotation', 'editor.selectedSources', 'editor.reportedOccurrence',
  'editor.declaredSource', 'editor.attributedSource', 'editor.savedSelection',
  'editor.currentness', 'editor.recordedComparison', 'editor.recordedBasis',
  'editor.questionUpdate', 'editor.changeTarget', 'editor.sourceNoteNoNewAdoption',
  'editor.checkEvidenceInChronicle', 'editor.findSourceInChronicle', 'editor.inspectRequiredNote',
  'editor.returnToCitedNote', 'editor.exactSourceRecordJson', 'editor.selectedSourceRecordJson',
  'editor.reopenThisExactNote', 'editor.thisRevisionHasNoSelectedSourceNotes', 'workShared.revisionN',
  'workShared.revisionNAction', 'editor.resumeThisWorkRevisionN', 'editor.readPreviousQuestionRevisionN',
  'editor.readTheCitedNoteRevisionN', 'editor.sourceWorkRevisionN', 'editor.sourceAnnotationNoteN',
  'editor.readCurrentRevisionN', 'editor.inspectCitedOriginRevisionN', 'editor.theEditorBelowUsesRevisionNReading',
]);

// Same-origin, immutable scripts containing only reviewed data. Each sets a
// property on itself so two simultaneous language loads share no global state.
// The reader CSP permits only the exact digests for its surface (no connect-src).
export const languageAssets = new Map<string, string>();
function build(surface: Surface) {
  const nav = (key: Key) => key.startsWith('nav.') || key === 'home.explore' || key === 'ways.setup';
  const all = Object.keys(messages) as Key[];
  // The home page embeds a search form and sign-in help. Ship just those
  // shared messages, without pulling in the whole directory or account UI.
  const workflow = (key: Key) => /^(connect|palmer|news|explore|account|signin|entrySearch|workShared|workspace|editor|participate|sharing|settings|inbox|collabShared)\./.test(key);
  const common = all.filter(key => surface === 'home' ? !workflow(key) : nav(key));
  const body = all.filter(key => {
    if (!workflow(key)) return false;
    if (key.startsWith(surface + '.')) return true;
    if (surface === 'sharing' && recordKeys.has(key)) return true;
    if (key.startsWith('collabShared.')) return ['participate','sharing','settings','inbox'].includes(surface);
    if (key.startsWith('workShared.')) return surface === 'workspace' || surface === 'editor';
    if (surface === 'editor') return key === 'news.choose' || key === 'explore.reset';
    if (surface === 'workspace') return [
      'account.sharedWork','account.moreShared','account.requests','account.noRequests','account.moreRequests',
      'account.discover','account.workLabel','account.endShared','account.nothingShared','account.refresh','account.backHome',
      'entrySearch.contribute','entrySearch.browse','entrySearch.json','entrySearch.participate','entrySearch.guide','explore.public',
    ].includes(key);
    if (key.startsWith('signin.')) return surface === 'home' || surface === 'account' ||
      (surface === 'explore' && ['signin.paused','signin.available','signin.join','signin.full','signin.unavailable'].includes(key));
    if (surface === 'home') return key.startsWith('entrySearch.') || [
      'explore.searchWork','explore.searchAll','explore.searchStudies','explore.search','explore.filter',
      'explore.public','explore.contributions','explore.intakeOpen','explore.none','explore.checkFailed',
    ].includes(key);
    return surface === 'account' && ((key.startsWith('entrySearch.') && !['entrySearch.find','entrySearch.view'].includes(key)) || [
      'explore.cannotOpen','explore.cannotOpenHelp','explore.home','explore.work',
      'explore.own','explore.public','explore.local',
    ].includes(key));
  });
  const packs = new Map<string, Pack>();
  for (const {tag} of locales) {
    if (tag === 'en') continue;
    const table = released[tag];
    const value = (key: Key) => {
      if (!table?.[key]) throw new Error('Missing reviewed translation ' + tag + ' ' + key);
      return table[key];
    };
    const data = {
      tag, common: common.map(value),
      body: body.map(key => [messages[key], value(key)]),
    };
    const source = 'document.currentScript.augnesCopy=' + JSON.stringify(data) + ';';
    const hash = createHash('sha256').update(source).digest();
    const name = 'languages/' + surface + '-' + tag + '-' + hash.toString('hex').slice(0,16) + '.js';
    languageAssets.set(name, source);
    packs.set(tag, { source: name, integrity: 'sha256-' + hash.toString('base64') });
  }
  const policy = Array.from(packs.values(), pack => " '" + pack.integrity + "'").join('');
  const english = JSON.stringify({keys:common, values:common.map(key => messages[key])})
    .replaceAll('&','&amp;').replaceAll('<','&lt;');
  return { packs, policy, english };
}

export const dictionaries = {
  participate: build('participate'), sharing: build('sharing'),
  settings: build('settings'), inbox: build('inbox'),
  workspace: build('workspace'), editor: build('editor'),
  nav: build('nav'), home: build('home'), connect: build('connect'),
  palmer: build('palmer'), news: build('news'), explore: build('explore'), account: build('account'),
};
