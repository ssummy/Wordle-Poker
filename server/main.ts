import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { WebSocketServer } from 'ws';
import { parseDictionary } from '../shared/dictionary';
import { ANSWERS_PATH, GUESSES_PATH, readAnswersText, readGuessesText } from './dictionary';
import { Gateway, MAX_MESSAGE_BYTES } from './gateway';
import { RoomManager } from './rooms';
import { startTimer } from './timer';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CLIENT_DIR = path.join(root, 'client', 'dist');

// Req 1.1, 1.4. Refuse to start when the dictionary cannot be loaded.
let words: string[];
let allowed: Set<string>;
try {
  const parsed = parseDictionary(readAnswersText());
  parsed.warnings.forEach((w) => console.warn(w));
  words = parsed.words;
  if (words.length === 0) throw new Error('answers.txt contains no valid words');
  const extra = parseDictionary(readGuessesText());
  extra.warnings.forEach((w) => console.warn(w));
  allowed = new Set([...words, ...extra.words]);
} catch (e) {
  console.error('Failed to load answers.txt or guesses.txt', e);
  process.exit(1);
}

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.png': 'image/png',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json',
};

const server = createServer((req, res) => {
  try {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const pathname = decodeURIComponent(url.pathname);
    if (pathname === '/answers.txt') {
      res.writeHead(200, { 'Content-Type': MIME['.txt'] });
      res.end(readFileSync(ANSWERS_PATH));
      return;
    }
    if (pathname === '/guesses.txt') {
      res.writeHead(200, { 'Content-Type': MIME['.txt'] });
      res.end(readFileSync(GUESSES_PATH));
      return;
    }
    let file = path.join(CLIENT_DIR, pathname);
    // Block path traversal outside the client build directory.
    if (file !== CLIENT_DIR && !file.startsWith(CLIENT_DIR + path.sep)) {
      res.writeHead(403).end('Forbidden');
      return;
    }
    if (!existsSync(file) || !statSync(file).isFile()) file = path.join(CLIENT_DIR, 'index.html'); // SPA fallback
    if (!existsSync(file)) {
      res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Client not built. Run: npm run build');
      return;
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] ?? 'application/octet-stream' });
    res.end(readFileSync(file));
  } catch {
    res.writeHead(400).end('Bad request');
  }
});

const manager = new RoomManager();
const ctx = { dictionary: words, allowed };
const gateway = new Gateway(manager, ctx);
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: MAX_MESSAGE_BYTES });
gateway.attach(wss);
startTimer({
  manager,
  ctx,
  onTick: (room, changed, now) => gateway.onTick(room, changed, now),
  onCycleEnd: (now) => gateway.onCycleEnd(now),
});

const port = Number(process.env.PORT ?? 3000);
server.listen(port, () => console.log(`Loaded ${words.length} answers and ${allowed.size} allowed guesses. Listening on http://localhost:${port} (WebSocket at /ws)`));
