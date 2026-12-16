import { createHash } from 'node:crypto';
import { appearanceScript } from '../../../design/appearance';
import { workspaceAssetRoot } from './workspace-brand';

export { appearanceButton } from '../../../design/appearance';

export const appearance = appearanceScript('web');
const digest = createHash('sha256').update(appearance);
export const appearanceFile = 'appearance-' + digest.copy().digest('hex').slice(0, 16) + '.js';

// Interactive pages retain their original script-src 'self'. A static reader
// allows only the exact preference initializer, never general inline or origin
// scripts. Nothing in the initializer depends on document or account data.
export const appearanceHead = `<script src="${workspaceAssetRoot}${appearanceFile}"></script>`;
export const readerHead = `<script data-appearance>${appearance}</script>`;
export const readerPolicy = `; script-src 'sha256-${digest.digest('base64')}'`;
