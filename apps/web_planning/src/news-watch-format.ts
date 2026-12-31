export const newsWatchHeading = '# News Watch · Edition 1';
export const newsWatchFields = [
  { name: 'question', label: 'Reporting question', prompt: 'What question do you want to follow across editions?' },
  { name: 'source', label: 'First source', prompt: 'Give the source title, its date and a link or passage you can find again.' },
  { name: 'trigger', label: 'Next check', prompt: 'What release, correction or observation would make you revisit the question?' },
] as const;

export function newsWatchMarkdown(value: (field: typeof newsWatchFields[number]) => string) {
  return newsWatchHeading + '\n\n' + newsWatchFields.map(field => `## ${field.label}\n\n${value(field)}`).join('\n\n') + '\n';
}
