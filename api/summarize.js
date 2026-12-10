import { RequestError, scrape } from '../lib/scrape.js';
import { summarize } from '../lib/summarize.js';

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      throw new RequestError(405, 'Send a POST request with a webpage URL.');
    }
    if (req.headers['content-type']?.split(';')[0] !== 'application/json') throw new RequestError(415, 'Send the URL as JSON.');
    let body = req.body;
    if (body === undefined) {
      const chunks = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 8192) throw new RequestError(413, 'The request is too large.');
        chunks.push(chunk);
      }
      body = Buffer.concat(chunks).toString('utf8');
    }
    if (typeof body === 'string') {
      try { body = JSON.parse(body); } catch { throw new RequestError(400, 'The request contains invalid JSON.'); }
    }
    const page = await scrape(body?.url);
    const runtimeToken = process.env.VERCEL === '1' ? req.headers['x-vercel-oidc-token'] : undefined;
    const result = await summarize(page, runtimeToken);
    res.end(JSON.stringify({ url: page.url, title: page.title, words: page.words, ...result }));
  } catch (error) {
    res.statusCode = error instanceof RequestError ? error.status : 500;
    res.end(JSON.stringify({ error: error instanceof RequestError ? error.message : 'Unable to summarize this page.' }));
  }
}
