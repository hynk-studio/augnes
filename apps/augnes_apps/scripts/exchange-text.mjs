// Shared by the private Web editor and the stdio reviewer. Keep untouched
// source bytes, including a BOM and line endings, outside the replacement.
export const editableExchangeName = name => /\.(?:md|markdown|txt)$/i.test(name);
export function decodeExchangeText(bytes, name) {
  if (!editableExchangeName(name) || bytes.length > 32768)
    throw new Error('Use a byte offset or search to read larger text, or download the original. Whole-text editing supports UTF-8 up to 32 KiB.');
  const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/u.test(text))
    throw new Error('Use the private Web download for non-text material.');
  return text;
}

export function replaceExchangePassage(source, find, replacement) {
  const first = source.indexOf(find);
  if (!find || first < 0 || first !== source.lastIndexOf(find) || find === replacement ||
      !find.isWellFormed() || !replacement.isWellFormed())
    throw new Error('Choose one unique original passage and a different valid replacement.');
  const edited = new TextEncoder().encode(source.slice(0, first) + replacement + source.slice(first + find.length));
  if (edited.length > 32768) throw new Error('Edited file exceeds the 32 KiB text limit.');
  return edited;
}

// Match the Web write contract before creating a journal that /resolve cannot parse.
export function invalidExchangeText({kind, message, next_action}) {
  const invalid = (value, required) => typeof value !== 'string' || [...value].length > 500 ||
    /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(value) || (required && !value.trim());
  if (invalid(message, true)) return 'message';
  if (invalid(next_action, kind === 'return')) return 'next action';
}
