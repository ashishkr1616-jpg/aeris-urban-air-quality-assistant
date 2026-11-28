import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { access } from 'node:fs/promises';
import vm from 'node:vm';

const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const manifestText = await readFile(new URL('../manifest.webmanifest', import.meta.url), 'utf8');
const serviceWorker = await readFile(new URL('../sw.js', import.meta.url), 'utf8');
const inlineScripts = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)]
  .map((match) => match[1])
  .filter((script) => script.trim());

test('document declares a language and mobile viewport', () => {
  assert.match(html, /<html[^>]*\blang=["']en["']/i);
  assert.match(html, /<meta[^>]*name=["']viewport["'][^>]*content=/i);
});

test('all seven navigation tabs point to existing page sections', () => {
  const tabs = [...html.matchAll(/data-page=["']([^"']+)["']/g)].map((match) => match[1]);
  assert.deepEqual(tabs, ['home', 'exposure', 'routes', 'simulator', 'copilot', 'impact', 'community']);
  for (const tab of tabs) {
    assert.ok(html.includes('id="' + tab + '"') || html.includes("id='" + tab + "'"), 'Missing page section: ' + tab);
  }
});

test('HTML element IDs are unique', () => {
  const ids = [...html.matchAll(/\bid=["']([^"']+)["']/g)].map((match) => match[1]);
  assert.equal(ids.length, new Set(ids).size, 'Duplicate id attributes make labels and scripts ambiguous');
});

test('all inline JavaScript parses without syntax errors', () => {
  assert.ok(inlineScripts.length > 0, 'Expected the app JavaScript bundle');
  inlineScripts.forEach((script, index) => {
    assert.doesNotThrow(() => new vm.Script(script, { filename: 'inline-script-' + (index + 1) + '.js' }));
  });
});

test('no obvious API key or private token is committed to the public HTML', () => {
  assert.doesNotMatch(html, /AIza[0-9A-Za-z_-]{25,}/);
  assert.doesNotMatch(html, /sk-[A-Za-z0-9]{24,}/);
  assert.doesNotMatch(html, /gh[pousr]_[A-Za-z0-9]{30,}/);
});

test('shared AI uses the configured backend without a visitor-owned API key', () => {
  assert.match(html, /const PUBLIC_AI_ENDPOINT='https:\/\/urban-air-quality-copilot\.ashishkr1616\.workers\.dev'/);
  assert.match(html, /apiKey:''/);
  assert.match(html, /localStorage\.removeItem\(LLM_DEVICE_KEY\)/);
  assert.match(html, /credentials:'omit'/);
  assert.doesNotMatch(html, /OPENROUTER_API_KEY/);
});
test('dynamic text has an HTML escaping helper and AI markdown is escaped before rendering', () => {
  assert.match(html, /const escapeHtml=s=>String\(s\?\?''\)\.replace/);
  assert.match(html, /function renderMarkdown\(md\)[\s\S]*?const safe=escapeHtml\(md\|\|''\)/);
});

test('unsafe dynamic code execution primitives are not used', () => {
  assert.doesNotMatch(html, /\beval\s*\(/);
  assert.doesNotMatch(html, /new\s+Function\s*\(/);
  assert.doesNotMatch(html, /document\.write\s*\(/);
});

test('accessibility foundations include focus visibility and reduced-motion support', () => {
  assert.match(html, /:focus-visible/);
  assert.match(html, /prefers-reduced-motion\s*:\s*reduce/);
  assert.match(html, /aria-live=/);
});

test('the installable app shell and service worker are wired up', () => {
  assert.match(html, /rel=["']manifest["']/);
  assert.match(html, /register\(['"]\.\/sw\.js['"]\)/);
  assert.match(html, /<meta[^>]*name=["']theme-color["']/);
});


test('web app manifest is valid JSON and declares install metadata', () => {
  const manifest = JSON.parse(manifestText);
  assert.equal(manifest.name, 'Urban Air Quality Assistant');
  assert.ok(manifest.short_name);
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length > 0);
  assert.ok(manifest.start_url);
  assert.ok(manifest.display);
});

test('service worker contains an install and fetch lifecycle', () => {
  assert.match(serviceWorker, /addEventListener\(['"]install['"]/);
  assert.match(serviceWorker, /addEventListener\(['"]fetch['"]/);
});

test('all local PWA assets referenced by the document exist', async () => {
  const localAssets = [...html.matchAll(/(?:src|href)=["']\.\/([^"'?#]+)["']/g)]
    .map((match) => match[1])
    .filter((path) => !path.startsWith('http'));
  for (const asset of new Set(localAssets)) {
    await assert.doesNotReject(access(new URL('../' + asset, import.meta.url)), 'Missing local asset: ' + asset);
  }
});

test('the main app exposes the expected user-facing sections and live data controls', () => {
  for (const id of ['home', 'exposure', 'routes', 'simulator', 'copilot', 'impact', 'community',
    'refreshBtn', 'locateBtn', 'shareBtn', 'exportBtn', 'chatform']) {
    assert.ok(html.includes('id="' + id + '"') || html.includes("id='" + id + "'"), 'Missing app control: ' + id);
  }
});


test('external links opened in new tabs use opener isolation', () => {
  const externalNewTabLinks = [...html.matchAll(/<a\b(?=[^>]*target=["']_blank["'])[^>]*>/gi)].map((m) => m[0]);
  assert.ok(externalNewTabLinks.length > 0, "Expected to validate external links that open in a new tab");
  for (const link of externalNewTabLinks) {
    assert.match(link, /rel=["'][^"']*noopener[^"']*["']/i);
  }
});

test('dynamic station and community labels are escaped before HTML insertion', () => {
  assert.ok(html.includes('escapeHtml(stationName(st,0).split(\',\')[0])'));
  assert.ok(html.includes('escapeHtml(s.name)'));
  assert.ok(html.includes('escapeHtml(n.note)'));
  assert.ok(html.includes('escapeHtml(e.title)'));
});

test('legacy browser key storage is cleared and the Worker owns the provider secret', () => {
  assert.match(html, /localStorage\.removeItem\(LLM_DEVICE_KEY\)/);
  assert.match(html, /localStorage\.removeItem\(LLM_KEY\)/);
  assert.match(html, /function saveLlmConfig\(\)\{sessionLlmApiKey='';\}/);
  assert.doesNotMatch(html, /OPENROUTER_API_KEY/);
});

test('Copilot and community text inputs have explicit accessible names', () => {
  assert.match(html, /id=["']question["'][^>]*aria-label=["']Ask the air quality assistant a question["']/);
  assert.match(html, /id=["']commNoteInput["'][^>]*aria-label=["']Describe a local clean-air observation or action["']/);
  assert.match(html, /<label[^>]*>\\s*<input id=["']llmRememberKey["']/);
});
