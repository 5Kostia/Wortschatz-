(function (root) {
  const INT = [0, 600, 7200, 86400, 259200, 604800, 1209600, 2592000]; // ступени 1–7
  const DAY = 86400, LEARNED = 5;
  const norm = s => s.toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}\s-]/gu, ' ').replace(/\s+/g, ' ').trim();
  function ratio(a, b) {
    const m = a.length, n = b.length; if (!m || !n) return 0;
    let p = Array.from({ length: n + 1 }, (_, j) => j);
    for (let i = 1; i <= m; i++) { const c = [i]; for (let j = 1; j <= n; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = c; }
    return 1 - p[n] / Math.max(m, n);
  }
  function alts(tr) {
    const s = new Set(), np = tr.replace(/\([^)]*\)/g, '');
    for (const x of [tr, np]) { s.add(norm(x)); x.split(/[;,]/).forEach(p => s.add(norm(p))); }
    s.delete(''); return s;
  }
  function checkRu(ans, tr) {
    const A = alts(tr), pieces = new Set([norm(ans), ...ans.split(/[;,]/).map(norm)]); pieces.delete('');
    for (const p of pieces) if (A.has(p)) return [true, ''];
    for (const p of pieces) for (const a of A) if (a.length >= 5 && ratio(p, a) >= 0.86) return [true, 'почти точно, правильно: ' + a];
    return [false, ''];
  }
  const nd = s => s.toLowerCase().trim().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/\s+/g, ' ');
  function checkDe(ans, c) {
    let g = nd(ans).replace(/^sich /, ''), e = nd(c.d).replace(/^sich /, ''), art = null;
    const t = g.split(' ');
    if (c.cat === 'noun' && ['der', 'die', 'das'].includes(t[0])) { art = t[0]; g = t.slice(1).join(' '); }
    const exact = g === e, close = !exact && e.length >= 5 && ratio(g, e) >= 0.9;
    if (!exact && !close) return [false, ''];
    let note = exact ? '' : 'почти точно, правильно: ' + c.d;
    if (c.cat === 'noun') {
      if (!art) note = (note ? note + '; ' : '') + 'не забывай артикль: ' + c.a;
      else if (art !== c.a) return [false, 'слово верное, но артикль ' + c.a + ', а не ' + art];
    }
    return [true, note];
  }
  function checkPrep(ans, c) {
    const t = nd(ans.replace('+', ' ')).split(' ').filter(Boolean);
    if (!t.length || t[0] !== nd(c.pr)) return [false, ''];
    const cs = { akk: 'Akk', akkusativ: 'Akk', dat: 'Dat', dativ: 'Dat' }[t[1]];
    if (cs && cs !== c.c) return [false, 'предлог верный, но падеж ' + c.c];
    return [true, ''];
  }
  const front = c => c.cat === 'noun' ? c.a + ' ' + c.d : c.d;
  const KNOWN = cat => cat === 'art' ? 4 : 5;
  function plan(c, box, st, last) { // -> [тип, направление, запомнить направление]
    if (c.cat === 'art') return ['choice_article', 'de_ru', null];
    let m = st.method; const early = m === 'auto' && box <= 2;
    if (m === 'auto') m = early ? 'choice' : 'type';
    if (c.cat === 'vp') return [m === 'choice' ? 'choice_prep' : 'type_prep', 'de_ru', null];
    let dir, rem;
    if (early) { dir = 'de_ru'; rem = null; }
    else { dir = st.dir === 'alt' ? (last === 'de_ru' ? 'ru_de' : 'de_ru') : st.dir; rem = dir; }
    const type = m === 'choice' ? (dir === 'de_ru' ? 'choice_tr' : 'choice_de') : c.cat === 'phr' ? 'choice_' + (dir === 'de_ru' ? 'tr' : 'de') : (dir === 'de_ru' ? 'type_tr' : 'type_de');
    return [type, dir, rem];
  }
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  function distract(c, pool) {
    let p = pool;
    if (c.cat === 'noun' || c.cat === 'verb') { const s = pool.filter(x => x.l === c.l); if (s.length >= 30) p = s; }
    const ca = alts(c.t), used = new Set(), out = [];
    for (const o of shuffle(p.filter(x => x !== c))) {
      const a = alts(o.t); if ([...a].some(x => ca.has(x) || used.has(x))) continue;
      out.push(o); a.forEach(x => used.add(x)); if (out.length === 3) break;
    }
    return out;
  }
  function options(c, type, pool) { // -> {opts, ok}
    let o, r;
    if (type === 'choice_article') { o = ['der', 'die', 'das']; r = c.a; }
    else if (type === 'choice_prep') {
      r = c.pr + ' + ' + c.c; const oc = c.c === 'Akk' ? 'Dat' : 'Akk';
      const all = [...new Set(pool.map(x => x.pr + ' + ' + x.c))].filter(x => x !== r && x !== c.pr + ' + ' + oc);
      o = [r, c.pr + ' + ' + oc, ...shuffle(all).slice(0, 2)];
    } else if (type === 'choice_tr') { r = c.t; o = [r, ...distract(c, pool).map(x => x.t)]; }
    else { r = front(c); o = [r, ...distract(c, pool).map(x => front(x))]; }
    o = shuffle(o); return { opts: o, ok: o.indexOf(r) };
  }
  // ---- прогресс: P[ключ] = {b: ступень, d: срок (сек), o: верно, f: неверно, l: когда начали учить, r: направление}
  // Older cards have no queue field. Only infer known cards from the original
  // addKnown signature or an unbroken run of correct answers on such a card.
  function queueOf(k, p) {
    if (p.queue === 'known' || p.queue === 'retired' || p.queue === 'regular') return p.queue;
    if (!p.l && !p.f && !p.retry) {
      const firstBox = KNOWN(k.split(':')[0]);
      if (p.b === firstBox && p.o === 1 && !p.lastReview) return 'known';
      if (p.b > firstBox && p.o >= 2 && p.lastReview) return 'retired';
    }
    return 'regular';
  }
  function addLearning(P, k, now) {
    const p = P[k] ||= { o: 0, f: 0 };
    Object.assign(p, { b: 1, d: now + INT[1], l: now, queue: 'regular', retry: false });
    return INT[1];
  }
  function addKnown(P, k, box, now) {
    const p = P[k] ||= { o: 0, f: 0 };
    Object.assign(p, { b: box, d: now + 7 * DAY, queue: 'known' });
    return 7 * DAY;
  }
  function answer(P, k, ok, now) {
    const p = P[k], old = p.b;
    if (queueOf(k, p) === 'known') {
      if (ok) {
        p.queue = 'retired';
        p.b = Math.max(old, LEARNED);
        // A 2.17 client only compares the timestamp when building its queue.
        p.d = Number.MAX_SAFE_INTEGER;
        p.o++;
      } else {
        addLearning(P, k, now);
        p.f++;
      }
      return { delay: ok ? 0 : INT[1], nb: p.b, ob: old };
    }
    p.queue = 'regular';
    if (!p.retry) p.b = ok ? Math.min(old + 1, INT.length - 1) : Math.max(old - 1, 1);
    p.retry = !ok;
    const delay = ok ? INT[p.b] : INT[1];
    p.d = now + delay;
    if (ok) p.o++; else p.f++;
    return { delay, nb: p.b, ob: old };
  }
  const giveBack = (P, k, now) => { Object.assign(P[k], { b: 1, d: now, retry: false, queue: 'regular' }); };
  const wait = s => { const m = Math.max(1, Math.floor(s / 60)); return m < 60 ? m + ' мин' : m < 1440 ? Math.floor(m / 60) + ' ч' : Math.floor(m / 1440) + ' дн'; };
  root.L = { INT, DAY, LEARNED, checkRu, checkDe, checkPrep, front, KNOWN, queueOf, plan, options, addLearning, addKnown, answer, giveBack, wait, alts, ratio };
  if (typeof module !== 'undefined') module.exports = root.L;
})(typeof window !== 'undefined' ? window : globalThis);
