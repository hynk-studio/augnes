import type { ProjectWorkInitializationV01 } from "@/types/vnext/project-work-initialization";
import type { TaskContextPacketSelectedEntryV01 } from "@/types/vnext/task-context-packet";
import styles from "./semantic-review.module.css";

type DecisionCriteria = NonNullable<ProjectWorkInitializationV01["decision_criteria"]>;
type Condition = DecisionCriteria["methods"][number]["conditions"][number];

const methodStatus = {
  supported: "Supported",
  other_context: "Applies in another context",
  missing: "Missing evidence",
  conflicting: "Conflicting evidence",
  withdrawn: "Withdrawn",
};

function observationLabel(condition: Condition) {
  switch (condition.availability) {
    case "observed": return condition.value ? "Observed true" : "Observed false";
    case "checked_absent": return "Checked and absent";
    case "not_yet_observed": return "Not yet observed";
    case "channel_unavailable": return "Observation channel unavailable";
    case "conflicting": return "Conflicting observations";
  }
}

export function WorkDecisionCriteria({ criteria, notes }: {
  criteria: DecisionCriteria;
  notes: TaskContextPacketSelectedEntryV01[];
}) {
  const cutoff = Date.parse(criteria.information_cutoff);
  const selected = new Map(notes.map(note => [note.source_ref, note]));
  function sources(label: string, refs: string[]) {
    return refs.map((ref, index) => {
      const note = selected.get(ref);
      const observed = note?.external_ref?.observed_at;
      const name = refs.length > 1 ? `${label} ${index + 1}` : label;
      if (note && (!observed || Date.parse(observed) <= cutoff)) {
        return <a key={ref} href={`#${note.entry_id}`}>{name}</a>;
      }
      return <details key={ref}>
        <summary>{name} unavailable</summary>
        <p>{note ? "Recorded after this cutoff." : "No selected source matches this reference."}</p>
        <code>{ref}</code>
      </details>;
    });
  }

  return <section className={styles.decisionCriteria} data-decision-criteria aria-labelledby="decision-criteria-title">
    <h3 id="decision-criteria-title">Decision handoff</h3>
    <p>{criteria.decision}</p>
    <p>Direction owner · {criteria.direction_owner
      ? `${criteria.direction_owner.id} (${criteria.direction_owner.kind})`
      : "Unavailable"}</p>
    <div className={styles.criteriaScroll} role="region" aria-label="Decision criteria" tabIndex={0}>
      <table>
        <caption>Declared decision criteria
          <span className={styles.criterionDetail}>Each method requires all of its listed conditions.</span>
        </caption>
        <thead><tr><th scope="col">{criteria.methods.length > 1 ? "Alternative method" : "Method"}</th><th scope="col">Required condition</th><th scope="col">Selected evidence</th></tr></thead>
        {criteria.methods.map(method => {
          const conditions = method.conditions.length ? method.conditions : [null];
          return <tbody key={method.id}>{conditions.map((condition, index) =>
            <tr key={condition ? `${condition.kind}:${condition.key}` : "no-condition"}>
              {index === 0 && <th scope="rowgroup" rowSpan={conditions.length}>
                {method.action}
                <span className={styles.criterionDetail}><code>{method.id}</code> · {methodStatus[method.status]}</span>
                <div className={styles.criterionSources}>
                  {sources("Method source", [method.source_ref])}
                  {sources("Supporting source", method.support_refs)}
                  {sources("Conflicting source", method.conflict_refs)}
                </div>
              </th>}
              <th scope="row">{condition ? <>
                {condition.inspection
                  ? <><code>{condition.inspection.path}</code> {condition.expected ? "contains" : "does not contain"} <q>{condition.inspection.contains}</q></>
                  : <><code>{condition.key}</code> must be {condition.expected ? "true" : "false"}</>}
                <span className={styles.criterionDetail}>{condition.kind === "premise" ? "Premise" : "Context"}</span>
              </> : "No condition declared"}</th>
              <td>{condition ? <>
                {observationLabel(condition)}
                <div className={styles.criterionSources}>{sources("Observation source", condition.observation_refs)}</div>
              </> : "No condition to assess"}</td>
            </tr>
          )}</tbody>;
        })}
      </table>
    </div>
    <p><strong>Suggested next step</strong> · {criteria.next_action}</p>
    <p className={styles.muted}>Evidence cutoff · <time dateTime={criteria.information_cutoff}>{criteria.information_cutoff}</time></p>
    <div className={styles.criterionSources}>
      {sources("Decision source", [criteria.agenda_ref])}
      {sources("Direction source", [criteria.direction_ref])}
      {sources("Decision support", criteria.agenda_support_refs)}
    </div>
  </section>;
}
