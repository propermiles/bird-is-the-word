// The front page: dresses the birds and plays the sample round.
(() => {
  const $ = (id) => document.getElementById(id);
  const PLUMAGE = ['#ff8ac2', '#0c8f6b', '#e2321f', '#2450e6', '#8b4a1f', '#ffffff', '#b5179e'];
  $('flock').innerHTML = PLUMAGE.map((c) => `<div class="chick bird" data-bird style="--c:${c}"></div>`).join('');
  document.querySelectorAll('[data-bird]').forEach((b) => UI.dress(b, b.dataset.bird === 'wig'));

  const { tries } = Engine.DEFAULTS;
  $('ladder').innerHTML = Array.from({ length: tries }, (_, i) =>
    `<li style="--p:${(tries - i) / tries * 10}"${i === 2 ? ' class="now"' : ''}>${tries - i}</li>`).join('');

  const q = qrcode(0, 'M');
  q.addData(location.origin); q.make();
  $('code').innerHTML = q.createSvgTag({ cellSize: 6, margin: 18, scalable: true });

  // The sample round plays once, then waits to be asked.
  const ROUND = [
    ['apple', 'beach', 'Try 1: apple and beach. Not the same!'],
    ['lunch', 'sand', 'Try 2: lunch and sand. Ooh, closer.'],
    ['sandwich', 'sandwich', 'SANDWICH IS THE WORD!'],
  ];
  const birds = [$('hero-a'), $('hero-b')];
  function show(n) {
    const last = n === ROUND.length - 1;
    birds.forEach((b, i) => {
      const w = b.querySelector('.word');
      w.textContent = ROUND[n][i];
      w.style.setProperty('--len', Math.max(5, ROUND[n][i].length));
      if (last) b.dataset.m = 'cheer'; else delete b.dataset.m;
    });
    $('hero-say').textContent = ROUND[n][2];
    $('hero-again').hidden = !last;
    if (last) UI.confetti($('top'), $('hero-say'), '+8', true);
    else setTimeout(show, 3200, n + 1);
  }
  $('hero-again').onclick = () => show(0);
  if (!matchMedia('(prefers-reduced-motion:reduce)').matches) show(0);

  $('rule').onclick = () => {
    $('ruling').textContent = 'COUCH IS THE WORD!';
    const judge = document.querySelector('.court .bird');
    judge.dataset.m = 'cheer';
    setTimeout(() => { delete judge.dataset.m; }, 3000);
    UI.confetti($('judge'), $('rule'), 'COUNTS', true);
  };
})();
