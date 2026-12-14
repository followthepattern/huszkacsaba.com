import { build } from 'esbuild';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';

const bundle = await build({
  entryPoints: ['src/main.js'],
  bundle: true,
  minify: true,
  loader: { '.webp': 'dataurl', '.woff2': 'dataurl' },
  write: false,
  outdir: 'dist',
  target: 'es2020',
  legalComments: 'inline',
});
const part = (ext) => bundle.outputFiles.find((f) => f.path.endsWith(ext)).text;
const credits = await Promise.all(
  ['three', '@fontsource/chakra-petch'].map((pkg) => readFile('node_modules/' + pkg + '/LICENSE', 'utf8'))
);
const html = (await readFile('src/page.html', 'utf8'))
  .replace('/* STYLE */', () => part('.css'))
  .replace('/* GAME */', () => part('.js').replaceAll('</script', '<\\/script'));
await writeFile('index.html', html + '\n<!--\n' + credits.join('\n') + '\n-->\n');
// Publish only the standalone game, leaving source, tests and local previews outside the web root.
await mkdir('dist', { recursive: true });
await copyFile('index.html', 'dist/index.html');
console.log('Built standalone index.html and dist/index.html');
if (process.argv.includes('--serve')) {
  const port = Number(process.env.PORT || 4173);
  createServer(async (req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(await readFile('index.html'));
  }).listen(port, '127.0.0.1', () => console.log('Playing at http://127.0.0.1:' + port));
}
