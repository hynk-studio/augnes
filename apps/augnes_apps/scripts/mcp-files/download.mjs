import { createHash } from 'node:crypto';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';

const extension = 'io.modelcontextprotocol/files';
const version = '2026-07-28';
const maxBytes = 6 * 1024 * 1024; // The Web exchange limit for one file.
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);

function hasFileInput(schema) {
  if (schema === null || typeof schema !== 'object') return false;
  return Object.hasOwn(schema, 'x-mcp-file') || Object.values(schema).some(hasFileInput);
}

function selectedEndpoint(value) {
  let endpoint;
  try { endpoint = new URL(value); } catch {}
  if (endpoint?.protocol !== 'http:' || !['127.0.0.1', '[::1]'].includes(endpoint.hostname) ||
      endpoint.username || endpoint.password || endpoint.search || endpoint.hash) {
    throw new Error('Choose the HTTP endpoint of a local MCP exporter on a literal loopback address.');
  }
  return endpoint;
}

async function exportTarget(endpoint, selection, signal) {
  const client = new Client({ name: 'augnes-participant-file-return', version: '0.1.0' }, {
    versionNegotiation: { mode: { pin: version } },
    capabilities: { extensions: { [extension]: { download: {} } } },
    inputRequired: { autoFulfill: false },
  });
  const transport = new StreamableHTTPClientTransport(endpoint, {
    requestInit: { redirect: 'error', credentials: 'omit' },
    fetch: (url, init) => {
      if (new URL(url).href !== endpoint.href) throw new Error('Unexpected MCP destination.');
      return fetch(url, { ...init, redirect: 'error', credentials: 'omit', signal });
    },
  });
  try {
    await client.connect(transport, { signal }).catch(() => {
      throw new Error('Could not discover the selected MCP peer on protocol 2026-07-28.');
    });
    const capabilities = client.getServerCapabilities();
    const settings = capabilities?.extensions?.[extension];
    if (!capabilities?.tools || !object(settings) || settings.revision !== undefined)
      throw new Error('The peer does not advertise the supported Files draft.');

    const catalog = await client.listTools(undefined, { signal }).catch(() => {
      throw new Error('Could not read the selected peer tool catalog.');
    });
    const matches = catalog.tools.filter(tool => tool.name === selection.tool);
    if (matches.length !== 1) throw new Error('Choose one listed export tool.');
    if (hasFileInput(matches[0].inputSchema)) throw new Error('Choose an export tool without file inputs.');
    // Supplying the observed definition also disables the SDK's header-mismatch redispatch.
    const result = await client.callTool({ name: selection.tool, arguments: selection.arguments },
      { toolDefinition: matches[0], signal }).catch(() => {
      throw new Error('Export outcome unconfirmed. Check the peer before another invocation.');
    });
    const downloads = result._meta?.[extension]?.downloads;
    // The pinned SDK validates the complete wire result and removes its discriminator.
    if (result.isError || !Array.isArray(downloads) || downloads.length !== 1)
      throw new Error('The export did not complete with one file download.');
    return downloads[0];
  } finally {
    await client.close();
  }
}

function supportedDigest(digest) {
  return object(digest) && digest.algorithm === 'sha-256' && typeof digest.value === 'string' &&
    /^[A-Za-z0-9_-]{43}$/.test(digest.value) &&
    Buffer.from(digest.value, 'base64url').toString('base64url') === digest.value &&
    Object.entries(digest).every(([key, value]) => value === null || ['algorithm', 'value'].includes(key));
}

function unexpired(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/i.test(value))
    return false;
  const day = value.slice(0, 10);
  const midnight = Date.parse(day + 'T00:00:00Z');
  return Number.isFinite(midnight) && new Date(midnight).toISOString().startsWith(day + 'T') && Date.parse(value) > Date.now();
}

function downloadLocation(endpoint, target, original) {
  const fields = ['name', 'mimeType', 'size', 'digest', 'path', 'credentials', 'expiresAt', 'headers', '_meta'];
  if (!object(target) || Object.entries(target).some(([key, value]) => value !== null && !fields.includes(key)) ||
      target.credentials !== 'omit' || (target.headers != null && (!object(target.headers) || Object.keys(target.headers).length)) ||
      typeof target.path !== 'string' || !/^(?:\/[A-Za-z0-9._~-]+)+$/.test(target.path) ||
      target.path.split('/').some(segment => segment === '.' || segment === '..')) {
    throw new Error('The selected profile requires a relative download path with omitted credentials and no transfer headers.');
  }
  if (target.name !== original.name || typeof target.mimeType !== 'string' || target.mimeType.length > 127 ||
      !/^[a-z0-9!#$&^_.+-]+\/[a-z0-9!#$&^_.+-]+$/i.test(target.mimeType) ||
      (original.media_type && target.mimeType.toLowerCase() !== original.media_type.toLowerCase()) ||
      !Number.isSafeInteger(target.size) || target.size < 0 || target.size > maxBytes || !supportedDigest(target.digest)) {
    throw new Error('The download must identify the selected file, its size and its SHA-256.');
  }
  if (target.expiresAt != null && !unexpired(target.expiresAt)) throw new Error('The download target has an invalid or expired lifetime.');
  const location = new URL(endpoint);
  location.pathname = location.pathname.replace(/\/$/, '') + target.path;
  return location;
}

async function downloadBytes(location, target, signal) {
  const response = await fetch(location, { redirect: 'error', credentials: 'omit', signal }).catch(() => {
    throw new Error('The selected file transfer failed.');
  });
  if (response.status !== 200) {
    await response.body?.cancel();
    throw new Error('The selected file transfer was refused or unavailable.');
  }
  const bytes = Buffer.alloc(target.size);
  let offset = 0;
  if (response.body) {
    for await (const chunk of response.body) {
      if (chunk.length > bytes.length - offset) throw new Error('The transfer exceeds the declared size.');
      bytes.set(chunk, offset);
      offset += chunk.length;
    }
  }
  const hash = createHash('sha256').update(bytes).digest();
  if (offset !== target.size || hash.toString('base64url') !== target.digest.value)
    throw new Error('Downloaded bytes failed size or SHA-256 verification.');
  return { name: target.name, media_type: target.mimeType, bytes: offset, digest: 'sha256:' + hash.toString('hex'),
    data: bytes.toString('base64') };
}

export async function downloadReturnFile(selection, permittedFiles) {
  if (!object(selection) || Object.keys(selection).sort().join(',') !== 'arguments,endpoint,filename,tool' ||
      typeof selection.tool !== 'string' || !/^[\w.-]{1,128}$/.test(selection.tool) || !object(selection.arguments))
    throw new Error('Select an MCP endpoint, export tool, arguments and permitted filename.');
  const original = permittedFiles.find(file => file.name === selection.filename);
  if (!original) throw new Error('Choose a file disclosed in the selected request.');
  const endpoint = selectedEndpoint(selection.endpoint);
  const signal = AbortSignal.timeout(30_000);
  const target = await exportTarget(endpoint, selection, signal);
  return downloadBytes(downloadLocation(endpoint, target, original), target, signal);
}
