// Push only: deliberately no fetch handler, API caching or offline checkout.
self.addEventListener('push', event => {
  let message;
  try { message = event.data?.json(); } catch { return; }
  const data = message?.data;
  if (!data || !/^[a-f\d]{24}$/i.test(data.recipientId)
      || !/^[a-f\d]{64}$/i.test(data.eventId) || !['admin', 'seller'].includes(data.role)) return;
  event.waitUntil(self.registration.showNotification('ZippCart order update', {
    body: 'Open your workspace to see the latest update.',
    tag: `zippcart:${data.eventId}`, renotify: false,
    data: { role: data.role },
  }));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const role = event.notification.data?.role;
  if (!['admin', 'seller'].includes(role)) return;
  // Always open the authenticated inbox, never a caller-supplied external URL.
  const target = new URL(`/${role}/notifications`, self.location.origin).href;
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async clients => {
    const client = clients.find(value => new URL(value.url).origin === self.location.origin);
    if (client) { await client.navigate(target); await client.focus(); }
    else await self.clients.openWindow(target);
  }));
});
