// Game rules. No network or DOM here: the server runs this, and so does the in-browser demo.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Engine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const NAME = 'Bird Is the Word'; // working title: change it here
  const DEFAULTS = { tries: 10, target: 30, compounds: false, sidePts: 1, matchPts: 3 };
  const LIMITS = { tries: [3, 20], target: [5, 200], sidePts: [0, 10], matchPts: [0, 10] };
  const MAX_PLAYERS = 12;
  const LAST_CALL_MS = 10000; // side players' final window once both words are locked
  const REVEAL_MS = 6000;
  const RULING_MS = 12000; // longer after a missed last try, so the judge can still save it

  class GameError extends Error {}
  const fail = (msg) => { throw new GameError(msg); };

  // ---------- words ----------
  const norm = (w) => String(w).normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  const tokens = (w) => String(w).split(/[\s\-_/]+/).map(norm).filter(Boolean);
  const plurals = (w) => [w + 's', w + 'es', w.replace(/y$/, 'ies')];
  // Case, accents, spacing, punctuation and simple plurals don't count as a difference.
  const same = (a, b) => {
    a = norm(a); b = norm(b);
    return a === b || plurals(a).includes(b) || plurals(b).includes(a);
  };

  function checkWord(raw, said, compounds) {
    if (typeof raw !== 'string') fail('Type a word first.');
    const word = raw.trim().replace(/\s+/g, ' ');
    if (!norm(word)) fail('Type a word first.');
    if (word.length > 30) fail('Keep it under 30 letters.');
    if (tokens(word).length > 3) fail('One thing, not a sentence.');
    const dup = said.find((s) => same(s, word));
    if (dup) fail(`“${dup}” was already said this round.`);
    if (!compounds) {
      const parts = tokens(word);
      const reused = parts.length > 1 && said.find((s) => parts.some((p) => same(p, s)));
      const glued = said.some((a) => said.some((b) => a !== b && same(norm(a) + norm(b), word)));
      if (reused || glued) fail('No combining words that were already said.');
    }
    return word;
  }

  // ---------- setup ----------
  function cleanSettings(input) {
    const s = { ...DEFAULTS };
    for (const k in LIMITS) {
      if (input?.[k] === undefined) continue;
      const n = Number(input[k]), [lo, hi] = LIMITS[k];
      if (!Number.isInteger(n) || n < lo || n > hi) fail(`That rule needs a whole number from ${lo} to ${hi}.`);
      s[k] = n;
    }
    s.compounds = input?.compounds === true;
    return s;
  }

  function cleanName(raw, others) {
    const name = typeof raw === 'string' ? raw.trim().replace(/\s+/g, ' ') : '';
    if (!name) fail('Every player needs a name.');
    if (name.length > 16) fail('Keep names to 16 letters.');
    if (others.some((o) => o.toLowerCase() === name.toLowerCase())) fail(`Two players are called ${name}.`);
    return name;
  }

  const newPlayer = (g, name, token) => ({
    id: 'p' + (++g.nextId), token, name, score: 0, played: 0, judged: 0, joined: false, online: false,
  });

  function create({ names, settings }, env) {
    if (!Array.isArray(names) || names.length < 2) fail('You need at least two players.');
    if (names.length > MAX_PLAYERS) fail(`Up to ${MAX_PLAYERS} players.`);
    const g = {
      settings: cleanSettings(settings), players: [], nextId: 0, pairs: {},
      phase: 'lobby', round: 0, mains: [], ready: [], words: {}, history: [],
      result: null, deadline: null, winners: null, tiebreak: false,
    };
    for (const n of names) {
      const name = cleanName(n, g.players.map((p) => p.name));
      g.players.push(newPlayer(g, name, env.token()));
    }
    g.host = g.players[0].id;
    return g;
  }

  // ---------- rounds ----------
  const byId = (g, id) => g.players.find((p) => p.id === id);
  const sides = (g) => g.players.filter((p) => !g.mains.includes(p.id));
  const said = (g) => g.history.flatMap((h) => h.words);
  const tryNo = (g) => g.history.length + 1;
  const worth = (g, n) => g.settings.tries - n + 1;
  const pairKey = (a, b) => [a, b].sort().join('+');

  function leaders(g) {
    const top = Math.max(...g.players.map((p) => p.score));
    return g.players.filter((p) => p.score === top);
  }

  // Fewest turns first, then the pair that has met least, then chance.
  // In a tiebreak the tied leaders are kept apart so that somebody can pull ahead.
  function pickPair(g, env) {
    const lead = leaders(g);
    let best = null;
    g.players.forEach((a, i) => g.players.slice(i + 1).forEach((b) => {
      const clash = g.tiebreak && g.players.length > 2 && lead.length < g.players.length
        && lead.includes(a) && lead.includes(b) ? 1 : 0;
      const rank = [clash, a.played + b.played, Math.max(a.played, b.played),
        g.pairs[pairKey(a.id, b.id)] || 0, env.random()];
      const diff = best ? rank.map((r, k) => r - best.rank[k]).find((d) => d !== 0) : -1;
      if (diff < 0) best = { rank, pair: [a, b] };
    }));
    const [a, b] = best.pair;
    a.played++; b.played++;
    const k = pairKey(a.id, b.id);
    g.pairs[k] = (g.pairs[k] || 0) + 1;
    g.next = env.random() < 0.5 ? [a.id, b.id] : [b.id, a.id];
    g.ready = [];
    g.nextJudge = pickJudge(g, g.next, env);
  }

  // Whoever has judged least. The judge still bets. Two-player games have no judge, so the host rules.
  function pickJudge(g, pair, env) {
    const free = g.players.filter((p) => !pair.includes(p.id));
    if (!free.length) return null;
    const least = Math.min(...free.map((p) => p.judged || 0));
    const pool = free.filter((p) => (p.judged || 0) === least);
    const judge = pool[Math.floor(env.random() * pool.length)];
    judge.judged = least + 1;
    return judge.id;
  }

  function toBreak(g, env, result) {
    g.phase = 'break';
    g.result = result;
    g.deadline = null;
    g.words = {};
    pickPair(g, env);
  }

  function startRound(g) {
    g.round++;
    g.mains = g.next;
    g.judge = g.nextJudge;
    g.next = g.nextJudge = null;
    g.ready = [];
    g.history = [];
    g.result = null;
    startTry(g);
  }

  function startTry(g) {
    g.phase = 'typing';
    g.words = {};
    g.deadline = null;
  }

  function scoreCalls(g, h) {
    for (const c of h.calls) {
      const hit = h.words.some((w) => same(w, c.word));
      const pts = !hit ? 0 : h.match ? g.settings.matchPts : g.settings.sidePts;
      const p = byId(g, c.id);
      if (p) p.score += pts - c.pts;
      c.pts = pts;
    }
  }

  function reveal(g, env, now) {
    const [a, b] = g.mains;
    const h = {
      n: tryNo(g), words: [g.words[a], g.words[b]], match: same(g.words[a], g.words[b]),
      calls: sides(g).filter((p) => g.words[p.id]).map((p) => ({ id: p.id, word: g.words[p.id], pts: 0 })),
    };
    g.history.push(h);
    scoreCalls(g, h);
    g.words = {};
    g.phase = 'reveal';
    g.deadline = now + (!h.match && h.n >= g.settings.tries ? RULING_MS : REVEAL_MS);
  }

  function endRound(g, env) {
    const h = g.history[g.history.length - 1];
    const points = h.match ? worth(g, h.n) : 0;
    for (const id of g.mains) byId(g, id).score += points;
    const top = leaders(g);
    const reached = top[0].score >= g.settings.target;
    const duo = g.players.length === 2;
    const result = { matched: h.match, points };
    if (reached && (top.length === 1 || duo)) {
      g.phase = 'over';
      g.winners = top.map((p) => p.id);
      g.result = result;
      g.deadline = null;
      return;
    }
    g.tiebreak = reached;
    toBreak(g, env, result);
  }

  function maybeReveal(g, env, now) {
    if (g.phase !== 'typing' && g.phase !== 'lastcall') return;
    if (!g.mains.every((id) => g.words[id])) return;
    const waiting = sides(g).some((p) => p.online && !g.words[p.id]);
    if (!waiting) reveal(g, env, now);
    else if (g.phase === 'typing') { g.phase = 'lastcall'; g.deadline = now + LAST_CALL_MS; }
  }

  function tick(g, env, now) {
    if (g.deadline === null || now < g.deadline) return false;
    if (g.phase === 'lastcall') reveal(g, env, now);
    else if (g.phase === 'reveal') {
      const h = g.history[g.history.length - 1];
      if (h.match || h.n >= g.settings.tries) endRound(g, env);
      else startTry(g);
    }
    return true;
  }

  // ---------- what players can do ----------
  const canCount = (g) => ['reveal', 'typing', 'lastcall'].includes(g.phase)
    && g.history.length > 0 && !g.history[g.history.length - 1].match;

  const ruler = (g) => g.judge || g.host;

  const hostActions = {
    start(g, _a, env) {
      if (g.phase !== 'lobby') return;
      const here = g.players.filter((p) => p.joined);
      if (here.length < 2) fail('Wait for one more player.');
      g.players = here;
      toBreak(g, env, null);
    },
    skip(g, _a, env) {
      if (g.phase === 'lobby' || g.phase === 'over') fail('There is no round to skip.');
      toBreak(g, env, null);
    },
    // Stop early: whoever is ahead wins, and nobody does if there are no points yet.
    end(g) {
      if (g.phase === 'lobby' || g.phase === 'over') fail('There is no game to end.');
      const top = leaders(g);
      Object.assign(g, {
        phase: 'over', winners: top[0].score ? top.map((p) => p.id) : [], ended: true,
        result: null, deadline: null, words: {}, next: null, nextJudge: null, ready: [], tiebreak: false,
      });
    },
    add(g, a, env) {
      if (g.players.length >= MAX_PLAYERS) fail(`Up to ${MAX_PLAYERS} players.`);
      const p = newPlayer(g, cleanName(a.name, g.players.map((x) => x.name)), env.token());
      p.played = Math.min(...g.players.map((x) => x.played));
      p.judged = Math.min(...g.players.map((x) => x.judged || 0));
      g.players.push(p);
    },
    remove(g, a, env, now) {
      const p = byId(g, a.id);
      if (!p) return;
      if (p.id === g.host) fail('The host can’t be removed.');
      if (g.players.length <= 2) fail('You need at least two players.');
      g.players = g.players.filter((x) => x !== p);
      delete g.words[p.id];
      if (g.judge === p.id) g.judge = pickJudge(g, g.mains, env);
      if (g.nextJudge === p.id) g.nextJudge = pickJudge(g, g.next, env);
      if (g.phase === 'lobby') maybeBegin(g, env);
      else if (g.phase === 'over') g.winners = g.winners.filter((id) => id !== p.id);
      else if (g.phase === 'break') { if (g.next.includes(p.id)) pickPair(g, env); g.mains = g.mains.filter((id) => id !== p.id); }
      else if (g.mains.includes(p.id)) toBreak(g, env, null);
      else maybeReveal(g, env, now);
    },
    again(g, _a, env) {
      if (g.phase !== 'over') return;
      for (const p of g.players) { p.score = 0; p.played = 0; p.judged = 0; }
      Object.assign(g, { round: 0, pairs: {}, mains: [], judge: null, history: [], winners: null, tiebreak: false, ended: false });
      toBreak(g, env, null);
    },
  };

  const playerActions = {
    // Close enough: the pair meant the same thing but said it differently (grey / gray).
    count(g, me, _a, env, now) {
      if (me.id !== ruler(g)) fail('Only the judge can do that.');
      if (!canCount(g)) fail('There is nothing to count right now.');
      const h = g.history[g.history.length - 1];
      h.match = true;
      h.judge = me.id;
      scoreCalls(g, h);
      g.words = {};
      g.phase = 'reveal';
      g.deadline = now + REVEAL_MS;
    },
    ready(g, me, _a) {
      if (g.phase !== 'break' || !g.next.includes(me.id)) return;
      if (!g.ready.includes(me.id)) g.ready.push(me.id);
      if (g.ready.length === 2) startRound(g);
    },
    say(g, me, a, env, now) {
      const main = g.mains.includes(me.id);
      if (g.phase !== 'typing' && !(g.phase === 'lastcall' && !main)) fail('Too late, the words are locked.');
      // A late tap must not land in the next try.
      if (a.round !== g.round || a.n !== tryNo(g)) fail('That try is over.');
      g.words[me.id] = checkWord(a.word, said(g), g.settings.compounds);
      maybeReveal(g, env, now);
    },
  };

  function act(g, playerId, a, env, now) {
    const me = byId(g, playerId);
    if (!me) fail('You are not in this game.');
    tick(g, env, now);
    if (Object.hasOwn(hostActions, a?.type)) {
      if (me.id !== g.host) fail('Only the host can do that.');
      hostActions[a.type](g, a, env, now);
    } else if (Object.hasOwn(playerActions, a?.type)) {
      playerActions[a.type](g, me, a, env, now);
    } else fail('Unknown action.');
  }

  function maybeBegin(g, env) {
    if (g.phase === 'lobby' && g.players.length >= 2 && g.players.every((p) => p.joined)) toBreak(g, env, null);
  }

  function setOnline(g, playerId, online, env, now) {
    const p = byId(g, playerId);
    if (!p) return;
    p.online = online;
    if (online) p.joined = true;
    maybeBegin(g, env);
    maybeReveal(g, env, now);
  }

  // ---------- what one player is allowed to see ----------
  function viewFor(g, playerId, now) {
    const me = byId(g, playerId);
    if (!me) return null;
    const host = me.id === g.host;
    return {
      you: me.id, host, hostId: g.host, settings: g.settings, phase: g.phase, round: g.round,
      players: g.players.map((p) => ({
        id: p.id, name: p.name, score: p.score, joined: p.joined, online: p.online,
        ...(host ? { token: p.token } : {}),
      })),
      n: tryNo(g), worth: worth(g, tryNo(g)),
      mains: g.mains, next: g.next || null, ready: g.ready,
      locked: Object.keys(g.words), yourWord: g.words[me.id] || null,
      history: g.history, result: g.result, winners: g.winners, tiebreak: g.tiebreak, ended: !!g.ended,
      judge: g.judge || null, nextJudge: g.nextJudge || null,
      canCount: me.id === ruler(g) && canCount(g),
      msLeft: g.deadline === null ? null : Math.max(0, g.deadline - now),
    };
  }

  return { NAME, create, act, tick, setOnline, viewFor, same, checkWord, GameError, DEFAULTS, LIMITS, MAX_PLAYERS };
});
