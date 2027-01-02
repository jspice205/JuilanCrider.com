// Jan 2: Shawna's push notifications. The server sends an empty push; this asks Shawna what's new and shows it.
const API = 'https://script.google.com/macros/s/AKfycbzqOjOSjwfZynEC6uNUlhoewr9k34HKZhIfzKaUBScpcoZKHEQykJQJyEW7d9tETkK7/exec';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
async function savedKey() {
  try { const r = await (await caches.open('shawna-cfg')).match('/shawna/__key'); return r ? await r.text() : ''; } catch (e) { return ''; }
}
self.addEventListener('push', e => {
  e.waitUntil((async () => {
    let title = 'Shawna', body = 'You have a new update';
    try {
      const key = await savedKey();
      if (key) { const j = await (await fetch(API + '?action=peek&key=' + encodeURIComponent(key), {cache: 'no-store'})).json(); if (j.title) title = j.title; if (j.body) body = j.body; }
    } catch (err) {}
    await self.registration.showNotification(title, {body, tag: 'shawna', renotify: true, icon: '/apple-touch-icon.png', badge: '/apple-touch-icon.png', data: {url: '/shawna/'}});
  })());
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({type: 'window', includeUncontrolled: true});
    const c = all.find(x => x.url.includes('/shawna/'));
    if (c) { await c.focus(); try { c.postMessage('poll'); } catch (err) {} return; }
    await self.clients.openWindow('/shawna/');
  })());
});
