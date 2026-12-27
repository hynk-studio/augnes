import { dictionaries } from './web-language-packs';
import { language } from './web-language-client';
import { createHash } from 'node:crypto';
import { appearanceScript } from '../../../design/appearance';
import { workspaceAssetRoot } from './workspace-brand';

export { appearanceButton } from '../../../design/appearance';

export const appearance = appearanceScript('web') + '\n' + language;
const digest = createHash('sha256').update(appearance);
export const appearanceFile = 'appearance-' + digest.copy().digest('hex').slice(0, 16) + '.js';

// Interactive pages retain script-src 'self'. Static readers allow exact
// hashes for this initializer and, on Explore and studies, reading navigation.
const favicon = '<link rel="icon" href="/favicon.ico" sizes="16x16 32x32 64x64">';
export const appearanceHead = `${favicon}<script src="${workspaceAssetRoot}${appearanceFile}"></script>`;
export const readerHead = `${favicon}<script data-appearance>${appearance}</script>`;
const initializer = `; script-src 'sha256-${digest.digest('base64')}'`;
export const readerPolicy = initializer + dictionaries.nav.policy;
export const participatePolicy = initializer + dictionaries.participate.policy;
export const homePolicy = initializer + dictionaries.home.policy;
export const explorePolicy = initializer + dictionaries.explore.policy;
export const accountPolicy = initializer + dictionaries.account.policy;
export const connectPolicy = initializer + dictionaries.connect.policy;
