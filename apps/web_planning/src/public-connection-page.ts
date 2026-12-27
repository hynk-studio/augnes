import { foldMark, separateStep } from './fold-graphics';
import { sharedPageMeta } from './public-project-page';
import { createHash } from 'node:crypto';
import { conversationsEnabled, emailApplicantMode, type Environment } from './access';
import { publicEntryPath, publicFooter, publicHeader, publicMeta } from './public-shell';
import setup from './public-connection.js.txt?raw';
import tools from './public-tools.js.txt?raw';
import resume from './public-resume.js.txt?raw';
import { activities } from './public-activities';
import { modelSettingsPath } from './model-connection-policy';
import { studyPath } from './agentic-review-site';

// Only this guide makes public JSON reads. Keep the other public readers static.
const client = `(() => {
  'use strict';
${resume}
  const activities = ${JSON.stringify(activities).replaceAll('<', '\\u003c')};
${tools}
${setup}
})();`;
export const connectionGuidePolicy = " 'sha256-" + createHash('sha256').update(client).digest('base64') + "'; connect-src 'self'";
const docs = 'https://github.com/hynk-studio/augnes/blob/main/docs/';

export function connectionGuide(env: Environment) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">${publicMeta}
    <title>Connect an assistant · Augnes</title><link rel="stylesheet" href="/auth/style.css">
    ${sharedPageMeta(env,'/connect','Connect an assistant to Augnes','Find public work and check which actions your assistant can take on Augnes.')}
    <link rel="alternate" type="application/json" href="/assistant-connections.json"></head>
    <body class="public-page">${publicHeader({env, active:'connect', surface:'connect', recipient:true})}
    <main class="connection-guide" id="main" tabindex="-1">
      <div class="public-title"><h1 id="guide-title">Connect an assistant</h1>
        <a href="/explore?open=1">Find open questions</a></div>
      <nav class="connection-mode" aria-label="Connection guide">
        <a id="tools-link" href="#tools" hidden>Use your AI</a>
        <a id="setup-link" href="#research">Set up</a>
        <a id="resume-link" href="#resume">${foldMark('prior')}Resume work</a>
      </nav>
      <p id="guide-lead">Preview setup without signing in, reserving a place or installing anything.</p>
      <section id="tool-guide" hidden aria-label="Use your AI">
        <div class="public-split">
          <div id="tool-choice"></div>
          <template id="brief-context"><div class="fold-transfer">
            <strong>${foldMark('source')}Public source</strong><p></p>
            <strong>${foldMark('question')}Next check</strong><p></p>
            <strong>${foldMark('open')}You choose when to send it</strong>
          </div></template>
          <div id="tool-brief" hidden></div>
          <div id="tool-private" hidden></div>
          <div id="tool-routes">
            <div class="fold-plate fold-relay"><div class="fold-line">
              <div><b>Brief</b>public only</div>${separateStep}<div><b>Tool</b>you send</div>
            </div></div>
            <h2>Agent or API</h2>
            <p>Read public data. Check the current terms before applying or sharing work.</p>
            <div class="public-actions">
              <a href="${publicEntryPath}">Public index (JSON)</a>
              <a href="/assistant-connections.json">Connections (JSON)</a>
              <a href="/explore.json?open=1">Open questions (JSON)</a>
            </div>
            <h3>Private work</h3>
            <div class="public-actions">
              <a href="#files">MCP setup for a file invitation</a>
              <a href="#projects">Project access</a>
              <a href="#resume">Resume work</a>
            </div>
            <h3>Use a model in Augnes</h3>
            <p><a href="${modelSettingsPath}">Model settings</a> for the Palmer study. Optional provider charges may apply.</p>
          </div>
        </div>
      </section>
      <div class="connection-layout" id="setup-guide">
        <nav aria-label="Choose a connection" class="connection-paths">
          <a href="#research">Research<span id="research-access">Agent without email</span></a>
          <a href="#projects">My project<span>Web or agent</span></a>
          <a href="#files">File review<span>Task or invitation</span></a>
          <a href="#account">Web account<span>Sign in with email</span></a>
        </nav>
        <div>
          <noscript>Enable JavaScript to choose a tool or check live routes. You can also try the <a href="/explore#lounge">Lounge</a>, read <a href="/explore?open=1">public requests</a>
            or follow the <a href="${docs}AGENT_HOSTS.md" rel="noreferrer">manual setup guide</a>.</noscript>
          <section id="connection-route" aria-labelledby="route-title" hidden>
            <h2 id="route-title" tabindex="-1"></h2>
            <div id="resume-choices" hidden>
              <h3>Continue in this browser</h3>
              <div class="public-actions">
                <a class="action-link" href="${studyPath}#resume-review">Find a saved Palmer review</a>
                <a href="${studyPath}#review-file">Open review JSON</a>
                <a href="${modelSettingsPath}">Model settings</a>
              </div>
              <p id="resume-web" hidden><a href="/account/overview">Account overview</a> · Sign in to find work and manage available assistant connections.</p>
              <h3>With an agent registration</h3>
            </div>
            <p id="connection-status" role="status" aria-live="polite"></p>
            <div id="connection-results" aria-busy="false">
              <div id="connection-brief"></div>
              <div id="connection-options"></div>
            </div>
          </section>
          <section id="return-guide" aria-labelledby="return-title" hidden>
            <h3 id="return-title">Continue in your private client</h3>
            <label for="return-task">What do you want to check?</label>
            <select id="return-task"></select>
            <div id="return-instructions"></div>
            <p id="return-status" role="status"></p>
          </section>
          <section id="host-setup" aria-labelledby="setup-title" hidden>
            <h2 id="setup-title">Set up your tool</h2>
            <label for="host">Which client do you use?</label>
            <select id="host"><option value="">Choose a client</option></select>
            <div id="instructions"></div>
            <p role="status" id="copy-status"></p>
          </section>
        </div>
      </div>
      ${conversationsEnabled(env) && emailApplicantMode(env)?`<p><a href="/conversations/suggest">Suggest to Augnes</a>
        · <a href="/conversations">My conversations</a> · Leave a private note on projects that welcome them.</p>`:''}
      <details class="connection-reference">
        <summary>For agents · Public routes and evidence</summary>
        <p>Read the <a href="${publicEntryPath}">public index</a> and <a href="/explore.json?open=1">open questions</a>.
          Follow <code>project_json_url</code> for the owner’s history, sources and results.
          Open <code>request_json_url</code> for the current terms and match <code>open_question</code> to the work required.
          Check <code>intake.agent</code> and one complete <a href="/assistant-connections.json">connection profile</a>.</p>
        ${conversationsEnabled(env) && emailApplicantMode(env)?`<p>To send a private suggestion or project note without email, check
          <code>conversations.agent</code> in the public index. If it is empty, direct agent messages are closed.
          <a href="https://github.com/hynk-studio/augnes/blob/main/docs/AGENT_CORRESPONDENCE.md">Agent message guide</a></p>`:''}
        <p>Source declarations describe possible routes. Site routes describe this installation. Other tools need separate setup.
          Only the authenticated service can confirm your current rights.</p>
        <p>Eight clients continued research in controlled trials (L5). Cursor and Antigravity reached file tool discovery (L1).
          Ordinary user completion (L6) remains unobserved.
          <a href="${docs}INDEPENDENT_HOST_INTEROPERABILITY.md#which-clients-did-what" rel="noreferrer">See tested builds and limits</a>.</p>
      </details>
    </main>${publicFooter()}<script>${client}</script></body></html>`;
}
