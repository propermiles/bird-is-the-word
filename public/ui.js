// Screens. `UI.home` draws the create form; `UI.phone` draws one player's view of a game.
window.UI = (() => {
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const list = (names) => names.length < 3 ? names.join(' and ') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
  const pts = (n) => `${n} ${n === 1 ? 'point' : 'points'}`;

  // Update the page in place, so typing isn't interrupted when someone else does something.
  // An element with data-k is replaced outright when its key changes.
  function morph(from, to) {
    for (const { name } of [...from.attributes]) if (!to.hasAttribute(name)) from.removeAttribute(name);
    for (const { name, value } of to.attributes) if (from.getAttribute(name) !== value) from.setAttribute(name, value);
    const next = [...to.childNodes];
    next.forEach((n, i) => {
      const old = from.childNodes[i];
      if (!old) from.append(n);
      else if (old.nodeType !== n.nodeType || old.nodeName !== n.nodeName || old.dataset?.k !== n.dataset?.k) old.replaceWith(n);
      else if (n.nodeType === 1) morph(old, n);
      else if (old.data !== n.data) old.data = n.data;
    });
    while (from.childNodes.length > next.length) from.lastChild.remove();
  }
  function paint(root, html) {
    const box = document.createElement(root.tagName);
    for (const { name, value } of root.attributes) box.setAttribute(name, value);
    box.innerHTML = html;
    morph(root, box);
  }

  const EYES = '<div class="eyes"><i></i><i></i><s></s></div>';
  const TUFT = '<svg class="tuft" viewBox="0 0 60 30" aria-hidden="true"><path d="M8 30C2 18 4 8 12 4c2 8 6 12 11 14C22 9 27 2 35 0c0 8 2 13 5 17 3-5 8-8 14-8-4 6-5 13-6 21z"/></svg>';
  const word = (w) => `<div class="word" style="--len:${Math.max(4, ...String(w).split(/[\s-]+/).map((x) => x.length))}">${esc(w)}</div>`;
  const bubble = (side, w, name, status, locked) => `
    <div class="who ${side}${locked ? ' lock' : ''}"><div class="bub">${TUFT}${EYES}${w ? word(w) : ''}</div>
    <b>${esc(name)}${status ? `<small>${status}</small>` : ''}</b></div>`;

  // ---------- create a game ----------
  function home(root, { names, onCreate, open = false }) {
    let rows = names ? [...names] : ['', '', '', ''];
    const S = { ...Engine.DEFAULTS };
    let error = '', busy = false;
    const example = ['apple', 'sauce'];
    const rule = (key, title, hint) => {
      const [lo, hi] = Engine.LIMITS[key];
      return `<label class="rule"><span><b>${title}</b><small>${hint}</small></span>
        <input class="field" id="rule-${key}" type="number" inputmode="numeric" min="${lo}" max="${hi}" value="${S[key]}" data-rule="${key}"></label>`;
    };
    function draw() {
      paint(root, !open ? `<div class="screen" data-k="home"><div class="hero">
        <div class="duo">${bubble('a', example[0], '')}${bubble('b', example[1], '')}</div>
        <h1 class="title">${Engine.NAME}</h1>
        <p class="sub">Two players try to land on the same word. Everyone else bets on what they’ll say.</p>
        <button class="btn" data-do="open">Create game</button></div></div>`
      : `<form class="screen form" data-k="form" novalidate>
        <h1 class="title">New game</h1>
        <section class="card"><h2>Who’s playing?</h2>
          ${rows.map((n, i) => `<div class="row"><input class="field" id="name-${i}" data-name="${i}" maxlength="16" autocomplete="off" aria-label="Player ${i + 1}" placeholder="${i ? `Player ${i + 1}` : 'You (the host)'}" value="${esc(n)}">
            ${rows.length > 2 && i ? `<button type="button" class="mini" data-do="drop" data-i="${i}" aria-label="Remove player ${i + 1}">Remove</button>` : ''}</div>`).join('')}
          ${rows.length < Engine.MAX_PLAYERS ? '<button type="button" class="btn light" data-do="more">Add a player</button>' : ''}</section>
        <section class="card"><h2>Rules</h2>
          ${rule('tries', 'Tries per round', 'First-try match pays this many points, then one less each try')}
          ${rule('target', 'Points to win', 'First to get here wins')}
          ${rule('sidePts', 'Side bet', 'For calling a word either player says')}
          ${rule('matchPts', 'Side bet on the match', 'For calling the word they both say')}
          <label class="rule"><span><b>Allow compound words</b><small>Off: no “apple sauce” after “apple” and “sauce”</small></span>
            <input type="checkbox" id="rule-compounds" data-rule="compounds" ${S.compounds ? 'checked' : ''}></label></section>
        ${error ? `<p class="err" role="alert">${esc(error)}</p>` : ''}
        <button class="btn" ${busy ? 'disabled' : ''}>Create game</button></form>`);
    }
    root.oninput = (e) => {
      const d = e.target.dataset;
      if (d.name) rows[d.name] = e.target.value;
      if (d.rule) S[d.rule] = d.rule === 'compounds' ? e.target.checked : e.target.value;
    };
    root.onclick = (e) => {
      const b = e.target.closest('[data-do]');
      if (!b) return;
      if (b.dataset.do === 'open') open = true;
      if (b.dataset.do === 'more') rows.push('');
      if (b.dataset.do === 'drop') {
        rows.splice(b.dataset.i, 1);
        root.querySelectorAll('[data-name]').forEach((f, i) => { if (i < rows.length) f.value = rows[i]; });
      }
      draw();
      if (b.dataset.do === 'open') scrollTo(0, 0);
      if (b.dataset.do === 'more') root.querySelector(`[data-name="${rows.length - 1}"]`).focus();
    };
    root.onsubmit = async (e) => {
      e.preventDefault();
      if (busy) return;
      busy = true; error = ''; draw();
      try {
        const settings = { ...S };
        for (const k in Engine.LIMITS) settings[k] = S[k] === '' ? NaN : Number(S[k]);
        await onCreate({ names: rows.filter((n) => n.trim()), settings });
      } catch (err) { error = err.message; }
      busy = false;
      if (root.querySelector('form')) draw();
    };
    draw();
  }

  // ---------- one player's phone ----------
  function phone(root, { act, linkFor }) {
    let v = null, until = null, error = '', editing = false, menu = false, sure = '', openQr = null, copied = '', key = '', lost = '';
    const P = (id) => v.players.find((p) => p.id === id)?.name || 'Someone';
    const name = (id) => id === v.you ? 'You' : P(id);
    const isMain = () => v.mains.includes(v.you);

    const board = () => `<ol class="board">${[...v.players].sort((a, b) => b.score - a.score).map((p) => `
      <li style="--w:${Math.min(100, p.score / v.settings.target * 100)}%"><span>${esc(p.name)}${p.id === v.you ? ' (you)' : ''}</span><b>${p.score}</b></li>`).join('')}</ol>`;
    const strip = () => `<p class="strip">${v.players.map((p) => `<span>${esc(p.name)} <b>${p.score}</b></span>`).join('')}</p>`;
    const top = (text) => `<header class="top"><p>${text}</p><button class="mini" data-do="menu">${v.host ? 'Host menu' : 'Rules'}</button></header>`;

    function seats() {
      const missing = v.players.find((p) => !p.joined);
      const show = openQr === null ? missing?.id : openQr;
      return `<ul>${v.players.map((p) => {
        const link = linkFor?.(p.token);
        return `<li class="seat"><div class="row"><b>${esc(p.name)}</b>
          ${p.joined ? `<span class="in">${p.online ? 'In' : 'Away'}</span>` : ''}
          ${link && p.id !== v.you ? `<button class="mini" data-do="qr" data-id="${p.id}">${show === p.id ? 'Hide code' : 'Show code'}</button>` : ''}
          ${p.id !== v.you && v.players.length > 2 ? `<button class="mini ${sure === p.id ? 'bad' : ''}" data-do="remove" data-id="${p.id}">${sure === p.id ? 'Really remove?' : 'Remove'}</button>` : ''}</div>
          ${link && show === p.id ? `<div class="qr"><b>${esc(p.name)}, scan this</b>${qr(link)}<a href="${esc(link)}" target="_blank" rel="noopener">${esc(link)}</a>
            <button class="mini" data-do="copy" data-id="${p.id}">${copied === p.id ? 'Copied' : 'Send the link'}</button></div>` : ''}</li>`;
      }).join('')}</ul>`;
    }
    function qr(text) {
      const q = qrcode(0, 'M');
      q.addData(text); q.make();
      return q.createSvgTag({ cellSize: 6, margin: 18, scalable: true });
    }

    function lobby() {
      const missing = v.players.filter((p) => !p.joined).map((p) => p.name);
      return `<h1 class="title">${v.host ? 'Get everyone in' : 'You’re in!'}</h1>
        <p class="sub">${missing.length ? `Waiting for ${esc(list(missing))}. The game starts when everyone’s here.` : ''}</p>
        ${v.host ? `<section class="card">${seats()}</section>
          ${v.players.filter((p) => p.joined).length > 1 ? '<button class="btn light" data-do="act" data-type="start">Start without the missing players</button>' : ''}`
        : `<div class="duo">${bubble('a', '', '')}${bubble('b', '', '')}</div>`}`;
    }

    function breakScreen() {
      const [a, b] = v.next, mine = v.next.includes(v.you), r = v.result;
      const h = v.history.at(-1);
      const head = !r ? 'First up' : r.matched ? `“${esc(h.words[0])}”! ${esc(list(v.mains.map(P)))} get ${pts(r.points)} each`
        : `Out of tries. No points for ${esc(list(v.mains.map(P)))}`;
      const waiting = v.next.filter((id) => !v.ready.includes(id));
      const st = (id) => v.ready.includes(id) ? 'Ready' : 'Not ready yet';
      return `${top(v.round ? `After round ${v.round}` : `First to ${v.settings.target}`)}
        <h1 class="title">${r || !v.round ? head : 'Next round'}</h1>
        ${v.tiebreak ? `<p class="sub">It’s a tie at the top, so play on until someone leads.</p>` : r ? '<p class="sub">Next up:</p>' : ''}
        <div class="duo">${bubble('a', '', name(a), st(a), !v.ready.includes(a))}${bubble('b', '', name(b), st(b), !v.ready.includes(b))}</div>
        ${mine && !v.ready.includes(v.you) ? '<button class="btn" data-do="act" data-type="ready">I’m ready</button>'
          : `<p class="sub center">${mine ? '' : 'You’re betting from the side. '}Waiting for ${esc(list(waiting.map(P)))}.</p>`}
        ${v.round ? board() : ''}`;
    }

    const calls = (h) => h.calls.length ? `<ul class="calls">${h.calls.map((c) =>
      `<li class="${c.pts ? 'hit' : ''}"><b>${esc(name(c.id))}</b> bet “${esc(c.word)}”${c.pts ? ` <b>+${c.pts}</b>` : ''}</li>`).join('')}</ul>` : '';
    const past = (skipLast) => {
      const hs = v.history.slice(0, skipLast ? -1 : undefined).reverse();
      return hs.length ? `<ol class="past" aria-label="Words so far">${hs.map((h) => `<li><span>${h.n}</span><div>${esc(h.words[0])}</div><div>${esc(h.words[1])}</div></li>`).join('')}</ol>` : '';
    };
    const pips = (n) => `<div class="pips" aria-hidden="true">${Array.from({ length: v.settings.tries }, (_, i) => `<i class="${i + 1 < n ? 'used' : i + 1 === n ? 'now' : ''}"></i>`).join('')}</div>`;
    const countBtn = () => v.canCount ? '<button class="btn light" data-do="act" data-type="count">Close enough, count it as a match</button>' : '';

    function revealScreen() {
      const h = v.history.at(-1), [a, b] = v.mains;
      const win = v.settings.tries - h.n + 1, last = h.n >= v.settings.tries;
      return `${top(`Round ${v.round}, try ${h.n} of ${v.settings.tries}`)}${pips(h.n)}
        ${h.match ? `<div class="one" data-k="m${h.n}"><div class="bub">${TUFT}<div class="pair">${EYES}<div class="b">${EYES}</div></div>${word(h.words[0])}</div>
            <h1 class="title center">They said the same thing!</h1><p class="sub center">${esc(list([a, b].map(P)))} get ${pts(win)} each.</p></div>`
          : `<div class="duo pop" data-k="r${h.n}">${bubble('a', h.words[0], name(a))}${bubble('b', h.words[1], name(b))}</div>
            <p class="sub center">${last ? 'That was the last try.' : 'Not the same. Now find the word between them.'}</p>`}
        ${calls(h)}${countBtn()}${past(true)}${strip()}`;
    }

    function playScreen() {
      const last = v.history.at(-1), [a, b] = v.mains, main = isMain(), lastcall = v.phase === 'lastcall';
      const st = (id) => v.locked.includes(id) ? 'Locked in' : 'Thinking';
      const mayEdit = !lastcall || !main;
      const other = main ? P(v.mains.find((id) => id !== v.you)) : '';
      const between = last && `“${esc(last.words[0])}” and “${esc(last.words[1])}”`;
      const ask = main ? (last ? `What would ${esc(other)} say next, given ${between}?` : 'Say any word to kick it off')
        : (last ? `Bet on what they’ll say after ${between}` : 'Bet on a word one of them will open with');
      const box = v.yourWord && !editing
        ? `<div class="said" data-k="said"><b>${esc(v.yourWord)}</b>${mayEdit ? '<button class="mini" data-do="edit">Change</button>' : ''}</div>
           <p>${main ? (lastcall ? 'Both words are in. Last bets from the side.' : `Locked in. Waiting for ${esc(other)}.`) : 'Your bet is in.'}</p>`
        : `<form class="form" data-k="ask${v.round}-${v.n}"><h2>${ask}</h2>
            <input class="field" id="word-${v.you}" name="word" maxlength="30" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="send" aria-label="Your word" placeholder="One word">
            ${error ? `<p class="err" role="alert">${esc(error)}</p>` : ''}
            <button class="btn">${main ? 'Lock it in' : 'Place bet'}</button></form>`;
      const bets = v.players.filter((p) => !v.mains.includes(p.id) && v.locked.includes(p.id)).length;
      const sides = v.players.length - v.mains.length;
      return `${top(`Try ${v.n} of ${v.settings.tries}, worth ${v.worth}`)}${pips(v.n)}
        <div class="duo" data-k="t${v.round}-${v.n}">${bubble('a', last?.words[0], name(a), st(a), v.locked.includes(a))}${bubble('b', last?.words[1], name(b), st(b), v.locked.includes(b))}</div>
        ${lastcall ? `<p class="center sub">Words are locked. Bets close in <span class="clock" data-clock></span></p>` : ''}
        <section class="say">${box}</section>
        ${sides ? `<p class="note">${bets} of ${sides} side ${sides === 1 ? 'bet' : 'bets'} in.</p>` : ''}
        ${countBtn()}${past()}${strip()}`;
    }

    function overScreen() {
      const duo = v.players.length === 2;
      const head = duo ? `You two did it in ${v.round} ${v.round === 1 ? 'round' : 'rounds'}!`
        : v.winners.includes(v.you) ? 'You win!' : `${esc(list(v.winners.map(P)))} wins!`;
      const best = v.winners.map(P)[0] || '';
      return `${top('Game over')}<div class="one"><div class="bub">${TUFT}<div class="pair">${EYES}<div class="b">${EYES}</div></div>${word(duo ? 'Same!' : best)}</div></div>
        <h1 class="title center">${head}</h1>${board()}
        ${v.host ? '<button class="btn" data-do="act" data-type="again">Play again</button>' : `<p class="sub center">${esc(P(v.hostId))} can start another game.</p>`}`;
    }

    function menuSheet() {
      const s = v.settings;
      return `<div class="sheet" data-k="menu"><header class="top"><p>${v.host ? 'Host menu' : 'Rules'}</p><button class="mini" data-do="menu">Close</button></header>
        ${v.host ? `<section class="card"><h2>Players</h2>${seats()}
          ${v.players.length < Engine.MAX_PLAYERS ? `<form class="row" data-add><input class="field" id="add-${v.you}" name="name" maxlength="16" autocomplete="off" aria-label="New player" placeholder="Someone new"><button class="mini">Add</button></form>` : ''}
          ${error ? `<p class="err" role="alert">${esc(error)}</p>` : ''}</section>
          ${v.phase !== 'over' ? `<button class="btn light" data-do="skip">${sure === 'skip' ? 'Really skip? Tap again' : 'Skip to a new pair'}</button>` : ''}` : ''}
        <section class="card"><h2>How it works</h2><p>Two players each lock in a word, then both are shown. Using those two words, they try to say the same thing next. They have ${s.tries} tries.</p>
          <p>A match on the first try pays both ${pts(s.tries)}, and one less each try after that.</p>
          <p>Side players bet on every try: ${pts(s.sidePts)} for calling a word either player says, ${pts(s.matchPts)} for calling the word they match on.</p>
          <p>No word can be used twice in a round. ${s.compounds ? 'Combining earlier words is allowed.' : 'Combining earlier words isn’t allowed.'} Plurals, capitals and spaces don’t matter.</p>
          <p>First to ${s.target} wins.</p></section></div>`;
    }

    function draw() {
      if (!v) return paint(root, `<div class="screen" data-k="msg"><div class="hero"><h1 class="title">${esc(lost || 'Joining…')}</h1></div></div>`);
      if (v.gone) return paint(root, '<div class="screen" data-k="msg"><div class="hero"><h1 class="title">The host took you out of this game</h1></div></div>');
      const body = { lobby, break: breakScreen, reveal: revealScreen, typing: playScreen, lastcall: playScreen, over: overScreen }[v.phase]();
      paint(root, `<div class="screen" data-k="${v.phase === 'lastcall' ? 'typing' : v.phase}">${body}${lost ? `<p class="err lost" role="status">${esc(lost)}</p>` : ''}${menu ? menuSheet() : ''}</div>`);
      clock();
    }
    function clock() {
      const el = root.querySelector('[data-clock]');
      if (el && until) el.textContent = Math.max(0, Math.ceil((until - performance.now()) / 1000));
    }
    setInterval(clock, 250);

    async function run(action) {
      error = '';
      try { await act(action); editing = false; } catch (e) { error = e.message; }
      draw();
      return !error;
    }
    async function share(id) {
      const p = v.players.find((x) => x.id === id), url = linkFor(p.token);
      if (navigator.share) return navigator.share({ title: Engine.NAME, text: `${p.name}, here’s your link`, url }).catch(() => {});
      try { await navigator.clipboard.writeText(url); } catch {
        // Clipboard access needs https, which a game on home wifi doesn't have.
        const t = document.createElement('textarea');
        t.value = url; document.body.append(t); t.select(); document.execCommand('copy'); t.remove();
      }
      copied = id; draw();
    }

    root.onclick = (e) => {
      const b = e.target.closest('[data-do]');
      if (!b || !v) return;
      const { do: what, id, type } = b.dataset, was = sure;
      sure = '';
      if (what === 'act') return run({ type });
      if (what === 'copy') return share(id);
      if (what === 'menu') { menu = !menu; error = ''; openQr = menu ? '' : null; }
      if (what === 'qr') { const on = b.textContent === 'Hide code'; openQr = on ? '' : id; copied = ''; }
      if (what === 'edit') editing = true;
      if (what === 'remove') { if (was === id) return run({ type: 'remove', id }); sure = id; }
      if (what === 'skip') { if (was === 'skip') { menu = false; openQr = null; return run({ type: 'skip' }); } sure = 'skip'; }
      draw();
      if (what === 'edit') root.querySelector('[name=word]').focus();
      if (what === 'menu') root.querySelector('.screen').scrollIntoView();
    };
    root.onsubmit = async (e) => {
      e.preventDefault();
      const f = e.target;
      if ('add' in f.dataset) { if (await run({ type: 'add', name: f.elements.name.value })) f.reset(); return; }
      run({ type: 'say', word: f.elements.word.value, round: v.round, n: v.n });
    };

    draw();
    return {
      update(view) {
        lost = '';
        v = view;
        until = view.msLeft == null ? null : performance.now() + view.msLeft;
        const k = `${v.phase === 'lastcall' ? 'typing' : v.phase}|${v.round}|${v.n}`;
        const fresh = k !== key;
        // Who joined last decides whose code the lobby shows, unless the host picked one.
        if (v.phase === 'lobby' && openQr && v.players.find((p) => p.id === openQr)?.joined) openQr = null;
        if (fresh) { key = k; editing = false; if (!menu) error = ''; }
        draw();
        if (fresh && !menu) {
          this.onscreen?.();
          if (v.phase === 'typing' && this.autofocus) root.querySelector('[name=word]')?.focus({ preventScroll: true });
        }
      },
      offline(msg) { lost = msg; draw(); },
    };
  }
  return { home, phone };
})();
