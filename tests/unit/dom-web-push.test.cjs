const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const React = require('react');
const { loadDom } = require('./helpers/load-dom.cjs');
const { hookHarness } = require('../../../frontend/tests/helpers/hook-harness.cjs');

const tick = () => new Promise(resolve => setImmediate(resolve));
function mount(t, { permission = 'default', available = true, reviewer = false, method = 'password', failure } = {}) {
  const hooks = hookHarness(), calls = [], controller = new AbortController();
  let account = 'a'.repeat(24), promptCount = 0, foreground;
  const session = { userId: account, signal: controller.signal };
  const subscription = { toJSON: () => ({ endpoint: 'https://fcm.googleapis.com/x', keys: {} }),
    unsubscribe: async () => calls.push('unsubscribe') };
  const registration = { active: { scriptURL: 'https://example.test/notifications-sw.js' },
    pushManager: { getSubscription: async () => subscription },
    getNotifications: async () => [{ close: () => calls.push('dismiss') }] };
  const notifications = { permission, requestPermission: async () => { promptCount++; notifications.permission = 'granted'; return 'granted'; } };
  const refetch = () => {};
  const worker = { getRegistration: async () => registration, ready: Promise.resolve(registration) };
  const original = Object.fromEntries(['window', 'navigator', 'Notification'].map(key => [key, Object.getOwnPropertyDescriptor(global, key)]));
  Object.defineProperty(global, 'window', { configurable: true, value: { isSecureContext: true, Notification: notifications, PushManager: {} } });
  Object.defineProperty(global, 'Notification', { configurable: true, value: notifications });
  Object.defineProperty(global, 'navigator', { configurable: true, value: { serviceWorker: worker } });
  t.after(() => { hooks.unmount(); for (const key of Object.keys(original)) {
    if (original[key]) Object.defineProperty(global, key, original[key]); else delete global[key];
  } });
  const load = loadDom({
    react: { ...React, ...hooks.react },
    '../auth/auth-provider': { useAuth: () => ({ user: { id: account, roles: ['seller'], authMethod: method, reviewer }, session }) },
    '@tanstack/react-query': { useQuery: () => ({ data: { available, publicKey: 'BA'.repeat(43) + 'A' }, refetch }) },
    '../../lib/api/client': { apiRequest: async (...args) => { if (failure) throw failure; calls.push(args); } },
    '../../lib/auth/session-scope': { assertCurrentSession: value => { if (value.signal.aborted) throw Error('Changed session'); },
      getSessionScope: () => ({ userId: account }) },
    '../../lib/auth/browser-lock': { withBrowserLock: (_name, callback) => callback() },
    '../../lib/browser-lifecycle': { browserLifecycle: { addEventListener: (_name, listener) => { foreground = listener; return { remove() {} }; } } },
  });
  const { WebPushProvider } = load('features/notifications/web-push.tsx');
  const render = () => hooks.render(() => WebPushProvider({ children: null })).props.value;
  render();
  return { render, calls, controller, foreground: () => foreground?.('active'), prompts: () => promptCount,
    logout: () => { account = null; controller.abort(); } };
}

test('browser permission is never prompted automatically and explicit enable binds the existing subscription', async t => {
  const app = mount(t); await tick();
  assert.equal(app.render().status, 'prompt'); assert.equal(app.prompts(), 0); assert.equal(app.calls.length, 0);
  await app.render().enable();
  assert.equal(app.prompts(), 1); assert.equal(app.render().status, 'enabled');
  assert.equal(app.calls[0][0], '/notifications/devices');
  assert.equal(app.calls[0][1].body.platform, 'web');
  assert.equal(app.calls[0][1].signal, app.controller.signal);
});

test('reviewer and OTP sessions cannot register browser devices; incomplete server setup never prompts', async t => {
  for (const options of [{ reviewer: true }, { method: 'otp' }, { available: false }]) {
    await t.test(JSON.stringify(options), async child => {
      const app = mount(child, options); await tick();
      assert.ok(['unsupported', 'unconfigured'].includes(app.render().status));
      assert.equal(app.prompts(), 0); assert.equal(app.calls.length, 0);
    });
  }
});

test('granted permission renews silently; logout dismisses alerts and unsubscribes without API writes', async t => {
  const app = mount(t, { permission: 'granted' }); await tick(); await tick();
  assert.equal(app.render().status, 'enabled'); assert.equal(app.prompts(), 0);
  const count = app.calls.length;
  app.foreground(); await tick(); assert.equal(app.calls.length, count, 'No duplicate rapid foreground requests');
  app.logout(); await tick(); await tick();
  assert.ok(app.calls.includes('dismiss')); assert.ok(app.calls.includes('unsubscribe'));
  assert.equal(app.calls.filter(Array.isArray).length, 1);
});

function serviceWorker() {
  const handlers = {}, shown = [], opened = [];
  vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '../../public/notifications-sw.js'), 'utf8'), {
    URL, self: { addEventListener: (name, callback) => { handlers[name] = callback; },
      location: { origin: 'https://example.test' }, registration: { showNotification: async (...args) => shown.push(args) },
      clients: { matchAll: async () => [], openWindow: async url => opened.push(url) } },
  });
  return { handlers, shown, opened };
}

test('service worker displays generic event-tagged alerts and only opens authenticated workspace inboxes', async () => {
  const app = serviceWorker(); let pending;
  app.handlers.push({ data: { json: () => ({ title: 'PRIVATE', body: 'Customer address',
    data: { recipientId: 'a'.repeat(24), eventId: 'b'.repeat(64), role: 'seller', url: 'https://evil.test' } }) },
    waitUntil: promise => { pending = promise; } });
  await pending;
  assert.equal(app.shown[0][0], 'ZippCart order update');
  assert.equal(app.shown[0][1].tag, `zippcart:${'b'.repeat(64)}`);
  assert.doesNotMatch(JSON.stringify(app.shown), /PRIVATE|address|evil/);
  assert.equal(app.handlers.fetch, undefined, 'Never intercept checkout or API requests');
  app.handlers.notificationclick({ notification: { close() {}, data: { role: 'seller', url: 'https://evil.test' } },
    waitUntil: promise => { pending = promise; } });
  await pending;
  assert.deepEqual(app.opened, ['https://example.test/seller/notifications']);
  app.handlers.push({ data: { json: () => ({ data: { role: 'customer' } }) }, waitUntil: () => assert.fail('Invalid payload') });
  assert.equal(app.shown.length, 1);
});
