import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, createHmac } from 'node:crypto';
import { JSDOM } from 'jsdom';
import { createInbox, signUserToken } from '../index.js';
import { createInboxClient, prefersChannel } from '../client.js';
import { labelsFor } from '../locales.js';
import { SECRET } from './fake.mjs';

const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://app.test/' });
for (const k of ['window', 'document', 'navigator', 'HTMLElement', 'Node', 'Event', 'MouseEvent', 'KeyboardEvent', 'SVGElement', 'Element', 'MutationObserver']) {
  Object.defineProperty(globalThis, k, { value: dom.window[k], configurable: true, writable: true });
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const WORKFLOWS = [
  { id: 'new-comment', name: 'New comment', category: 'social', channels: ['in_app', 'email'] },
  { id: 'password-reset', name: 'Password reset', critical: true, channels: ['email'] },
  { id: 'weekly', name: 'Weekly digest', category: 'marketing', channels: ['email'] },
];

/** A fake /notify/me/preferences that merges like the server. */
function prefsServer(initial = {}) {
  let prefs = initial;
  const calls = [];
  const fetch = async (url, init = {}) => {
    const u = new URL(url);
    calls.push({ path: u.pathname + u.search, method: init.method ?? 'GET', auth: init.headers?.Authorization, body: init.body && JSON.parse(init.body) });
    if (!u.pathname.endsWith('/notify/me/preferences')) return new Response('{}', { status: 404 });
    if (init.method === 'PUT') {
      const p = JSON.parse(init.body);
      if (u.searchParams.get('replace') === 'true') prefs = p;
      else {
        const workflows = { ...(prefs.workflows ?? {}) };
        for (const [id, m] of Object.entries(p.workflows ?? {})) workflows[id] = { ...(workflows[id] ?? {}), ...m };
        prefs = { ...prefs, ...p, workflows };
      }
    }
    return new Response(JSON.stringify({ preferences: prefs, workflows: WORKFLOWS, channels: ['in_app', 'push', 'email', 'sms', 'chat'] }), { status: 200 });
  };
  return { fetch, calls, get: () => prefs };
}

test('server: trigger, cancel, users and preferences are signed calls under /notify', async () => {
  const seen = [];
  const inbox = createInbox({
    appId: 'app1',
    key: 'key1',
    secret: 'sec',
    host: 'http://localhost:6001',
    fetch: async (url, init) => {
      seen.push({ url: new URL(url), init });
      return new Response('{"runs":[]}', { status: 202 });
    },
  });
  await inbox.trigger('new-comment', { users: ['ann', { id: 'bob', email: 'bob@example.com' }], data: { text: 'Hi' }, key: 'c-1', digestKey: 'post-7' });
  const { url, init } = seen[0];
  assert.equal(url.pathname, '/apps/app1/notify/workflows/new-comment/trigger');
  assert.deepEqual(JSON.parse(init.body), { users: ['ann', { id: 'bob', email: 'bob@example.com' }], data: { text: 'Hi' }, key: 'c-1', digest_key: 'post-7' });
  const q = Object.fromEntries(url.searchParams);
  assert.equal(q.body_md5, createHash('md5').update(init.body).digest('hex'));
  const canon = Object.keys(q)
    .filter((k) => k !== 'auth_signature')
    .sort()
    .map((k) => `${k}=${q[k]}`)
    .join('&');
  assert.equal(q.auth_signature, createHmac('sha256', 'sec').update(`POST\n/apps/app1/notify/workflows/new-comment/trigger\n${canon}`).digest('hex'));

  await inbox.cancel('new-comment', 'c-1');
  assert.equal(seen[1].url.pathname, '/apps/app1/notify/cancel');
  await inbox.setUser('ann b', { email: 'ann@example.com' });
  assert.equal(seen[2].url.pathname, '/apps/app1/notify/users/ann%20b');
  assert.equal(seen[2].init.method, 'PUT');
  await inbox.setPreferences('ann', { channels: { sms: false } }, { replace: true });
  assert.equal(seen[3].url.pathname, '/apps/app1/notify/users/ann/preferences');
  assert.equal(seen[3].url.searchParams.get('replace'), 'true');
});

test('prefersChannel resolves workflow, then category, then channel', () => {
  const view = { preferences: { channels: { all: false, in_app: true }, categories: { social: { email: true } }, workflows: { 'new-comment': { in_app: false } } } };
  assert.equal(prefersChannel(view, WORKFLOWS[0], 'in_app'), false); // workflow
  assert.equal(prefersChannel(view, WORKFLOWS[0], 'email'), true); // category
  assert.equal(prefersChannel(view, WORKFLOWS[2], 'email'), false); // channels.all
  assert.equal(prefersChannel(view, WORKFLOWS[1], 'email'), true); // critical
  assert.equal(prefersChannel({ preferences: {} }, WORKFLOWS[2], 'email'), true);
});

test('client: preferences use the user token', async () => {
  const srv = prefsServer();
  const c = createInboxClient({ appId: 'a', token: signUserToken({ secret: SECRET, userId: 'ann' }), fetch: srv.fetch, pollInterval: 0, host: 'http://x' });
  const v = await c.setPreferences({ workflows: { weekly: { email: false } } });
  assert.equal(v.preferences.workflows.weekly.email, false);
  const put = srv.calls.find((x) => x.method === 'PUT');
  assert.equal(put.path, '/apps/a/notify/me/preferences');
  assert.match(put.auth, /^Bearer /);
  c.destroy();
});

test('React preference center: switches per workflow and channel, critical locked, saves a change', async () => {
  const React = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { act } = React;
  const { NotificationPreferences } = await import('../react.js');
  const srv = prefsServer({ categories: { marketing: { all: false } } });
  const client = createInboxClient({ appId: 'a', token: signUserToken({ secret: SECRET, userId: 'ann' }), fetch: srv.fetch, pollInterval: 0 });
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  await act(async () => root.render(React.createElement(NotificationPreferences, { client, locale: 'zh-TW' })));
  await act(async () => {});
  assert.equal(host.querySelector('.hb-in-heading').textContent, labelsFor('zh-TW').prefsTitle);
  const cols = [...host.querySelectorAll('thead th')].map((th) => th.textContent);
  assert.deepEqual(cols, ['', 'App 內', 'Email']);
  const sw = (wf, i) => host.querySelectorAll(`tr[data-workflow="${wf}"] td`)[i].querySelector('[role="switch"]');
  assert.equal(sw('weekly', 1).getAttribute('aria-checked'), 'false');
  assert.equal(sw('password-reset', 1).disabled, true);
  assert.equal(host.querySelector('tr[data-workflow="password-reset"] td').querySelector('[role="switch"]'), null);
  await act(async () => sw('new-comment', 1).dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true })));
  await act(async () => {});
  assert.deepEqual(srv.get().workflows, { 'new-comment': { email: false } });
  assert.equal(sw('new-comment', 1).getAttribute('aria-checked'), 'false');
  await act(async () => root.unmount());
  client.destroy();
});
