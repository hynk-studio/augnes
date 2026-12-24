// Preserve the original UTF-8 bytes. A page may break a long record but
// never splits a code point. Its offset comes from a local continuation.
export function evidencePage(content, offset, limit = 4096) {
  const data = Buffer.from(content);
  let end = Math.min(offset + limit, data.length);
  if (end < data.length) {
    const afterLine = data.lastIndexOf(10, end - 1) + 1;
    if (afterLine >= offset + limit / 2) end = afterLine;
    else {
      while ((data[end] & 0xc0) === 0x80) end--;
      if (data[end - 1] === 13 && data[end] === 10) end--;
    }
  }
  return { text: data.toString('utf8', offset, end), end };
}

// An optional reading aid for small, unquoted tables. Keep each heading
// beside its literal cell. Do not infer units, types, missingness or totals.
export function labeledTable(content) {
  if (Buffer.byteLength(content) > 2048 || /["\u0085\u2028\u2029]|\r(?!\n)/u.test(content)) return;
  const [header, ...rows] = content.replace(/\r?\n$/, '').split(/\r?\n/);
  const separator = header.includes('\t') ? '\t' : ',';
  if (!rows.length || rows.length > 8 || (separator === ',' && content.includes('\t'))) return;
  const columns = header.split(separator);
  if (columns.length < 2 || columns.length > 24 || columns.length * rows.length > 64 ||
      new Set(columns).size !== columns.length || columns.some(name => !name || name.trim() !== name ||
        name.length > 64 || !/^[\p{L}\p{N}_. %()/-]+$/u.test(name))) return;
  const records = [];
  for (const row of rows) {
    const cells = row.split(separator);
    if (cells.length !== columns.length) return;
    records.push(columns.map((column, i) => ({ column, value: cells[i] })));
  }
  const table = { format: separator === ',' ? 'simple-csv' : 'simple-tsv', records };
  if (Buffer.byteLength(JSON.stringify(table)) <= 4096) return table;
}
