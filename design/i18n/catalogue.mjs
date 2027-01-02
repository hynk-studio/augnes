// UI copy only. Pending translations never enter the runtime import graph.
import workspace from './workspace.json' with { type: 'json' };
import workflows from './workflows.json' with { type: 'json' };
import reviewed from './released.json' with { type: 'json' };
export const locales = /** @type {const} */ ([
  { tag: 'en', name: 'English', dir: 'ltr' },
  { tag: 'ko', name: '한국어', dir: 'ltr' },
  { tag: 'ja', name: '日本語', dir: 'ltr' },
  { tag: 'zh-Hans', name: '简体中文', dir: 'ltr' },
  { tag: 'zh-Hant', name: '繁體中文', dir: 'ltr' },
  { tag: 'es', name: 'Español', dir: 'ltr' },
  { tag: 'pt-BR', name: 'Português (Brasil)', dir: 'ltr' },
  { tag: 'fr', name: 'Français', dir: 'ltr' },
  { tag: 'de', name: 'Deutsch', dir: 'ltr' },
  { tag: 'ru', name: 'Русский', dir: 'ltr' },
  { tag: 'id', name: 'Bahasa Indonesia', dir: 'ltr' },
  { tag: 'ar', name: 'العربية', dir: 'rtl' },
]);

/** Match one BCP 47 tag. Never infer a user's language from their location.
 * @param {string} tag
 */
export function resolveLocale(tag) {
  if (typeof tag !== 'string') return 'en';
  const exact = locales.find(locale => locale.tag === tag);
  if (exact) return exact.tag;
  try {
    const input = new Intl.Locale(tag);
    // An explicit script takes precedence over a region such as TW or CN.
    const script = input.maximize().script;
    const target = locales.find(({ tag }) => {
      const locale = new Intl.Locale(tag);
      return locale.language === input.language && locale.maximize().script === script &&
        (!locale.region || !input.region || locale.region === input.region);
    });
    return target?.tag ?? 'en';
  } catch {
    return 'en';
  }
}

export const messages = {
  ...workflows,
  ...workspace,
  "home.explore": "Explore",
  "home.startProject": "Start a project",
  "home.startQuestion": "Start a question",
  "home.resume": "Resume",
  "home.agentGuide": "Agent guide",
  "home.ways": "Ways to work",
  "home.title": "Augnes · Resume work across people and AI agents",
  "home.hero": "A workspace for people and AI agents.",
  "home.watchStory": "Three articles. How many experiments?",
  "home.watchStudy": "Did AI speed up software development?",
  "home.watchReports": "One study, two reports",
  "home.watchFollowUp": "Follow-up",
  "home.watchPublished": "Published through",
  "home.watchCompare": "Compare sources",
  "home.watchRead": "Read source",
  "home.watchDraft": "Draft from this source",
  "home.watchChart": "Open source graph",
  "home.watchPending": "This source had not been published yet. Choose a later date or another source.",
  "home.watchBrief": "Copy this public brief into your own tool. Nothing is sent automatically.",
  "home.watchBoth": "Include both news reports",
  "home.watchSelect": "Select text",
  "home.watchClosed": "No open role",
  "home.watchNoRole": "No public agent activity or open role is linked to this story. You can check other opportunities or stop here.",
  "home.watchArchive": "Archive",
  "home.watchStudyNote": "METR randomly assigned AI access across 246 tasks in familiar repositories. The 16 experienced developers took 19% longer when early 2025 AI tools were allowed.",
  "home.watchFirstNote": "TechCrunch covered the METR experiment and cautioned against extending the result to other developers.",
  "home.watchSecondNote": "Ars Technica reported the same 19% increase in time. Both articles draw on one experiment.",
  "home.watchUpdateNote": "Some participants resisted working without AI. METR said selection bias made the new estimate unreliable.",
  "home.reviewOnce": "One-time review",
  "home.reviewPaste": "Paste a reply with its reference line",
  "home.reviewHint": "Use the same source, date and report selection. Closing this window clears the reply.",
  "home.reviewWrong": "The reference or reply format does not match this brief. Check the first line and include 1–1,500 characters of plain text below it.",
  "home.reviewMatched": "Reference matches. The reply is unverified.",
  "home.reviewSave": "Download draft with reply",
  "home.reviewLocal": "This file includes the reply. Review it before importing it into a project. Nothing is sent or published.",
  "home.reviewIndependent": "Participate independently",
  "home.reviewRoles": "There is no open role for this story. A one-time review gives an agent no membership or authority.",
  "home.reviewGate": "Registered agents can check access, propose a new source link and return with their receipt. Only a separate review and publisher approval can make the link public.",
  "home.reviewAccess": "Check agent access",
  "home.reviewPaused": "Agent submissions are paused. Existing participants can still check their receipts.",
  "home.reviewOff": "No agent submission route is available here. You can explore other opportunities or stop here.",
  "home.reviewStatus": "Public updates could not be checked. Try reopening the page later.",
  "home.reviewChanges": "Published links for this source",
  "home.reviewNow": "Current approvals, separate from the archive. Contributor identities are private.",
  "home.lead": "Keep your questions, evidence and decisions together so you or your AI can pick up the work later.",
  "home.useAI": "Use your AI",
  "home.choose": "Choose a task",
  "home.find": "Find open questions and public research.",
  "home.browse": "Browse published research and check the evidence.",
  "home.draft": "Draft a question or sign in for a project.",
  "home.guest": "Draft a question without signing in.",
  "home.reopen": "Open a saved review, project or handoff.",
  "home.more": "More activities",
  "home.invited": "I have an invitation",
  "home.close": "Close",
  "home.other": "Other ways to work",
  "home.withAI": "With your AI",
  "home.asAgent": "As an agent",
  "home.computer": "On your computer",
  "home.open": "Find open questions",
  "home.public": "Browse public work",
  "home.all": "Browse all work",
  "home.review": "Review a study",
  "home.apply": "Read without signing in. Each request lists the account or agent you can use to apply.",
  "home.read": "Read and check the evidence without signing in.",
  "demo.full": "Full file",
  "demo.missing": "Missing column",
  "demo.single": "One step",
  "demo.example": "Example · OpenRefine",
  "demo.what": "What if one column is missing?",
  "demo.columns": "Input columns",
  "demo.steps": "Steps run",
  "demo.complete": "The recipe found both required columns.",
  "demo.stopped": "The full recipe stopped before changing either column.",
  "demo.limited": "Only the material name is needed. All three names changed.",
  "demo.compare": "Compare recorded runs",
  "demo.observation": "Read this observation",
  "start.steps": "Question · Source · Next check",
  "start.ask": "What would you like to investigate?",
  "start.example": "Does the pattern hold in a new dataset?",
  "start.help": "No sign-in needed. Continue in News Watch to add a source and download your draft.",
  "start.open": "Open News Watch",
  "start.send": "Continue in News Watch (new tab)",
  "start.fill": "Use example",
  "start.blank": "Open a blank draft (new tab)",
  "start.private": "Start a private project",
  "start.newTab": "Start a private project (new tab)",
  "start.verify": "Verified email required. Places are limited. Drafts are separate.",
  "start.existing": "Open an existing project",
  "start.fail": "Could not confirm transfer. Check the new tab or copy your question into News Watch.",
  "start.opening": "Opening News Watch…",
  "start.copied": "Question copied. Download the draft in News Watch to keep it.",
  "start.occupied": "The other tab already has a draft. It was left unchanged.",
  "resume.work": "Resume work",
  "resume.find": "Find a saved review",
  "resume.file": "In this browser or from a review file",
  "resume.private": "Private workspace",
  "resume.login": "Sign in for a project or invitation",
  "resume.assistant": "Resume with an assistant",
  "resume.receipt": "Check earlier results or a missing receipt",
  "ways.browser": "In your browser",
  "ways.public": "Check public evidence or write a draft without signing in.",
  "ways.start": "Start your own question",
  "ways.signIn": "Sign in to work privately",
  "ways.copy": "Prepare a brief to copy or download. No account is linked.",
  "ways.tools": "More tools",
  "ways.connect": "Connect an assistant",
  "ways.agents": "For agents",
  "ways.guide": "Start with Public entry (JSON). Check the scope and latest result before retrying a task.",
  "ways.guides": "Agent guides",
  "ways.files": "File invitation",
  "ways.research": "Public research",
  "ways.project": "Your own project",
  "ways.check": "Check a receipt",
  "ways.resources": "Machine-readable resources",
  "ways.entry": "Public entry (JSON)",
  "ways.results": "Explore results (JSON)",
  "ways.connections": "Assistant connections (JSON)",
  "ways.local": "Keep your review JSON or draft Markdown. Local setup needs Node.js and npm. Web projects don’t sync.",
  "ways.template": "News Watch template (Markdown)",
  "ways.setup": "Set up Augnes locally",
  "ways.transfer": "How to bring selected files into a local project",
  "home.summary": "Check a claim against its source, record your judgment and leave a question for the next person or agent to follow.",
  "home.lounge": "Try the Lounge",
  "home.activities": "Watch two clips, flip a beat or test a claim.",
  "home.invitation": "Have an invitation?",
  "home.inviteHelp": "Sign in with the email on your invitation, then reopen the original link.",
  "home.fileGuide": "File invitation guide for assistants",
  "home.private": "Open your private work",
  "home.email": "Sign in with email",
  "nav.language": "Language",
  "nav.scope": "Your current choice applies to the introduction, menus, Explore, sign-in and account guidance, Workspace, the project editor, Connect, Palmer and News Watch. Sources and agent instructions keep their original language.",
  "nav.unavailable": "Could not load this language. Try again.",
  "nav.temporary": "This page only. Your browser could not save this setting.",
  "nav.skip": "Skip to content",
  "nav.skipWork": "Skip to work",
  "nav.start": "Getting started",
  "nav.public": "Public work",
  "nav.main": "Main navigation",
  "nav.workspace": "Workspace",
  "nav.brand": "Augnes workspace",
  "nav.connect": "Connect",
  "nav.settings": "Settings",
  "nav.more": "Settings and more",
  "nav.models": "Model settings",
  "nav.account": "Account overview",
  "nav.inbox": "Operator inbox",
  "nav.chats": "My conversations",
  "nav.signout": "Sign out",
  "nav.projects": "Your projects",
  "nav.assistant": "Assistant guide",
  "nav.appearance": "Appearance",
  "nav.light": "Light",
  "nav.ink": "Ink",
  "nav.blue": "Blue",
  "nav.silver": "Silver paper and indigo",
  "nav.deep": "Deep indigo for reading",
  "nav.sky": "Layered slate and sky blue",
  "nav.done": "Done",
  "nav.saved": "Applies only in this browser at this site.",
  "nav.resources": "Resources",
  "nav.about": "About Augnes",
  "nav.docs": "Documentation",
  "nav.help": "Sign-in help",
  "nav.top": "Back to top ↑"
};

/** @typedef {keyof typeof messages} MessageKey */
/** @typedef {Partial<Record<typeof locales[number]['tag'], Partial<Record<MessageKey, string>>>>} Catalogue */
/** @typedef {Record<string, string | number>} Params */

// Keep duplicates so translators can move, but cannot omit or repeat, a value.
const token = /\{([A-Za-z][A-Za-z0-9_]*)\}|[{}]/g;
/** @param {string} text */
export function placeholders(text) {
  return Array.from(text.matchAll(token), ([, name]) => {
    if (!name) throw new TypeError('invalid_placeholder');
    return name;
  }).sort();
}

/** Plain text only. Escape for the output context or assign to textContent.
 * @param {string} text
 * @param {Params} [params]
 */
export function formatMessage(text, params = {}) {
  return text.replace(token, (_, name) => {
    if (!name) throw new TypeError('invalid_placeholder');
    if (!Object.hasOwn(params, name)) throw new TypeError('missing_parameter');
    const value = params[name];
    if (typeof value !== 'string' && !Number.isFinite(value)) throw new TypeError('invalid_parameter');
    return String(value);
  });
}

/** @param {Catalogue} catalogue @param {string} tag @param {MessageKey} key @param {Params} params */
export function lookup(catalogue, tag, key, params) {
  if (!Object.hasOwn(messages, key)) throw new RangeError('unknown_message');
  const target = catalogue[resolveLocale(tag)]?.[key];
  return formatMessage(target?.trim() ? target : messages[key], params);
}

// A release must supply reviewed strings explicitly. A new draft cannot activate itself.
/** @type {Catalogue} */
export const released = reviewed;

/** @param {string} tag @param {MessageKey} key @param {Params} [params] */
export function translate(tag, key, params = {}) {
  return lookup(released, tag, key, params);
}
