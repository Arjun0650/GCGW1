/* GCGW local preview server.
   Serves the static site and runs the real Netlify function files from
   netlify/functions, so the chat proxy works in local preview exactly as it
   does on Netlify. It uses the same event object that Netlify passes to a
   function. Run with: npm run dev

   The Render backend URL comes from RAG_URL. For local preview only, it falls
   back to the public Render URL when RAG_URL is not set. */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT) || 8799;
const HOST = '127.0.0.1';

if (!process.env.RAG_URL) {
  process.env.RAG_URL = 'https://gcgw-rag-agent.onrender.com';
}

const functions = {
  '/.netlify/functions/chat': (await import(pathToFileURL(path.join(ROOT, 'netlify/functions/chat.mjs')).href)).handler,
  '/.netlify/functions/chat-health': (await import(pathToFileURL(path.join(ROOT, 'netlify/functions/chat-health.mjs')).href)).handler
};

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp'
};

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${HOST}:${PORT}`);
  const fn = functions[url.pathname];

  if (fn) {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const event = {
      httpMethod: req.method,
      headers: req.headers,
      body: Buffer.concat(chunks).toString('utf8'),
      isBase64Encoded: false
    };
    try {
      const out = await fn(event);
      res.writeHead(out.statusCode, out.headers);
      res.end(req.method === 'HEAD' ? undefined : out.body);
    } catch (error) {
      console.error('Function error:', error);
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'Function failed.' }));
    }
    return;
  }

  // Missing functions get the same plain 404 that Netlify returns.
  if (url.pathname.startsWith('/.netlify/functions/')) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Function not found');
    return;
  }

  let rel = url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname);
  if (rel.endsWith('/')) rel += 'index.html';
  const file = path.normalize(path.join(ROOT, rel));
  if (!file.startsWith(ROOT)) {
    res.writeHead(403, { 'Content-Type': 'text/plain' });
    res.end('Forbidden');
    return;
  }

  fs.readFile(file, (error, data) => {
    if (error) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-store'
    });
    res.end(data);
  });
});

server.listen(PORT, HOST, () => {
  console.log(`GCGW local preview: http://${HOST}:${PORT}`);
  console.log(`Chat proxy: http://${HOST}:${PORT}/.netlify/functions/chat -> ${process.env.RAG_URL}`);
});
