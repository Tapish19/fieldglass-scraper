import http from 'node:http';
import { readFile } from 'node:fs/promises';
import handler from './api/summarize.js';

const files = new Map([['/', ['index.html', 'text/html']], ['/styles.css', ['styles.css', 'text/css']], ['/app.js', ['app.js', 'text/javascript']]]);
const port = Number(process.env.PORT || 3000);
http.createServer(async (req, res) => {
  const path = req.url.split('?')[0];
  if (path === '/api/summarize') return handler(req, res);
  const file = files.get(path);
  if (req.method !== 'GET' || !file) { res.writeHead(404).end(); return; }
  try {
    const data = await readFile(new URL('./public/' + file[0], import.meta.url));
    res.writeHead(200, { 'Content-Type': file[1] + '; charset=utf-8' }).end(data);
  } catch { res.writeHead(500).end(); }
}).listen(port, '127.0.0.1', () => console.log('Fieldglass is running at http://127.0.0.1:' + port));
