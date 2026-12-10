import test from 'node:test';
import assert from 'node:assert/strict';
import { extract, validateUrl, isPublic } from '../lib/scrape.js';
import { freeModels, excerpt } from '../lib/summarize.js';

test('extracts article text, decodes entities, and omits navigation', () => {
  const html = '<title>A &amp; B</title><nav>Menu</nav><main><article><p>A short article about why water freezes when temperatures fall.</p><p>Ice expands.</p><script>hidden</script></article></main>';
  const result = extract(Buffer.from(html), new URL('https://example.org'));
  assert.equal(result.title, 'A & B');
  assert.equal(result.text, 'A short article about why water freezes when temperatures fall. Ice expands.');
});

test('rejects empty pages and local or unsupported destinations', () => {
  assert.throws(() => extract(Buffer.from('<main></main>'), new URL('https://example.org')));
  for (const url of ['file:///etc', 'http://localhost', 'http://127.0.0.1', 'http://[::1]', 'https://example.org:1234', 'https://user@example.org']) {
    assert.throws(() => validateUrl(url));
  }
  assert.equal(isPublic('10.2.3.4'), false);
  assert.equal(isPublic('169.254.169.254'), false);
  assert.equal(isPublic('::ffff:127.0.0.1'), false);
  assert.equal(isPublic('1.1.1.1'), true);
});

test('model selection requires explicit zero pricing', () => {
  const model = (id, pricing, type='language') => ({ id, type, pricing });
  assert.deepEqual(freeModels([
    model('paid',{ input:'0', output:'0.04' }), model('free',{ input:'0.0', output:'0' }),
    model('unknown',{}), model('fee',{ input:'0', output:'0', request:'0.1' }),
    model('audio',{ input:'0', output:'0' },'speech')
  ]), ['free']);
});

test('long page sampling retains content from the end', () => {
  const sample = excerpt('start' + 'x'.repeat(24000) + 'last');
  assert.ok(sample.startsWith('start') && sample.endsWith('last') && sample.length < 16100);
});
