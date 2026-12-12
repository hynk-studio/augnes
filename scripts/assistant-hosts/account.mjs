import assert from 'node:assert/strict';
import { withFixture } from './fixture.mjs';
import { host, pages } from './peers.mjs';

const [mode, ...peers] = process.argv.slice(2);
const hermes = mode === 'hermes';
assert((hermes && peers.length === 2) || (mode === 'openclaw' && peers.length === 1));
await withFixture(async fixture => {
  await pages(fixture, host(fixture, mode, ...peers), hermes);
}, {firstLifetime: hermes ? 8 : 300});
console.log('PASS', mode, 'account tool and 20 + 1 pagination', hermes ? 'with PKCE, refresh and local logout' : 'with supplied bearer');
