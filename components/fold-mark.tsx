import { foldPaths, type FoldMarkKind } from "@/design/fold";

export function FoldMark({ kind }: { kind: FoldMarkKind }) {
  return (
    <svg aria-hidden="true" focusable="false" className={`fold-mark fold-${kind}`}
      viewBox="0 0 32 32" width="22" height="22" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" fill={kind === "recorded" ? "currentColor" : "none"}>
      <path d={foldPaths[kind]} />
    </svg>
  );
}
