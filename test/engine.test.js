const test = require('node:test');
const assert = require('node:assert');
const E = require('../public/engine.js');

let t = 0;
const env = { random: Math.random, token: () => 'tok' + (++t) };
const bad = (fn, re) => assert.throws(fn, (e) => e instanceof E.GameError && re.test(e.message));

function setup(n = 4, settings = {}) {
  const g = E.create({ names: ['Ana', 'Ben', 'Cleo', 'Dev', 'Eve'].slice(0, n), settings }, env);
  for (const p of g.players) E.setOnline(g, p.id, true, env, 0);
  return g;
}
const go = (g, now = 0) => { for (const id of [...g.next]) E.act(g, id, { type: 'ready' }, env, now); };
const say = (g, id, word, now = 0) => E.act(g, id, { type: 'say', word, round: g.round, n: g.history.length + 1 }, env, now);
const sides = (g) => g.players.filter((p) => !g.mains.includes(p.id)).map((p) => p.id);
const score = (g, id) => g.players.find((p) => p.id === id).score;
function both(g, a, b, bets = [], now = 0) {
  say(g, g.mains[0], a, now); say(g, g.mains[1], b, now);
  sides(g).forEach((id, i) => say(g, id, bets[i] || 'zebra', now));
}
const next = (g) => E.tick(g, env, g.deadline);

test('same word ignores case, spaces, accents and plurals', () => {
  for (const [a, b] of [['Apple', 'apple '], ['ice cream', 'icecream'], ['café', 'Cafe'], ['dogs', 'dog'], ['boxes', 'box'], ['berry', 'berries'], ['horse', 'horses']]) assert.ok(E.same(a, b), a + b);
  for (const [a, b] of [['apple', 'pear'], ['glass', 'gla'], ['car', 'care']]) assert.ok(!E.same(a, b), a + b);
});

test('repeats and compounds', () => {
  const said = ['apple', 'sauce'];
  bad(() => E.checkWord('Apples', said, true), /already said/);
  for (const w of ['apple sauce', 'applesauce', 'sauceapple', 'apple-pie']) bad(() => E.checkWord(w, said, false), /combining/);
  assert.equal(E.checkWord('applesauce', said, true), 'applesauce');
  assert.equal(E.checkWord('ice cream', said, false), 'ice cream');
  assert.equal(E.checkWord('carpet', ['car', 'dog'], false), 'carpet');
  bad(() => E.checkWord('  ', said, false), /Type a word/);
  bad(() => E.checkWord('one two three four', said, false), /sentence/);
});

test('starts when everyone has joined, and only the pair can ready up', () => {
  const g = E.create({ names: ['A', 'B', 'C'] }, env);
  E.setOnline(g, 'p1', true, env, 0); E.setOnline(g, 'p2', true, env, 0);
  assert.equal(g.phase, 'lobby');
  E.setOnline(g, 'p3', true, env, 0);
  assert.equal(g.phase, 'break');
  const side = g.players.find((p) => !g.next.includes(p.id));
  E.act(g, side.id, { type: 'ready' }, env, 0);
  assert.equal(g.ready.length, 0);
  go(g);
  assert.equal(g.phase, 'typing');
});

test('match pays by try; side bets pay', () => {
  const g = setup(); go(g);
  const [a, b] = g.mains, [s1, s2] = sides(g);
  both(g, 'apple', 'sauce', ['apple', 'moon']);
  assert.equal(g.phase, 'reveal');
  assert.equal(score(g, s1), 1); assert.equal(score(g, s2), 0);
  next(g);
  both(g, 'jar', 'jars', ['jar', 'pie']);
  assert.ok(g.history.at(-1).match);
  next(g);
  assert.equal(g.phase, 'break');
  assert.deepEqual([a, b, s1, s2].map((x) => score(g, x)), [9, 9, 4, 0]);
});

test('hidden words never reach other players before the reveal', () => {
  const g = setup(); go(g);
  say(g, g.mains[0], 'secretword'); say(g, sides(g)[0], 'secretbet');
  for (const p of g.players) {
    const s = JSON.stringify(E.viewFor(g, p.id, 0));
    assert.equal(s.includes('secretword'), p.id === g.mains[0]);
    assert.equal(s.includes('secretbet'), p.id === sides(g)[0]);
    if (p.id !== g.host) assert.ok(!s.includes('tok'), 'only the host sees links');
  }
});

test('last call: mains locked, sides may still bet, then time runs out', () => {
  const g = setup(); go(g);
  say(g, g.mains[0], 'apple'); say(g, g.mains[1], 'sauce');
  assert.equal(g.phase, 'lastcall');
  bad(() => say(g, g.mains[0], 'other'), /locked/);
  say(g, sides(g)[0], 'apple', 5000);
  E.tick(g, env, 9999); assert.equal(g.phase, 'lastcall');
  E.tick(g, env, 10000); assert.equal(g.phase, 'reveal');
  assert.equal(g.history[0].calls.length, 1);
});

test('a late word cannot land in the next try', () => {
  const g = setup(2); go(g);
  both(g, 'apple', 'sauce'); next(g);
  bad(() => E.act(g, g.mains[0], { type: 'say', word: 'x', round: 1, n: 1 }, env, 0), /over/);
});

test('out of tries pays nothing', () => {
  const g = setup(3, { tries: 3 }); go(g);
  const m = [...g.mains];
  for (const [a, b] of [['a1', 'b1'], ['a2', 'b2'], ['a3', 'b3']]) { both(g, a, b); next(g); }
  assert.equal(g.phase, 'break');
  assert.equal(g.result.matched, false);
  assert.equal(score(g, m[0]), 0);
});

test('the judge can count a near match, and side bets are topped up once', () => {
  const g = setup(); go(g);
  const [s1] = sides(g), m = [...g.mains];
  both(g, 'grey', 'gray', ['gray']);
  assert.equal(score(g, s1), 1);
  next(g); say(g, m[0], 'stone');
  for (const id of g.players.map((p) => p.id)) if (id !== g.judge) bad(() => E.act(g, id, { type: 'count' }, env, 100), /Only the judge/);
  E.act(g, g.judge, { type: 'count' }, env, 100);
  assert.equal(score(g, s1), 3);
  bad(() => E.act(g, g.judge, { type: 'count' }, env, 100), /nothing/);
  next(g);
  assert.equal(score(g, m[0]), 10);
});

test('host actions are host only', () => {
  const g = setup(); go(g);
  for (const type of ['skip', 'remove', 'add', 'again']) bad(() => E.act(g, 'p2', { type }, env, 0), /Only the host/);
  bad(() => E.act(g, 'p1', { type: 'constructor' }, env, 0), /Unknown/);
});

test('removing a current player ends the round; removing a side player keeps it', () => {
  const g = setup(5); go(g);
  const side = sides(g).find((id) => id !== g.host);
  E.act(g, g.host, { type: 'remove', id: side }, env, 0);
  assert.equal(g.phase, 'typing');
  const main = g.mains.find((id) => id !== g.host);
  E.act(g, g.host, { type: 'remove', id: main }, env, 0);
  assert.equal(g.phase, 'break');
  assert.ok(!g.next.includes(main));
});

test('turns are shared evenly and whole games finish with one winner', () => {
  for (let run = 0; run < 400; run++) {
    const n = 2 + (run % 4);
    const g = setup(n);
    let rounds = 0;
    while (g.phase !== 'over') {
      assert.ok(++rounds < 500, 'game never ends');
      go(g);
      while (g.phase === 'typing') {
        const k = g.history.length, hit = Math.random() < 0.25;
        both(g, 'w' + k + 'a', hit ? 'w' + k + 'a' : 'w' + k + 'b', sides(g).map(() => Math.random() < 0.15 ? 'w' + k + 'a' : 'q' + k));
        next(g);
      }
      if (!g.tiebreak && g.phase === 'break') { const p = g.players.map((x) => x.played); assert.ok(Math.max(...p) - Math.min(...p) <= 2); }
    }
    assert.equal(g.winners.length, n === 2 ? 2 : 1);
    assert.ok(Math.max(...g.players.map((p) => p.score)) >= 30);
    E.act(g, g.host, { type: 'again' }, env, 0);
    assert.equal(g.phase, 'break');
  }
});

test('judge is a side player, rotates, and survives removal', () => {
  const g = setup(5);
  for (let i = 0; i < 50; i++) {
    assert.ok(!g.next.includes(g.nextJudge));
    E.act(g, g.host, { type: 'skip' }, env, 0);
  }
  const j = g.players.map((p) => p.judged);
  assert.ok(Math.max(...j) - Math.min(...j) <= 3, j.join());
  while (g.nextJudge === g.host) E.act(g, g.host, { type: 'skip' }, env, 0);
  go(g);
  const old = g.judge;
  E.act(g, g.host, { type: 'remove', id: old }, env, 0);
  assert.ok(g.judge && g.judge !== old && !g.mains.includes(g.judge));
});

test('two players have no judge, so the host rules, even on the last try', () => {
  const g = setup(2, { tries: 3 }); go(g);
  assert.equal(g.judge, null);
  for (const n of [1, 2]) { both(g, 'a' + n, 'b' + n); next(g); }
  both(g, 'grey', 'gray');
  E.tick(g, env, 11999);
  assert.equal(g.phase, 'reveal');
  E.act(g, g.host, { type: 'count' }, env, 11999);
  next(g);
  assert.equal(g.result.points, 1);
});

test('host can end early: the leader wins, ties are shared, no points means no winner', () => {
  let g = setup();
  bad(() => E.act(g, 'p2', { type: 'end' }, env, 0), /Only the host/);
  E.act(g, g.host, { type: 'end' }, env, 0);
  assert.deepEqual([g.phase, g.winners], ['over', []]);
  E.act(g, g.host, { type: 'again' }, env, 0);
  assert.equal(E.viewFor(g, g.host, 0).ended, false);
  go(g); both(g, 'apple', 'sauce', ['apple']);
  const s1 = sides(g)[0];
  E.act(g, g.host, { type: 'end' }, env, 0);
  assert.deepEqual([g.phase, g.winners, g.deadline], ['over', [s1], null]);
  g = setup(); go(g); both(g, 'jar', 'jar'); next(g);
  E.act(g, g.host, { type: 'end' }, env, 0);
  assert.equal(g.winners.length, 2);
});
