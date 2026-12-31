// Shared by the private editor and the offline project study. Suggest only
// names for new bodies. The saved manifest remains the authority on Save.
function proposedFileNames(existing, incoming) {
  const taken = new Set(existing);
  if (existing.length + incoming.length > 8) throw Error('file_count_exceeded');
  if (taken.size !== existing.length) throw Error('duplicate_file_name');
  const encoder = new TextEncoder();
  const size = text => encoder.encode(text).length;
  const counts = new Map();
  for (const name of incoming) {
    if (typeof name !== 'string' || !name.trim() || name === '.' || name === '..' ||
        !name.isWellFormed() || size(name) > 160 || /[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069/\\]/u.test(name))
      throw Error('invalid_file_name_or_role');
    counts.set(name, (counts.get(name) || 0) + 1);
    taken.add(name);
  }
  return incoming.map(name => {
    if (!existing.includes(name) && counts.get(name) === 1) return name;
    const dot = name.lastIndexOf('.');
    const extension = dot > 0 && size(name.slice(dot)) <= 32 ? name.slice(dot) : '';
    const stem = Array.from(name.slice(0, name.length - extension.length));
    for (let i = 1; ; i++) {
      const prefix = i + '-';
      while (size(prefix + stem.join('') + extension) > 160) stem.pop();
      const candidate = prefix + stem.join('') + extension;
      if (!taken.has(candidate)) {
        taken.add(candidate);
        return candidate;
      }
    }
  });
}
if (typeof module !== 'undefined') module.exports = { proposedFileNames };
