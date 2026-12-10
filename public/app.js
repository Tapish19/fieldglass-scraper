const byId = id => document.getElementById(id);
const form = byId('form');
const url = byId('url');
const status = byId('status');
const sheet = document.querySelector('.sheet');
const submit = byId('submit');
const examples = document.querySelectorAll('[data-url]');

for (const example of examples) {
  example.addEventListener('click', () => {
    url.value = example.dataset.url;
    form.requestSubmit();
  });
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (submit.disabled) return;
  submit.disabled = true;
  url.readOnly = true;
  for (const example of examples) example.disabled = true;
  submit.textContent = 'Loading…';
  byId('result').hidden = byId('message').hidden = true;
  byId('empty').hidden = true;
  sheet.setAttribute('aria-busy', 'true');
  status.className = 'loading';
  status.textContent = 'Summarizing…';
  try {
    const response = await fetch('/api/summarize', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: url.value.trim() }), signal: AbortSignal.timeout(65000)
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Could not summarize this webpage.');
    byId('source').href = data.url;
    byId('source').textContent = data.title;
    byId('summary').textContent = data.summary;
    byId('meta').textContent = new URL(data.url).hostname + ' · ' + data.words.toLocaleString() + ' source words';
    byId('result').hidden = false;
    status.textContent = 'Complete';
  } catch (error) {
    byId('message').textContent = error.name === 'TimeoutError' ? 'The request timed out. Please try again.' :
      error instanceof TypeError || error instanceof SyntaxError ? 'Could not reach the summarizer. Please try again.' : error.message;
    byId('message').hidden = false;
    status.textContent = 'Unable to summarize';
  } finally {
    status.className = '';
    submit.textContent = 'Summarize';
    submit.disabled = url.readOnly = false;
    for (const example of examples) example.disabled = false;
    sheet.setAttribute('aria-busy', 'false');
  }
});
