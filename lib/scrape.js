import http from 'node:http';
import https from 'node:https';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import ipaddr from 'ipaddr.js';
import { Parser } from 'htmlparser2';

export class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function isPublic(address) {
  const ip = ipaddr.process(address);
  return ip.range() === 'unicast' && ip.toString() !== '168.63.129.16' &&
    (ip.kind() !== 'ipv6' || ip.match(ipaddr.parse('2000::'), 3));
}

export function validateUrl(value) {
  if (typeof value !== 'string' || value.length > 4096 || !URL.canParse(value)) {
    throw new RequestError(400, 'Enter a complete URL, starting with https:// or http://.');
  }
  const url = new URL(value);
  if (!['http:', 'https:'].includes(url.protocol) || url.port || url.username || url.password) {
    throw new RequestError(400, 'Use a public HTTP or HTTPS URL on its standard port.');
  }
  const host = url.hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (isIP(host) ? !isPublic(host) : !host.includes('.') || /\.(localhost|local|internal)$/i.test(host)) {
    throw new RequestError(400, 'Only publicly accessible webpages are supported.');
  }
  url.hash = '';
  return url;
}

async function download(url, signal) {
  const host = url.hostname.replace(/^\[|\]$/g, '');
  const addresses = await lookup(host, { all: true });
  if (!addresses.length || addresses.some(item => !isPublic(item.address))) {
    throw new RequestError(400, 'Only publicly accessible webpages are supported.');
  }
  const selected = addresses.find(item => item.family === 4) || addresses[0];
  const client = url.protocol === 'https:' ? https : http;
  // Pin the checked address while preserving the hostname for TLS and Host.
  const response = await new Promise((resolve, reject) => {
    client.get(url, {
      signal, agent: false, autoSelectFamily: false, family: selected.family,
      lookup: (_host, _options, callback) => callback(null, selected.address, selected.family),
      headers: { 'User-Agent': 'Fieldglass/1.0 (+https://github.com/Tapish19/fieldglass-scraper)', Accept: 'text/html,application/xhtml+xml' }
    }, resolve).once('error', reject);
  });
  try {
    if ([301,302,303,307,308].includes(response.statusCode) && response.headers.location) {
      if (!URL.canParse(response.headers.location, url)) throw new RequestError(422, 'This page returned an invalid redirect.');
      return { next: validateUrl(new URL(response.headers.location, url).href) };
    }
    if (response.statusCode !== 200) throw new RequestError(422, 'The website declined the request or the page is unavailable.');
    if (!/^(text\/html|application\/xhtml\+xml)(;|$)/i.test(response.headers['content-type'] || '')) {
      throw new RequestError(415, 'This link does not return an HTML webpage.');
    }
    const chunks = [];
    let size = 0;
    for await (const chunk of response) {
      size += chunk.length;
      if (size > 2 * 1024 * 1024) throw new RequestError(413, 'This page is too large. Try a shorter article.');
      chunks.push(chunk);
    }
    return { html: Buffer.concat(chunks) };
  } finally { response.destroy(); }
}

export function extract(html, url) {
  const parts = [];
  const stack = [];
  const candidates = [];
  let title = '', metaTitle = '', hidden = 0;
  const skip = new Set(['script','style','noscript','template','svg','nav','aside','footer','form','iframe','head','header']);
  const blocks = new Set(['p','div','section','article','main','h1','h2','h3','h4','li','tr','br','blockquote']);
  const parser = new Parser({
    onopentag(name, attrs) {
      const excluded = skip.has(name) || 'hidden' in attrs || attrs['aria-hidden'] === 'true' || attrs.role === 'navigation';
      if (excluded) hidden++;
      if (name === 'meta' && attrs.property === 'og:title') metaTitle = attrs.content || '';
      const priority = name === 'article' ? 2 : name === 'main' || attrs.role === 'main' ? 1 : 0;
      stack.push({ name, excluded, priority, start: parts.length });
      if (!hidden && blocks.has(name)) parts.push(' ');
    },
    ontext(data) {
      if (stack.at(-1)?.name === 'title') title += data;
      if (!hidden) parts.push(data);
    },
    onclosetag() {
      const el = stack.pop();
      if (!el) return;
      if (!hidden && el.priority) candidates.push({ ...el, end: parts.length });
      if (!hidden && blocks.has(el.name)) parts.push(' ');
      if (el.excluded) hidden--;
    }
  });
  parser.end(html.toString('utf8'));
  candidates.sort((a,b) => b.priority - a.priority || (b.end-b.start) - (a.end-a.start));
  candidates.push({ start: 0, end: parts.length });
  let text = '';
  for (const el of candidates) {
    text = parts.slice(el.start, el.end).join('').replace(/\s+/g, ' ').trim();
    if (text.length >= 60) break;
  }
  title = (metaTitle || title || url.hostname).trim();
  if (text.length < 60) throw new RequestError(422, 'There is too little readable text. Try a public article that loads without JavaScript.');
  return { url: url.href, title: title.slice(0, 240), text, words: text.split(/\s+/).length };
}

export async function scrape(value) {
  let url = validateUrl(value);
  const signal = AbortSignal.timeout(12000);
  try {
    for (let redirects = 0; redirects <= 4; redirects++) {
      const result = await download(url, signal);
      if (result.html) return extract(result.html, url);
      url = result.next;
    }
    throw new RequestError(422, 'The website redirected too many times.');
  } catch (error) {
    if (error instanceof RequestError) throw error;
    throw new RequestError(signal.aborted ? 504 : 422, signal.aborted ? 'The website took too long to respond.' : 'Could not reach this webpage. Check the link and try again.');
  }
}
