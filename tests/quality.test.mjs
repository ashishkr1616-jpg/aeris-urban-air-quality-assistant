import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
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

test('LLM API keys are excluded from persistent browser configuration', () => {
  assert.match(html, /const safeConfig=\{provider,model:[^}]+endpoint:[^}]+\}/);
  assert.match(html, /let sessionLlmApiKey=/);
  assert.match(html, /credentials:'omit'/);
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
