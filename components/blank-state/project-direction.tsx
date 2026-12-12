"use client";

import { projectClientHref } from "@/lib/vnext/project-client-href";
import { directionAccessChecks, pendingDirectionReview } from "@/lib/vnext/project-direction-reconsideration";

import { WorkHandoff } from "./work-handoff";
import { useEffect, useState } from "react";
import { StatelessSourceReview } from "./stateless-source-review";
import { useRouter } from "next/navigation";
import { childReturnKind, type DirectionContent, type DirectionProposalView, type DirectionView } from "@/lib/vnext/project-direction";

const childReturnLabels = {
  returned_proposal: "Child proposal",
  receipt_linked_result: "Receipt-linked child result",
  source_unavailable: "Child return with incomplete source information",
};

function ChildReturn({ entry }: { entry: DirectionProposalView }) {
  const kind = childReturnKind(entry);
  const { child_result: child, content, principal, reason } = entry.value;
  return <li data-child-return-kind={kind}>
    <p><strong>{childReturnLabels[kind]}</strong> · {content.purpose}</p>
    <p>{reason} · Returned by {principal.id}</p>
    {content.criteria.length > 0 && <p>Proposed progress criteria: {content.criteria.join("; ")}</p>}
    {content.constraints.length > 0 && <p>Proposed constraints: {content.constraints.join("; ")}</p>}
    <details data-direction-sources>
      <summary>Return sources</summary>
      <dl>
        <dt>Return record</dt><dd>{entry.ref}</dd>
        <dt>Parent direction at return</dt><dd>{entry.value.basis_ref ?? "Unknown"}</dd>
        <dt>Child project</dt><dd>{child?.project_id ?? "Unknown"}</dd>
        <dt>Child direction at return</dt><dd>{child?.direction_ref ?? "Unknown"}</dd>
        {kind === "receipt_linked_result" && <>
          <dt>Child run receipt</dt><dd>{child?.receipt_id}</dd>
          <dt>Receipt fingerprint</dt><dd>{child?.receipt_fingerprint}</dd>
        </>}
      </dl>
      {kind === "receipt_linked_result" && <p>Use access to the child project to inspect its receipt.</p>}
    </details>
  </li>;
}

function editorFor(state: DirectionView) {
  const value = state.effective?.value.content;
  return { basis: state.effective?.ref ?? null, revision: state.effective?.value.revision ?? 0, dirty: false,
    purpose: value?.purpose ?? "", criteria: value?.criteria.join("\n") ?? "", constraints: value?.constraints.join("\n") ?? "", reason: "" };
}

function DirectionBasis({ entry, reference }: { entry?: DirectionView["history"][number] | null; reference: string | null }) {
  if (!entry) return <dd>{reference ? <code>{reference}</code> : "Unknown"}</dd>;
  const { content, reason, revision, status } = entry.value;
  return <dd>
    <p>Revision {revision} · {status} · {content.purpose}</p>
    {content.criteria.length > 0 && <p>Progress criteria: {content.criteria.join("; ")}</p>}
    {content.constraints.length > 0 && <p>Constraints: {content.constraints.join("; ")}</p>}
    <p>Decision reason: {reason}</p><code>{entry.ref}</code>
  </dd>;
}

function PendingWorkDirection({ state }: { state: DirectionView }) {
  const review = pendingDirectionReview(state);
  if (!review) {
    const checks = directionAccessChecks(state);
    return checks.length ? <p role="status">{checks.join(" ")}</p> : null;
  }
  const { work, selected, current } = review;
  const shared = current !== null && work.direction_ref === current.ref;
  return <>
    <p role="status">Reconsider pending work. {review.reason}</p>
    <details data-direction-sources>
      <summary>Compare direction and sources</summary>
      <dl>
        <dt>Prepared work</dt><dd><code>{work.packet_id}</code></dd>
        {!shared && <><dt>Direction used to prepare the work</dt>
          <DirectionBasis entry={selected} reference={work.direction_ref} /></>}
        <dt>{shared ? "Direction used by the work and current project" : "Current project direction"}</dt>
        <DirectionBasis entry={current} reference={current?.ref ?? null} />
        {!state.parent_current && current?.value.parent && <>
          <dt>Parent direction named in the delegation</dt><dd><code>{current.value.parent.direction_ref}</code></dd>
          <dt>Delegation</dt><dd><code>{current.value.parent.delegation_ref}</code></dd></>}
        {!state.authority_current && current?.value.authority_ref && <>
          <dt>Role authority</dt><dd><code>{current.value.authority_ref}</code></dd></>}
      </dl>
    </details>
  </>;
}

export function ProjectDirection({ projectId, initial }: { projectId: string; initial: DirectionView }) {
  const router = useRouter();
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  const [state, setState] = useState(initial);
  const childReturns = state.proposals.filter(entry => entry.value.kind === "return");
  const [editor, setEditor] = useState(() => editorFor(initial));
  const { purpose, criteria, constraints, reason } = editor;
  const edit = (field: "purpose" | "criteria" | "constraints" | "reason", value: string) => setEditor(previous => ({ ...previous, [field]: value, dirty: true }));
  const conflict = editor.basis !== (state.effective?.ref ?? null);
  useEffect(() => {
    setState(previous => (previous.effective?.value.revision ?? 0) > (initial.effective?.value.revision ?? 0) ? previous : initial);
    setEditor(previous => previous.dirty || previous.revision > (initial.effective?.value.revision ?? 0) ? previous : editorFor(initial));
  }, [initial]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [files, setFiles] = useState([{ path: "", contains: "" }, { path: "", contains: "" }]);
  const [agenda, setAgenda] = useState<string | null>(null);
  const [agentRoot, setAgentRoot] = useState("");
  const [agentName, setAgentName] = useState("");
  const [agentPurposes, setAgentPurposes] = useState("");
  const [child, setChild] = useState(false);
  const [contribution, setContribution] = useState("");
  const [returnQuestion, setReturnQuestion] = useState("");
  const [agentCredential, setAgentCredential] = useState<string | null>(null);
  const route = `/api/vnext/operator/project-direction?project_id=${encodeURIComponent(projectId)}`;
  const lines = (value: string) => value.split("\n").map(v => v.trim()).filter(Boolean);
  const content = (): DirectionContent => ({ purpose, criteria: lines(criteria), constraints: lines(constraints) });
  async function request(url: string, body?: unknown) {
    const response = await fetch(url, { method: body ? "POST" : "GET", credentials: "same-origin", cache: "no-store",
      headers: { "Augnes-Project-Id": projectId, ...(body ? { "Content-Type": "application/json" } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}) });
    const value = await response.json();
    if (!response.ok) throw new Error(response.status === 401 || response.status === 404
      ? "Open protected project review to establish local access, then return here."
      : value.error === "project_direction_define_ordinary_work_first" ? "Define the current work before preparing an inspection."
      : value.error === "project_direction_stale_revision" ? "Direction changed while this form was open. Refresh and review the current version."
      : value.error === "project_direction_revocation_committed_readback_unavailable" ? "Revocation was saved, but current direction could not be loaded. Refresh direction to inspect the saved withdrawal."
      : value.error === "project_direction_revocation_time_conflict" ? "Role access is unchanged. Refresh direction and retry the same action once the clock is past the role’s last recorded use."
      : value.error === "project_direction_history_bound" ? "Direction history has reached its limit for this action. Refresh direction to see the space for owner decisions. Existing roles can still be revoked."
      : value.error === "project_direction_decision_time_conflict" ? "Another project record has the same or a later time. Refresh direction and save after that time."
      : "The request was not confirmed. Refresh direction to inspect its outcome. If access expired, reopen protected project review before continuing.");
    return value;
  }
  async function act(action: () => Promise<void>) {
    setBusy(true); setMessage("");
    try { await action(); router.refresh(); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Request unavailable."); }
    finally { setBusy(false); }
  }
  async function decide(selected = content(), proposalRef: string | null = null) {
    const result = await request(route, { action: state.continuation_slots === undefined ? "decide" : "continue_decision", expected_ref: editor.basis, content: selected,
      reason: reason || (state.effective ? "" : "Initial working direction"), status: "active", proposal_ref: proposalRef });
    setState(result.state); setEditor(editorFor(result.state)); setAgenda(null); setMessage("Direction saved. Pending work must use this revision; earlier work and evidence remain unchanged.");
  }
  return <section id="project-direction" className="blank-state-project-direction" aria-label="Project direction" data-project-direction="v0.1" data-project-direction-hydrated={hydrated ? "true" : "false"}>
    <p className="blank-state-region-label">Project direction</p>
    <p>{state.effective?.value.content.purpose ?? "What would you like this project to explore or achieve?"}</p>
    {state.effective && <p>Decision authority: {state.effective.value.principal.kind === "human" ? "You" : state.effective.value.principal.id.replace(/^role:/, "")} · Revision {state.effective.value.revision} · {state.effective.value.status}</p>}
    <button disabled={busy || !hydrated} onClick={() => void act(async () => {
      const result = await request(route); setState(result.state);
      setEditor(previous => previous.dirty ? previous : editorFor(result.state)); setAgenda(null);
    })}>Refresh direction</button>
    {conflict && <div role="status"><p>Direction changed outside this editor. Your unsaved edits are preserved; review the latest direction before editing it.</p>
      <button disabled={busy} onClick={() => { setEditor(editorFor(state)); setAgenda(null); }}>Discard edits and load latest direction</button>
    </div>}
    <PendingWorkDirection state={state} />
    <details data-direction-editor>
      <summary>{state.effective ? "Review or change direction" : "Add a direction (optional)"}</summary>
      <p>A short outcome or open question is enough. Direction guides task selection; accepted goals and factual support retain their existing review process.</p>
      {state.effective?.value.principal.kind !== "agent" && <form onSubmit={event => { event.preventDefault(); void act(() => decide()); }}>
        {state.continuation_slots !== undefined && <p>{state.continuation_slots > 0
          ? `Ordinary direction history is full. ${state.continuation_slots} records are available for owner decisions and work that cites them. Saving a continuation requires a compatible version to reopen this history.`
          : "Direction history is full. The saved decisions remain available to read, and space is reserved for outstanding role withdrawals."}</p>}
        <label>Desired outcome or open question<textarea aria-label="Desired outcome or open question" maxLength={600} value={purpose} onChange={e => edit("purpose", e.target.value)} required /></label>
        {state.effective && <label>Why change direction?<input aria-label="Why change direction?" value={reason} maxLength={600} onChange={e => edit("reason", e.target.value)} required /></label>}
        <details><summary>Progress criteria and constraints</summary>
          <label>Useful progress (one per line)<textarea aria-label="Useful progress (one per line)" value={criteria} onChange={e => edit("criteria", e.target.value)} /></label>
          <label>Constraints (one per line)<textarea aria-label="Constraints (one per line)" value={constraints} onChange={e => edit("constraints", e.target.value)} /></label>
        </details>
        <button disabled={busy || !hydrated || conflict || state.continuation_slots === 0} type="submit">{state.continuation_slots === undefined ? "Save direction" : "Save next direction"}</button>
      </form>}
      {state.proposals.filter(entry => entry.value.kind === "proposal").map(proposal => <div key={proposal.ref}>
        <p>Proposed direction: {proposal.value.content.purpose}</p>
        <p>Proposed progress criteria: {proposal.value.content.criteria.join("; ") || "None specified"}</p>
        <p>Proposed constraints: {proposal.value.content.constraints.join("; ") || "None specified"}</p>
        <p>{proposal.value.reason} · Proposed by {proposal.value.principal.id}</p>
        {state.effective?.value.principal.kind === "human" && <button disabled={busy || !hydrated || !reason || conflict || state.continuation_slots === 0 || proposal.value.basis_ref !== state.effective.ref} onClick={() => void act(() => decide(proposal.value.content, proposal.ref))}>Use this proposed direction</button>}
      </div>)}
      <details><summary>Direction history and delegation</summary>
        <p>Creation attribution: {state.history[0]?.value.created_by?.id ?? "Not recorded for this existing project"}. Direction permission never authorizes execution or increases resources.</p>
        {state.effective?.value.parent && <p>Delegated contribution: {state.effective.value.parent.contribution}. Return: {state.effective.value.parent.return_question}.</p>}
        <ol id="project-direction-decisions">{state.history.map(h => <li key={h.ref}>{h.value.content.purpose} — {h.value.reason} ({h.value.at})</li>)}</ol>
      </details>
    </details>
    {childReturns.length > 0 && <details>
      <summary>Child returns ({childReturns.length})</summary>
      <p>Parent decisions are recorded in the <a href="#project-direction-decisions">direction history</a>.</p>
      <ul>{childReturns.map(entry => <ChildReturn key={entry.ref} entry={entry} />)}</ul>
    </details>}
    {state.effective && <details><summary>Prepare a source inspection</summary>
      <p>Select up to two top-level text files in this project and the text to check. This prepares ordinary work; authorization remains a separate action.</p>
      {files.map((file, index) => <div key={index}>
        <label>Source file {index + 1}<input aria-label={`Source file ${index + 1}`} value={file.path} onChange={e => setFiles(files.map((f, i) => i === index ? { ...f, path: e.target.value } : f))} /></label>
        <label>Text to check {index + 1}<input aria-label={`Text to check ${index + 1}`} value={file.contains} onChange={e => setFiles(files.map((f, i) => i === index ? { ...f, contains: e.target.value } : f))} /></label>
      </div>)}
      <button disabled={busy || !hydrated} onClick={() => void act(async () => {
        const result = await request(route, { action: "prepare_inspection", expected_ref: state.effective!.ref, files: files.filter(f => f.path) });
        setAgenda(result.agenda_ref); setMessage("Inspection prepared. Review its permission and bounds before arming.");
      })}>Prepare inspection</button>
      {agenda && <div><p>One attempt, at most 10 seconds, two files and 65,536 bytes. No commands, model calls or network. This action arms and runs the qualified foreground host for up to 15 seconds. Existing project automation permission must also allow it.</p>
        <button disabled={busy || !hydrated} onClick={() => void act(async () => {
          const endpoint = "/api/vnext/operator/prospective-reentry";
          const preview = await request(`${endpoint}?agenda_ref=${encodeURIComponent(agenda)}&preview=authorization`);
          const authorized = await request(endpoint, { action: "authorize", authorization: preview.authorization_preview });
          await request(endpoint, { action: "arm", agenda_ref: agenda, authorization_ref: { grant_id: authorized.authorization.grant_id, grant_fingerprint: authorized.authorization.grant_fingerprint } });
          const completed = await request(route, { action: "run_inspection", agenda_ref: agenda });
          setMessage(completed.inspection.state?.receipt_id
            ? "Inspection returned a recorded result and reconsidered the agenda. Review the result in the workplane before defining the next task."
            : "The bounded host ended. Review the recorded agenda and execution state before trying again."); setAgenda(null);
        })}>Authorize and inspect</button></div>}
    </details>}
    <StatelessSourceReview projectId={projectId} />
    <WorkHandoff key={projectId} projectId={projectId} />
    <details><summary>Authorize a bounded agent role</summary>
      <p>Authorize direction decisions for the next hour, up to 8 mutations and one new project. The role can choose among the directions below without repeated confirmation. It receives no execution permission.</p>
      <label>New project name<input value={agentName} onChange={e => setAgentName(e.target.value)} /></label>
      <label>Existing project folder<input value={agentRoot} onChange={e => setAgentRoot(e.target.value)} /></label>
      <label>Allowed directions (one per line)<textarea value={agentPurposes} onChange={e => setAgentPurposes(e.target.value)} /></label>
      <label><input type="checkbox" checked={child} onChange={e => setChild(e.target.checked)} />Delegate this as a child of the current project</label>
      {child && <><label>Why separate, and intended contribution<input value={contribution} onChange={e => setContribution(e.target.value)} /></label>
        <label>Result or question to return<input value={returnQuestion} onChange={e => setReturnQuestion(e.target.value)} /></label></>}
      <button disabled={busy || !hydrated || child && !state.effective} onClick={() => void act(async () => {
        const result = await request(route, { action: "authorize_agent", role: "role:direction-researcher", allowed_directions: lines(agentPurposes).map(purpose => ({ purpose, criteria: [], constraints: [] })),
          max_mutations: 8, expires_in_minutes: 60, creation_slots: [{ root: agentRoot, display_name: agentName,
            delegation: child ? { expected_parent_ref: state.effective!.ref, why: contribution, contribution, return_question: returnQuestion } : null }] });
        setAgentCredential(result.credential); setState(result.state); setMessage("Bounded role authorized. Copy access directly to the intended local agent; no project or execution has started.");
      })}>Authorize role</button>
      {agentCredential && <button onClick={() => void act(async () => { await navigator.clipboard.writeText(agentCredential); setAgentCredential(null); setMessage("Agent access copied. Keep it out of prompts, logs and project files."); })}>Copy agent access once</button>}
      {state.grants.map(grant => <div key={grant.record.ref}>
        <p>{grant.record.value.principal.id.replace(/^role:/, "")} · {grant.revocation ? "Revoked" : grant.available ? "Authorized" : "Inactive"} · expires {grant.record.value.expires_at}</p>
        {grant.revocation && <p>Revoked by {grant.revocation.value.principal.id} at {grant.revocation.value.at}: {grant.revocation.value.reason}</p>}
        {grant.projects.length > 0 && <><p>Renew direction access for: {grant.projects.map(p => p.display_name).join(", ")}. Keep the same allowed directions, at most 8 decisions for one hour, and the current parent direction. Previous access ends.</p>
          <button disabled={busy || !hydrated} onClick={() => void act(async () => {
            const result = await request(route, { action: "renew_agent", grant_ref: grant.record.ref,
              projects: grant.projects.map(p => ({ project_id: p.project_id, expected_ref: p.direction_ref })), expires_in_minutes: 60, max_mutations: 8 });
            setState(result.state); setAgentCredential(result.credential); setMessage("Replacement access authorized for the same logical role. The agent must reconsider the current direction before preparing new work.");
          })}>Renew role access</button></>}
        {grant.available && <button disabled={busy || !hydrated} onClick={() => void act(async () => {
          const result = await request(route, { action: "revoke_agent", grant_ref: grant.record.ref, reason: "User ended this delegation" });
          setState(result.state); setAgentCredential(null); setMessage("Agent delegation revoked.");
        })}>Revoke role access</button>}
      </div>)}
    </details>
    {message && <p role="status">{message}</p>}
    {state.pending_work.length > 0
      ? <a href={projectClientHref("/workbench/semantic-review#current-work-definition-title", projectId)}>Review current work and its sources</a>
      : <a href={projectClientHref("/workbench/semantic-review", projectId)}>Protected project review</a>}
  </section>;
}
