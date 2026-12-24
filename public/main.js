// Connects the screens to the server.
(() => {
  const app = document.getElementById('app');
  document.title = Engine.NAME;
  async function api(path, body) {
    let res;
    try {
      res = await fetch('/api' + path, body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    } catch { throw new Error('Can’t reach the game. Check your connection.'); }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Something went wrong.');
    return data;
  }

  const token = location.pathname.match(/^\/p\/([\w-]+)$/)?.[1];
  if (!token) {
    UI.home(app, { onCreate: async (setup) => { location.href = '/p/' + (await api('/games', setup)).token; } });
    return;
  }

  // Links made on "localhost" would be useless on other phones, so use the wifi address.
  let origin = location.origin;
  const phone = UI.phone(app, { act: (a) => api(`/p/${token}/act`, a), linkFor: (t) => `${origin}/p/${t}` });
  phone.autofocus = true;
  phone.onscreen = () => scrollTo(0, 0);

  let stream, timer;
  function connect() {
    clearTimeout(timer);
    stream?.close();
    stream = new EventSource(`/api/p/${token}/events`);
    stream.onmessage = (e) => {
      const view = JSON.parse(e.data);
      phone.update(view);
      if (view.gone) stream.close();
    };
    stream.onerror = async () => {
      stream.close();
      try { await api(`/p/${token}`); phone.offline('Reconnecting…'); } catch (e) { phone.offline(e.message); }
      clearTimeout(timer);
      timer = setTimeout(connect, 2000);
    };
  }
  // Phones cut the connection when the screen locks, so join again on return.
  document.addEventListener('visibilitychange', () => { if (!document.hidden && stream?.readyState !== 1) connect(); });

  // Hosts that sleep when quiet only count new requests, not an open connection.
  setInterval(() => { if (!document.hidden) api(`/p/${token}`).catch(() => {}); }, 5 * 60e3);

  const local = /^(localhost|127\.|\[::1\])/.test(location.hostname);
  (local ? api('/info').then((i) => { origin = i.lan || origin; }).catch(() => {}) : Promise.resolve()).then(connect);
})();
