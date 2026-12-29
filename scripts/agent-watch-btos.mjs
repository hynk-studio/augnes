// Manual, offline projection of the exact 39-B10 --census-q7 handoff.
// No I/O, publication decision, host binding or review credential is produced.
import { createHash } from 'node:crypto';

export function projectNationalQ7(bytes) {
  const input = 'c5541a88e0003be65bdff371f4bf64e92bf7cb18b5b7e1d48380e4e46363fe0a';
  if (createHash('sha256').update(bytes).digest('hex') !== input)
    throw Error('Expected the reviewed National Q7 handoff, through 202625');
  const {source,points} = JSON.parse(bytes);
  // Fixed precision in this handoff: tenths of a percent, hundredths of a percentage point.
  const periods = points.map(({start,end,published,location,method,value,se}) => [
    start,end,published,location,method,Number(value.replace('.','')),Number(se.replace('.','')),
  ]);
  return JSON.stringify({workbook:source.sha256,periods,supersedes:[]});
}
