import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname } from 'node:path';

const files = new Map([
  ['/', 'index.html'],
  ['/phaser.js', 'node_modules/phaser/dist/phaser.min.js'],
  ['/jersey.woff2', 'node_modules/@fontsource/jersey-10/files/jersey-10-latin-400-normal.woff2'],
]);
for (const file of ['style.css', 'main.js', 'town.js', 'panels.js', 'round.js', 'avatar.js', 'creator.js', 'neighbourhood.png', 'neighbours.png']) {
  files.set('/' + file, file);
}
const types = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2' };

createServer(async (req, res) => {
  const file = files.get(req.url.split('?')[0]);
  if (!file) return res.writeHead(404).end();
  try {
    const body = await readFile(new URL(file, import.meta.url));
    res.writeHead(200, { 'Content-Type': types[extname(file)] }).end(body);
  } catch (error) {
    console.error(error.message);
    res.writeHead(500).end('Game file missing. Run npm install in game/.');
  }
}).listen(5173, '127.0.0.1', () => console.log('Living Singapore on http://127.0.0.1:5173'));
