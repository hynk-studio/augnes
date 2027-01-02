// Palmer Station LTER and K. Gorman; packaged by Horst, Hill and Gorman (CC0).
// The study page links the original research and the exact palmerpenguins revision.
import {draftClaims,sourceHash,study} from './palmer-review-basis.mjs';
export {compareClaims,draftClaims,localMethodRevision,matchesComparison,nextQuestion,recheckWhen,sourceHash,study} from './palmer-review-basis.mjs';
const speciesNames = {Adelie:'Adélie', Chinstrap:'Chinstrap', Gentoo:'Gentoo'};
// Only a packet produced here can reuse its verified cohort. Copies, including
// files and tool payloads, carry neither the bird records nor this association.
const recordedSexByPacket = new WeakMap();
// Keep the unrounded regression line local to its fit. It is never a tool
// result, an extra packet field, or a claim in the exported file.
const lineByFit = new WeakMap();

export async function sha256(bytes) {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), value => value.toString(16).padStart(2, '0')).join('');
}

// Fit body mass against bill depth with a free intercept. Round only the returned display value.
function fit(id, label, birds, cohort) {
  const n = birds.length;
  const meanX = birds.reduce((sum, bird) => sum + bird.x, 0) / n;
  const meanY = birds.reduce((sum, bird) => sum + bird.y, 0) / n;
  let xx = 0, xy = 0;
  for (const bird of birds) {
    xx += (bird.x - meanX) ** 2;
    xy += (bird.x - meanX) * (bird.y - meanY);
  }
  if (!n || !xx) throw new Error('This comparison has insufficient measurements.');
  const slope = xy / xx;
  const row = {id, label, n, slope:Number(slope.toFixed(2)), unit:'g/mm'};
  if (cohort) lineByFit.set(row,{cohort,birds,slope,intercept:meanY - slope * meanX});
  return row;
}

// Only draw samples from the verified cohort already in this tab. A copied
// or file-supplied packet cannot trigger another fetch or provide a line.
export function samplePlot(packet,row) {
  const cohort = recordedSexByPacket.get(packet);
  const line = lineByFit.get(row);
  if (!cohort || cohort !== line?.cohort || row.n !== line.birds.length) return;
  const points = line.birds.map(({species,x,y}) => ({species:speciesNames[species],x,y}));
  const depths = points.map(point => point.x);
  const ends = [Math.min(...depths),Math.max(...depths)].map(x => ({x,y:line.intercept + x * line.slope}));
  return {points,ends};
}

async function verifiedBirds(bytes) {
  const wrongEdition = () => new Error('The measurement file differs from the published edition.');
  if (!(bytes instanceof ArrayBuffer || ArrayBuffer.isView(bytes)) || bytes.byteLength !== 15241) throw wrongEdition();
  // Hash and parse one snapshot, including when a Node caller reuses its input buffer.
  const snapshot = (ArrayBuffer.isView(bytes)
    ? new Uint8Array(bytes.buffer,bytes.byteOffset,bytes.byteLength) : new Uint8Array(bytes)).slice();
  if (await sha256(snapshot) !== sourceHash) throw wrongEdition();
  // These exact bytes are an unquoted, single-line-per-record CSV with this header.
  const [header, ...lines] = new TextDecoder('utf-8', {fatal:true}).decode(snapshot).trimEnd().split('\n');
  if (header !== 'species,island,bill_length_mm,bill_depth_mm,flipper_length_mm,body_mass_g,sex,year') {
    throw new Error('The measurement columns are unavailable.');
  }
  const birds = [];
  for (const line of lines) {
    const [species, , , x, , y, sex] = line.split(',');
    if (x !== 'NA' && y !== 'NA') birds.push({species, sex, x:Number(x), y:Number(y)});
  }
  return birds;
}

export async function calculateFits(bytes) {
  const birds = await verifiedBirds(bytes);
  const known = birds.filter(bird => bird.sex !== 'NA');
  const rows = [fit('all-birds', 'All measured birds', birds),
    fit('recorded-sex', 'Birds with recorded sex', known, known)];
  for (const [species, label] of Object.entries(speciesNames)) {
    for (const sex of ['female', 'male']) {
      const subset = known.filter(bird => bird.species === species && bird.sex === sex);
      rows.push(fit(species.toLowerCase() + '-' + sex, label + ' · ' + sex, subset));
    }
  }
  const packet = {study, source_sha256:sourceHash, claims:draftClaims.map(claim => ({...claim})), rows};
  recordedSexByPacket.set(packet,known);
  return packet;
}

function speciesPairFits(birds) {
  return Object.entries(speciesNames).map(([omitted, label]) =>
    fit('without-' + omitted.toLowerCase(), 'Without ' + label, birds.filter(bird => bird.species !== omitted), birds));
}

export async function calculateSpeciesPairs(bytes) {
  return speciesPairFits((await verifiedBirds(bytes)).filter(bird => bird.sex !== 'NA'));
}

async function readEdition({signal, readSiteResource} = {}) {
  const path = '/agentic/penguins.csv';
  const response = readSiteResource ? await readSiteResource(path) :
    await fetch(path, {credentials:'omit', referrerPolicy:'no-referrer', redirect:'error', signal});
  if (!response.ok) throw new Error('The published measurements could not be read.');
  return response.arrayBuffer();
}

export async function readPublicFits(_input, context) {
  return calculateFits(await readEdition(context));
}

// A question changes the required evidence, never the first editor's record.
// Callers can reuse this tab's verified packet. No file text is a model input.
export const checkScopeAction = {
  description:'Choose the evidence for a new claim. reuse_pooled compares the two original pooled slopes. ' +
    'compare_pairs refits each pair of species on the same recorded-sex cohort. request_region records a gap outside this survey.',
  parameters:{type:'object',properties:{operation:{type:'string',enum:['reuse_pooled','compare_pairs','request_region']}},
    required:['operation'],additionalProperties:false},
  agents:['successor'],
  async run({operation}, context, packet) {
    let rows;
    if (operation === 'reuse_pooled') rows = (packet ?? await readPublicFits({},context)).rows.slice(0,2);
    else if (operation === 'compare_pairs') {
      const cohort = recordedSexByPacket.get(packet);
      rows = cohort ? speciesPairFits(cohort) : await calculateSpeciesPairs(await readEdition(context));
    } else if (operation === 'request_region') rows = [];
    else throw new Error('Unknown Palmer evidence request.');
    return {study, source_sha256:sourceHash, operation, rows};
  },
};

export const readFitsAction = {
  description:'Recalculate the eight bill depth and body mass slopes from the hash-verified public Palmer measurements. Pass an empty JSON object ({}).',
  parameters:{type:'object',properties:{},additionalProperties:false},
  agents:['evidence_reader'],
  returnDirect:true,
  run:readPublicFits,
};

// File wording and authorship remain recorded assertions. Only compare the cited measurements.
export function sameMeasurements(review, packet) {
  return review.unit === 'g/mm' && review.evidence.every(evidence => {
    const row = packet.rows.find(item => item.id === evidence.id);
    return row && evidence.n === row.n && evidence.slope === row.slope;
  });
}
