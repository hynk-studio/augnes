// Shared geometry for Companion and Web. The adjacent text names the actual
// event. A recorded decision may be a deferral or rejection, never infer adoption.
export const foldPaths = {
  prior: 'M4 7 12 16 4 25M11 7l8 9-8 9M19 16h9',
  source: 'M3 16C9 16 9 5 16 5s7 11 13 11M3 16c6 0 7-5 13-5s7 5 13 5M3 16c6 0 7 5 13 5s7-5 13-5M3 16c6 0 6 11 13 11s7-11 13-11M15 16h2',
  question: 'M2 16h5m4 0h1M21 6c0 6 3 10 9 10-6 0-9 4-9 10 0-6-3-10-9-10 6 0 9-4 9-10Z',
  open: 'M2 16h10M12 7v18M20 7v18M20 16h10',
  recorded: 'M2 16h28M12 7v18M20 7v18M12 11h8v10h-8Z',
};
export type FoldMarkKind = keyof typeof foldPaths;
