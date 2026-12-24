import { createHash } from 'node:crypto';
import listingEditorScript from './project-listing-client.js.txt?raw';

export { listingEditorScript };
export const listingEditorFile = 'project-listing-' + createHash('sha256').update(listingEditorScript).digest('hex').slice(0,16) + '.js';
