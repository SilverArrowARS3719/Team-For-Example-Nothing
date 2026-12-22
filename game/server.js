import { copyFile, mkdir, readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join } from 'node:path';

const files = new Map([
  ['/', 'index.html'],
  ['/connection.js', 'connection.js'],
  ['/phaser.js', 'node_modules/phaser/dist/phaser.min.js'],
  ['/jersey.woff2', 'node_modules/@fontsource/jersey-10/files/jersey-10-latin-400-normal.woff2'],
]);
for (const file of ['style.css', 'main.js', 'town.js', 'panels.js', 'round.js', 'avatar.js', 'creator.js', 'effects.js', 'neighbourhood.png', 'neighbours.png']) {
  files.set('/' + file, file);
}
const types = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2' };
for (const name of ['brain.js', 'characters.js', 'fake.js']) files.set('/' + name, '../brain/' + name);
if (process.argv[2] !== '--build') files.set('/demo.js', '../brain/demo.js');

// Publish only the files needed by the browser, including the two dependency licences.
if (process.argv[2] === '--build') {
  const target = process.argv[3] ?? 'dist';
  await mkdir(target, { recursive: true });
  files.set('/connection.js', '../brain/demo.js');
  files.set('/phaser-license.txt', 'node_modules/phaser/LICENSE.md');
  files.set('/jersey-license.txt', 'node_modules/@fontsource/jersey-10/LICENSE');
  for (const [url, file] of files) {
    await copyFile(new URL(file, import.meta.url), join(target, url === '/' ? file : url.slice(1)));
  }
} else createServer(async (req, res) => {
  const file = files.get(req.url.split('?')[0]);
  if (!file) return res.writeHead(404).end();
  try {
    const body = await readFile(new URL(file, import.meta.url));
    res.writeHead(200, { 'Content-Type': types[extname(file)] }).end(body);
  } catch (error) {
    console.error(error.message);
    res.writeHead(500).end('Game file missing. Run npm install in game/.');
  }
}).listen(5173, '127.0.0.1', () => console.log('Kaypoh Town on http://127.0.0.1:5173'));
