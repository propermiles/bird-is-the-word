// Screens. `UI.home` draws the create form; `UI.phone` draws one player's view of a game.
window.UI = (() => {
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const list = (names) => names.length < 3 ? names.join(' and ') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
  const pts = (n) => `${n} ${n === 1 ? 'point' : 'points'}`;

  // Update the page in place, so typing isn't interrupted when someone else does something.
  // An element with data-k is replaced outright when its key changes.
  function morph(from, to) {
    for (const { name } of [...from.attributes]) if (name !== 'data-act' && !to.hasAttribute(name)) from.removeAttribute(name);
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

  // ---------- birds ----------
  // data-m is a lasting mood set by the screen. data-act is a passing antic set by the timer below.
  const FACE = '<div class="eyes"><i></i><i></i><s></s><s></s></div>';
  const WINGS = '<i class="wing l"></i><i class="wing r"></i>';
  const TUFT = '<svg class="tuft" viewBox="0 0 60 30" aria-hidden="true"><path d="M8 30C2 18 4 8 12 4c2 8 6 12 11 14C22 9 27 2 35 0c0 8 2 13 5 17 3-5 8-8 14-8-4 6-5 13-6 21z"/></svg>';
  const WIG = `<svg class="tuft wig" viewBox="0 0 80 50" aria-hidden="true"><path d="M14 48V26a26 22 0 0 1 52 0v22z"/>${
    [[12, 28], [12, 42], [68, 28], [68, 42], [20, 14], [34, 7], [48, 7], [61, 14]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="9"/>`).join('')}</svg>`;
  const mood = (m) => m ? ` data-m="${m}"` : '';
  const word = (w) => `<div class="word" style="--len:${Math.max(4, ...String(w).split(/[\s-]+/).map((x) => x.length))}">${esc(w)}</div>`;
  const bubble = (side, w, name, status, m) => `
    <div class="who ${side}"><div class="bub bird"${mood(m)}>${TUFT}${WINGS}${FACE}${w ? word(w) : ''}</div>
    <b>${esc(name)}${status ? `<small>${status}</small>` : ''}</b></div>`;
  const pairBird = (inside) => `<div class="nest"><div class="bub bird" data-m="cheer">${TUFT}${WINGS}<div class="pair">${FACE}<div class="b">${FACE}</div></div>${inside}</div></div>`;
  const shout = (w) => `${String(w).toUpperCase()} IS THE WORD!`;
  // Letters bounce one after another; words stay whole when the line wraps.
  const wave = (text) => {
    let i = 0;
    const words = text.split(' ');
    return `<div class="wave" role="heading" aria-level="1" aria-label="${esc(text)}" style="--len:${Math.max(6, ...words.map((x) => x.length))}">${words.map((x) =>
      `<span aria-hidden="true">${[...x].map((c) => `<i style="--i:${i++}">${esc(c)}</i>`).join('')}</span>`).join(' ')}</div>`;
  };

  const calm = matchMedia('(prefers-reduced-motion:reduce)');
  const ANTICS = { blink: 350, wink: 900, look: 1800, hop: 900, flap: 1300, tilt: 1500, dance: 2400, peck: 1300, laugh: 1900, yawn: 2000, roll: 1500, tall: 1500, shiver: 1000, spin: 1000, think: 2200 };
  function perform(bird, act, ms) {
    if (!bird || calm.matches) return;
    bird.dataset.act = act;
    setTimeout(() => { if (bird.dataset.act === act) delete bird.dataset.act; }, ms);
  }
  setInterval(() => {
    if (document.hidden) return;
    const names = Object.keys(ANTICS);
    for (const b of document.querySelectorAll('.bird:not([data-m]):not([data-act])')) {
      if (Math.random() > 0.3) continue;
      const act = Math.random() < 0.25 ? 'blink' : names[Math.floor(Math.random() * names.length)];
      perform(b, act, ANTICS[act]);
    }
  }, 900);

  // Paper bits and flying point numbers, thrown from `from` and kept inside `root`.
  function confetti(root, from, label, big) {
    if (calm.matches || document.hidden) return;
    const box = root.getBoundingClientRect(), at = (from || root).getBoundingClientRect();
    const top = Math.max(0, box.top), w = box.width, h = Math.min(innerHeight, box.bottom) - top;
    if (w < 1 || h < 1) return;
    const c = document.createElement('canvas'), k = Math.min(2, devicePixelRatio || 1);
    c.width = w * k; c.height = h * k;
    c.style.cssText = `position:fixed;left:${box.left}px;top:${top}px;width:${w}px;height:${h}px;pointer-events:none;z-index:20`;
    document.body.append(c);
    const x = c.getContext('2d'), rnd = (a, b) => a + Math.random() * (b - a);
    const ox = at.left + at.width / 2 - box.left, oy = Math.min(h, Math.max(0, at.top + at.height / 2 - top));
    const colors = ['#e2321f', '#2450e6', '#20123a', '#ffffff', '#ff8ac2', '#0c8f6b'];
    const count = big ? 110 : 26, labels = big ? 12 : 4;
    const bits = Array.from({ length: count }, (_, i) => ({
      x: ox + rnd(-20, 20), y: oy, vx: rnd(-1, 1) * (big ? 520 : 260), vy: -rnd(200, big ? 900 : 520),
      a: rnd(0, 6), va: i < labels ? rnd(-1.5, 1.5) : rnd(-9, 9), s: i < labels ? rnd(26, big ? 54 : 32) * Math.min(1, 4 / label.length) : rnd(7, 14),
      text: i < labels ? label : '', color: i < labels ? ['#e2321f', '#2450e6', '#20123a'][i % 3] : colors[i % colors.length],
    }));
    let last = performance.now(), age = 0;
    (function frame(now) {
      const dt = Math.min(0.04, Math.max(0, now - last) / 1000);
      last = now; age += dt;
      x.setTransform(k, 0, 0, k, 0, 0);
      x.clearRect(0, 0, w, h);
      x.globalAlpha = Math.min(1, Math.max(0, 3.2 - age));
      x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
      for (const b of bits) {
        b.vy += 900 * dt; b.vx *= 1 - 0.9 * dt; b.vy *= 1 - 0.7 * dt;
        b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.va * dt;
        x.save();
        x.translate(b.x, b.y);
        x.rotate(b.text ? Math.sin(b.a) * 0.4 : b.a);
        x.fillStyle = b.color;
        if (b.text) {
          x.font = `${b.s}px "Bagel Fat One","Arial Black",sans-serif`;
          x.strokeStyle = '#fff'; x.lineWidth = 6;
          x.strokeText(b.text, 0, 0); x.fillText(b.text, 0, 0);
        } else x.fillRect(-b.s / 2, -b.s / 4, b.s, b.s / 2);
        x.restore();
      }
      if (age < 3.2 && c.isConnected) requestAnimationFrame(frame); else c.remove();
    })(last);
  }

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
    const PLUMAGE = ['#ff8ac2', '#0c8f6b', '#8b4a1f', '#ffffff', '#20123a', '#ff7a1a', '#7fc7ff', '#b5179e', '#5b6b00', '#c9b28a'];
    const perch = () => {
      const h = v.phase === 'reveal' ? v.history.at(-1) : null, rest = v.players.filter((p) => !v.mains.includes(p.id));
      return `<ul class="perch" aria-label="Scores">${v.players.map((p) => {
        const main = v.mains.indexOf(p.id);
        const color = main === 0 ? 'var(--red)' : main === 1 ? 'var(--blue)' : PLUMAGE[rest.indexOf(p) % PLUMAGE.length];
        const won = h && (h.calls.some((c) => c.id === p.id && c.pts) || (h.match && main >= 0));
        return `<li style="--c:${color}"><div class="chick bird"${mood(won ? 'cheer' : p.online ? '' : 'sleep')}>${p.id === v.judge ? WIG : TUFT}${WINGS}${FACE}</div>
          <span>${esc(name(p.id))}</span><b data-k="${p.score}">${p.score}</b></li>`;
      }).join('')}</ul>`;
    };
    const judgeCard = (id) => id === v.you ? `<section class="judge"><div class="chick bird">${WIG}${WINGS}${FACE}</div>
        <div><h2>You are the judge</h2><p>${v.canCount ? 'Did they basically say the same thing?' : 'You still bet. If they say nearly the same thing, you decide if it counts.'}</p></div>
        ${v.canCount ? '<button class="btn" data-do="act" data-type="count">Close enough!</button>' : ''}</section>`
      : v.canCount ? '<button class="btn light" data-do="act" data-type="count">Close enough, count it</button>' : '';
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
      const head = !r ? 'First up' : r.matched ? `${esc(shout(h.words[0]))} ${esc(list(v.mains.map(P)))} get ${pts(r.points)} each`
        : `Out of tries. No points for ${esc(list(v.mains.map(P)))}`;
      const waiting = v.next.filter((id) => !v.ready.includes(id));
      const st = (id) => v.ready.includes(id) ? 'Ready' : 'Not ready yet';
      return `${top(v.round ? `After round ${v.round}` : `First to ${v.settings.target}`)}
        <h1 class="title">${r || !v.round ? head : 'Next round'}</h1>
        ${v.tiebreak ? `<p class="sub">It’s a tie at the top, so play on until someone leads.</p>` : r ? '<p class="sub">Next up:</p>' : ''}
        <div class="duo">${bubble('a', '', name(a), st(a), v.ready.includes(a) ? 'excited' : 'sleep')}${bubble('b', '', name(b), st(b), v.ready.includes(b) ? 'excited' : 'sleep')}</div>
        ${mine && !v.ready.includes(v.you) ? '<button class="btn" data-do="act" data-type="ready">I’m ready</button>'
          : `<p class="sub center">${mine ? '' : 'You’re betting from the side. '}Waiting for ${esc(list(waiting.map(P)))}.</p>`}
        ${v.nextJudge === v.you ? judgeCard(v.nextJudge) : v.nextJudge ? `<p class="center"><b>${esc(P(v.nextJudge))}</b> is the judge.</p>` : ''}
        ${v.round ? board() : perch()}`;
    }

    const calls = (h) => h.calls.length ? `<ul class="calls">${h.calls.map((c) =>
      `<li data-call="${c.id}" class="${c.pts ? 'hit' : ''}"><b>${esc(name(c.id))}</b> bet “${esc(c.word)}”${c.pts ? ` <b>+${c.pts}</b>` : ''}</li>`).join('')}</ul>` : '';
    const past = (skipLast) => {
      const hs = v.history.slice(0, skipLast ? -1 : undefined).reverse();
      return hs.length ? `<ol class="past" aria-label="Words so far">${hs.map((h) => `<li><span>${h.n}</span><div>${esc(h.words[0])}</div><div>${esc(h.words[1])}</div></li>`).join('')}</ol>` : '';
    };
    const pips = (n) => `<div class="pips" aria-hidden="true">${Array.from({ length: v.settings.tries }, (_, i) => `<i class="${i + 1 < n ? 'used' : i + 1 === n ? 'now' : ''}"></i>`).join('')}</div>`;

    function revealScreen() {
      const h = v.history.at(-1), [a, b] = v.mains;
      const win = v.settings.tries - h.n + 1, last = h.n >= v.settings.tries;
      return `${top(`Round ${v.round}, try ${h.n} of ${v.settings.tries}`)}${pips(h.n)}
        ${h.match ? `<div class="one" data-k="m${h.n}">${pairBird(wave(shout(h.words[0])))}
            <p class="sub center">${h.judge ? `${h.judge === v.you ? 'You' : esc(P(h.judge))} ruled it close enough. ` : ''}${esc(list([a, b].map(P)))} get ${pts(win)} each.</p></div>`
          : `<div class="duo pop" data-k="r${h.n}">${bubble('a', h.words[0], name(a))}${bubble('b', h.words[1], name(b))}</div>
            <p class="sub center">${last ? v.judge ? 'That was the last try. Judge, any mercy?' : 'That was the last try.' : 'Not the same. Now find the word between them.'}</p>`}
        ${calls(h)}${h.match ? '' : judgeCard(v.judge)}${past(!h.judge)}${perch()}`;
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
        <div class="duo" data-k="t${v.round}-${v.n}">${bubble('a', last?.words[0], name(a), st(a), v.locked.includes(a) ? 'smug' : '')}${bubble('b', last?.words[1], name(b), st(b), v.locked.includes(b) ? 'smug' : '')}</div>
        ${lastcall ? `<p class="center sub">Words are locked. Bets close in <span class="clock" data-clock></span></p>` : ''}
        <section class="say">${box}</section>
        ${sides ? `<p class="note">${bets} of ${sides} side ${sides === 1 ? 'bet' : 'bets'} in.</p>` : ''}
        ${judgeCard(v.judge)}${past()}${perch()}`;
    }

    function overScreen() {
      const duo = v.players.length === 2;
      const none = !v.winners.length;
      const head = none ? 'Nobody scored. The birds win.' : v.winners.length > 1 && !duo ? `${esc(list(v.winners.map(P)))} tie!` : v.ended && duo ? `You two got ${pts(v.players[0].score)}!` : duo ? `You two did it in ${v.round} ${v.round === 1 ? 'round' : 'rounds'}!`
        : v.winners.includes(v.you) ? 'You win!' : `${esc(list(v.winners.map(P)))} wins!`;
      const best = v.winners.map(P)[0] || '';
      return `${top('Game over')}<div class="one">${pairBird(word(none ? 'Squawk' : duo ? 'Same!' : v.winners.length > 1 ? 'Tie!' : best))}</div>
        <h1 class="title center">${head}</h1>${board()}
        ${v.host ? '<button class="btn" data-do="act" data-type="again">Play again</button><a class="btn light center" href="/" data-new>Set up a new game</a>' : `<p class="sub center">${esc(P(v.hostId))} can start another game.</p>`}`;
    }

    function menuSheet() {
      const s = v.settings;
      return `<div class="sheet" data-k="menu"><header class="top"><p>${v.host ? 'Host menu' : 'Rules'}</p><button class="mini" data-do="menu">Close</button></header>
        ${v.host ? `<section class="card"><h2>Players</h2>${seats()}
          ${v.players.length < Engine.MAX_PLAYERS ? `<form class="row" data-add><input class="field" id="add-${v.you}" name="name" maxlength="16" autocomplete="off" aria-label="New player" placeholder="Someone new"><button class="mini">Add</button></form>` : ''}
          ${error ? `<p class="err" role="alert">${esc(error)}</p>` : ''}</section>
          ${!['lobby', 'over'].includes(v.phase) ? `<button class="btn light" data-do="skip">${sure === 'skip' ? 'Really skip? Tap again' : 'Skip to a new pair'}</button>
            <button class="btn light" data-do="end">${sure === 'end' ? 'Really end it? Tap again' : 'End game'}</button>` : ''}` : ''}
        <section class="card"><h2>How it works</h2><p>Two players each lock in a word, then both are shown. Using those two words, they try to say the same thing next. They have ${s.tries} tries.</p>
          <p>A match on the first try pays both ${pts(s.tries)}, and one less each try after that.</p>
          <p>Side players bet on every try: ${pts(s.sidePts)} for calling a word either player says, ${pts(s.matchPts)} for calling the word they match on.</p>
          <p>One side player is the judge each round. They bet too, and they decide if two different answers are close enough to count.</p>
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
      if (what === 'skip' || what === 'end') { if (was === what) { menu = false; openQr = null; return run({ type: what }); } sure = what; }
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

    // Every phone shows the same reactions, picked from the round and try.
    function react() {
      const h = v.history.at(-1), on = key;
      const later = (ms, fn) => setTimeout(() => { if (key === on && !menu) fn(); }, ms);
      if (v.phase === 'reveal' && h.match) later(350, () => confetti(root, root.querySelector('.one .bub'), `+${v.settings.tries - h.n + 1}`, true));
      if (v.phase === 'reveal' && !h.match) later(1000, () => {
        const kinds = ['laugh', 'facepalm', 'shock', 'roll', 'shrug'], x = v.round * 7 + h.n * 3;
        const [a, b] = root.querySelectorAll('.duo .bird');
        perform(a, kinds[x % 5], 3600);
        perform(b, kinds[(x + 1 + (x % 4)) % 5], 3600);
      });
      if (v.phase === 'reveal') h.calls.forEach((c, i) => {
        if (c.pts) later(1200 + i * 250, () => confetti(root, root.querySelector(`[data-call="${c.id}"]`), `+${c.pts}`, c.id === v.you));
      });
      if (v.phase === 'over' && v.winners.length) for (const ms of [300, 1500, 2700]) later(ms, () => confetti(root, root.querySelector('.one .bub'), 'WINNER', true));
    }

    draw();
    return {
      update(view) {
        lost = '';
        v = view;
        until = view.msLeft == null ? null : performance.now() + view.msLeft;
        const k = `${v.phase === 'lastcall' ? 'typing' : v.phase}|${v.round}|${v.n}|${!!v.history.at(-1)?.match}`;
        const fresh = k !== key;
        // Who joined last decides whose code the lobby shows, unless the host picked one.
        if (v.phase === 'lobby' && openQr && v.players.find((p) => p.id === openQr)?.joined) openQr = null;
        if (fresh) { key = k; editing = false; if (!menu) error = ''; }
        draw();
        if (fresh && !menu) react();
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
