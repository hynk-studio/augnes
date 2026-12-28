// Render the checked-out public surfaces into a private test fixture.
// No Worker, application bindings, production requests or server.
const fs = require('node:fs');
const path = require('node:path');

const repo = fs.realpathSync(path.resolve(__dirname, '../..'));
const src = path.join(repo, 'apps/web_planning/src');
const entry = `
  import { publicExplore, publicExplorePage } from './public-explore';
  import { publicHeader, publicFooter, publicEntryPath } from './public-shell';
  import { publicStyle } from './public-style';
  import models from './model-connection-style.css.txt?raw';
  import { aiHistory, historyResponse } from './public-news-watch-history';

  export default async function render() {
    const env = { APP_ORIGIN: 'https://preview.invalid' };
    const params = new URLSearchParams();
    const data = await publicExplore(env, params, true, true);
    const history = {};
    for (const suffix of ['', '.json', '.js', '.css']) {
      const route = aiHistory.html + suffix;
      const response = historyResponse(new Request(env.APP_ORIGIN + route), route, {});
      if (!response?.ok) throw Error('Missing history resource ' + route);
      history[route] = await response.text();
    }
    return {
      header: publicHeader({ active: 'explore-section', recipient: true }),
      footer: publicFooter(),
      style: publicStyle + models,
      explore: publicExplorePage(data, env, params, publicEntryPath),
      history,
    };
  }
`;

async function main() {
  if (process.argv.length !== 3) throw Error('Expected a new destination outside the checkout');
  const file = path.resolve(process.argv[2]);
  const dest = path.join(fs.realpathSync(path.dirname(file)), path.basename(file));
  const relative = path.relative(repo, dest);
  if (!relative.startsWith('..' + path.sep) && !path.isAbsolute(relative))
    throw Error('Choose a destination outside the checkout');

  const esbuild = require(require.resolve('esbuild', { paths: [src] }));
  const { outputFiles } = await esbuild.build({
    stdin: { contents: entry, loader: 'ts', resolveDir: src },
    write: false, bundle: true, platform: 'node', format: 'esm', logLevel: 'silent',
    loader: { '.txt': 'text', '.css': 'text', '.html': 'text', '.svg': 'text' },
    plugins: [{
      name: 'local-raw-imports',
      setup(build) {
        build.onLoad({ filter: /./ }, args => {
          if (args.suffix === '?raw') return { contents: fs.readFileSync(args.path), loader: 'text' };
        });
      },
    }],
  });
  globalThis.fetch = () => { throw Error('Preview must stay offline'); };
  const bundle = Buffer.from(outputFiles[0].contents).toString('base64');
  const { default: render } = await import('data:text/javascript;base64,' + bundle);
  const result = await render();
  fs.writeFileSync(dest, JSON.stringify(result), { flag: 'wx', mode: 0o600 });
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
