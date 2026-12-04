"use client";

import { useState } from "react";
import type { TaskContextPacketSelectedEntryV01 } from "@/types/vnext/task-context-packet";
import styles from "./semantic-review.module.css";

export function CurrentWorkSourceExcerpt({ note, comparing = false }: {
  note: TaskContextPacketSelectedEntryV01;
  comparing?: boolean;
}) {
  const observedAt = note.external_ref?.observed_at;
  return <>
    <strong>{note.why_included}</strong>
    <p style={{ whiteSpace: "pre-wrap" }} data-current-work-source-identity>{note.compatibility_source_ref?.external_id}</p>
    <p className={styles.muted} data-current-work-source-provenance>{note.trust_class.replaceAll("_", " ")}</p>
    {observedAt ? <p className={styles.muted}>Source time: <time dateTime={observedAt}>{observedAt}</time></p>
      : comparing && <p className={styles.muted}>Source time unknown</p>}
    <p style={{ whiteSpace: "pre-wrap" }} data-current-work-source-text>{note.bounded_summary}</p>
    {comparing && note.source_ref && <details><summary>Source binding</summary><code>{note.source_ref}</code></details>}
  </>;
}

export function CurrentWorkSourceComparison({ notes }: { notes: TaskContextPacketSelectedEntryV01[] }) {
  const [open, setOpen] = useState(false);
  const [first, setFirst] = useState("");
  const [second, setSecond] = useState("");
  if (notes.length < 2) return null;

  const choices = notes.length === 2 ? notes.map(note => note.entry_id) : [first, second];
  return <details className={styles.disclosure} data-current-source-comparison
    onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>Compare two saved source notes</summary>
    {open && <>
      <p className={styles.muted}>These excerpts are selected for the current work. Their claims still need verification.</p>
      <div className={styles.sourceComparison}>
      {choices.map((choice, index) => {
        const title = index === 0 ? "First source" : "Second source";
        const note = notes.find(entry => entry.entry_id === choice);
        return <div className={styles.materialCard} key={title}>
          {notes.length === 2 ? <h3>{title}</h3> : <label>{title}
            <select aria-label={title} value={choice} onChange={event => (index === 0 ? setFirst : setSecond)(event.target.value)}>
              <option value="">Choose a source note</option>
              {notes.map((entry, position) => <option key={entry.entry_id} value={entry.entry_id}
                disabled={entry.entry_id === choices[1 - index]}>
                {position + 1}. {entry.compatibility_source_ref?.external_id ?? entry.why_included}
              </option>)}
            </select>
          </label>}
          {note && <CurrentWorkSourceExcerpt note={note} comparing />}
        </div>;
      })}
      </div>
    </>}
  </details>;
}
