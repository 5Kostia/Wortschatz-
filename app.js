(async () => {
const $ = s => document.querySelector(s), now = () => Math.floor(Date.now() / 1000);
const E = s => s == null ? '' : String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const CATS = { art: ['Артикли', 0], noun: ['Существительные', 1], verb: ['Глаголы', 1], adj: ['Прилагательные', 0], vp: ['Глаголы с предлогами', 0], phr: ['Фразеологизмы', 0], own: ['Свои слова', 1] };
const LV = ['A1', 'A2', 'B1', 'B2', 'C1'], SUF = [['schaft', 'die'], ['heit', 'die'], ['keit', 'die'], ['ung', 'die'], ['ion', 'die'], ['tät', 'die'], ['ik', 'die'], ['ur', 'die'], ['ei', 'die'], ['enz', 'die'], ['anz', 'die'], ['chen', 'das'], ['lein', 'das'], ['ment', 'das'], ['ling', 'der'], ['ismus', 'der'], ['ant', 'der'], ['ist', 'der'], ['or', 'der']];
let D, P = {}, ST = { limit: 10, method: 'auto', dir: 'alt', cat: null, level: 'ALL', bk: 0 }, tab = 'home', Q = null, RC = 'all', LAST = null, LS = { cat: 'noun', st: 'L', n: 30 };
const idb = () => new Promise((ok, no) => { const r = indexedDB.open('wortschatz-v2', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const kvGet = async k => { const db = await idb(); return new Promise(r => { const q = db.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => r(q.result); q.onerror = () => r(undefined); }); };
const kvSet = async (k, v) => { const db = await idb(); return new Promise(r => { const t = db.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k); t.oncomplete = r; t.onerror = r; }); };
const results = window.WortschatzResults;
const activityPrefix = 'p:activity:';
let activity = {}, resultsPeriod = 'week';
let cloud, profile = null, cloudStatus;
function save(cardKey, changes = {}) {
  if (!profile && cardKey) writeRecords({ progress: P, activity }).catch(() => {
    alert('Не удалось сохранить результат на устройстве.');
  });
  else if (profile && cardKey) {
    const payload = { ['p:' + cardKey]: JSON.stringify(P[cardKey]) };
    for (const [id, value] of Object.entries(changes)) payload[activityPrefix + id] = JSON.stringify(value);
    cloud.saveLocal(payload).catch(() => {});
  }
  kvSet('settings', ST);
}
try { P = (await kvGet('progress')) || {}; activity = (await kvGet('activity')) || {}; ST = Object.assign(ST, await kvGet('settings')); } catch (e) { }
const themes = { standard: 'Стандартная', lime: 'Чёрная с зелёным', graphite: 'Чёрная с серым', powder: 'Пудровая', pink: 'Ягодная' };
const root = document.documentElement;
const standaloneIOS = navigator.standalone === true;
const portrait = matchMedia('(orientation: portrait)');
function fitBottomBar() {
  // With viewport-fit=cover, a positive top inset indicates the app covers the status bar.
  // Some iOS versions still end the viewport above the bottom system area.
  const coversStatusBar = parseFloat(getComputedStyle($('#app')).paddingTop) > 18;
  const fullWidth = Math.abs(screen.width - innerWidth) <= 1;
  const outside = portrait.matches && coversStatusBar && fullWidth
    ? Math.max(0, screen.height - innerHeight) : 0;
  root.style.setProperty('--bottom-outside-viewport', outside + 'px');
}
if (standaloneIOS) {
  root.dataset.iosStandalone = "";
  fitBottomBar();
  addEventListener('resize', fitBottomBar);
  addEventListener('pageshow', fitBottomBar);
}
function applyTheme() {
  if (!Object.hasOwn(themes, ST.theme)) ST.theme = 'standard';
  root.dataset.theme = ST.theme;
  const chromeColor = standaloneIOS ? '--panel' : '--bg';
  document.querySelector('meta[name="theme-color"]').content = getComputedStyle(root).getPropertyValue(chromeColor).trim();
}
applyTheme();
if (!ST.since) { ST.since = Math.floor(Date.now() / 1000); kvSet('settings', ST); }
D = await (await fetch('words.json')).json();
D.own = (await kvGet('own').catch(() => [])) || [];
for (const c in D) D[c].forEach((x, i) => { x.cat = c; x.idx = i; });
if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
const key = c => c.cat + ':' + c.u, L = window.L, front = L.front;
const startDay = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime() / 1000; };
const todayN = () => Object.values(P).filter(p => p.l >= startDay()).length;
const unseen = (cat, lv) => D[cat].filter(c => !P[key(c)] && (lv === 'ALL' || c.l === lv));
const dueList = (pre, queue = 'regular') => Object.keys(P).filter(k => L.queueOf(k, P[k]) === queue && P[k].d <= now() && (!pre || k.startsWith(pre + ':'))).sort((a, b) => P[a].d - P[b].d).map(k => { const [cat, ...u] = k.split(':'); const c = D[cat] && D[cat].find(x => x.u === u.join(':')); return c && { c, k }; }).filter(Boolean);
const personalIndexes = new Map(D.own.map(c => [c.u, c.idx]));
const cardOf = (cat, idx) => cat === 'own' ? D.own.find(card => card.idx === idx) : D[cat][idx];
function setPersonal(cards) {
  D.own = cards.map(card => {
    if (!personalIndexes.has(card.u)) personalIndexes.set(card.u, personalIndexes.size);
    return { ...card, cat: 'own', idx: personalIndexes.get(card.u) };
  });
}
function cloudValues(records) {
  const progress = Object.create(null), history = Object.create(null), cards = [];
  for (const [id, entry] of Object.entries(records)) {
    if (entry.value === null) continue;
    try {
      const value = JSON.parse(entry.value);
      if (id.startsWith(activityPrefix) && typeof value === 'boolean') {
        history[id.slice(activityPrefix.length)] = value;
      } else if (id.startsWith('p:') && value && Number.isFinite(value.d) &&
          Number.isInteger(value.b) && value.b >= 1 && value.b < L.INT.length) {
        progress[id.slice(2)] = value;
      } else if (id.startsWith('w:') && value?.u === id.slice(2) &&
          typeof value.d === 'string' && value.d && typeof value.t === 'string' &&
          ['', ...LV].includes(value.l) && Array.isArray(value.e)) {
        cards.push(value);
      }
    } catch { /* An invalid record is skipped without resetting the other cards. */ }
  }
  P = progress;
  activity = history;
  setPersonal(cards);
  if (tab === 'home') home();
  else if ($('.results')) { refreshResults(true); renderSectionStats(); }
  else if ($('#app [data-a="rev"]')) reviewMenu();
}
async function setAccount(next) {
  if (profile?.uid === next?.uid) return;
  profile = next;
  Q = null;
  personalIndexes.clear();
  P = next ? {} : (await kvGet('progress')) || {};
  activity = next ? {} : (await kvGet('activity')) || {};
  setPersonal(next ? [] : (await kvGet('own')) || []);
  go(tab === 'set' ? 'set' : 'home');
}
async function guestValues() {
  const progress = (await kvGet('progress')) || {};
  const cards = (await kvGet('own')) || [];
  const history = (await kvGet('activity')) || {};
  return Object.fromEntries([
    ...Object.entries(progress).map(([id, data]) => ['p:' + id, JSON.stringify(data)]),
    ...cards.map(card => ['w:' + card.u, JSON.stringify(card)]),
    ...Object.entries(history).map(([id, value]) => [activityPrefix + id, JSON.stringify(value)])
  ]);
}
function renderCloud() {
  const panel = $('#cloud-account');
  if (!panel) return;
  const { account, text, error, connected, pending } = cloudStatus || {};
  const button = account ? btn('cloud-out', '', 'Выйти из Google', 'c') :
    btn('cloud-in', '', connected ? 'Войти через Google' : 'Подключить Google', 'p');
  panel.innerHTML = (account?.email ? '<p>' + E(account.email) + '</p>' : '') +
    '<p class="' + (error ? 'bad' : 'mu') + '" role="status">' +
    E(text || 'Подключаем вход…') + '</p>' + button +
    (pending && account ? '<p class="mu">Изменения хранятся на этом устройстве до синхронизации.</p>' : '');
}

let noticeTimer;
function clearNotice() {
  clearTimeout(noticeTimer);
  $('#notice').textContent = '';
}
const show = h => { clearNotice(); $('#app').innerHTML = '<div class="screen">' + h + '</div>'; $('#app').scrollTop = 0; document.querySelectorAll('nav button').forEach((b, index) => { const active = b.dataset.v === tab; if (active) b.parentElement.style.setProperty('--tab', index); b.classList.toggle('on', active); if (active) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); }); };
const btn = (a, v, t, cls = '') => `<button class="btn ${cls}" data-a="${a}" data-v="${E(v)}">${t}</button>`;
const prepConstruction = c => c.d + ' ' + c.pr + ' + ' + c.c;
function reveal(c) {
  let h = c.cat === 'verb' ? `<div class="big">${E(c.d)}</div><div>${E(c.t)}</div><div class="mu">er/sie/es ${E(c.p)} · ${E(c.f)}</div>` :
    c.cat === 'vp' ? `<div class="big">${E(prepConstruction(c))}</div><div>${E(c.t)}</div>` :
      c.a ? `<div class="big">${E(c.a)} ${E(c.d)}</div><div>${E(c.t)}</div>` : `<div class="big">${E(c.d)}</div><div>${E(c.t)}</div>`;
  if (c.l) h += `<div class="mu">Уровень: ${E(c.l)}</div>`;
  if (c.e.length) h += '<h2>Примеры</h2>' + c.e.map(x => `<div class="ex">${E(x[0])}<br><i>${E(x[1])}</i></div>`).join('');
  return h;
}
function hint(c) {
  if (!c.a || (c.cat !== 'art' && c.cat !== 'noun')) return '';
  const w = c.d.toLowerCase(), r = SUF.find(s => w.endsWith(s[0]));
  return r ? `<p class="mu">${r[1] === c.a ? 'Окончание -' + r[0] + ' → обычно ' + r[1] : 'Исключение! Окончание -' + r[0] + ' обычно даёт ' + r[1] + ', а здесь ' + c.a}</p>` : '';
}
// ---------- экраны ----------
function home() {
  const n = dueList().length;
  const learned = todayN();
  const learn = btn('tab', 'learn', 'Учить новые слова', n ? 'c' : 'p');
  const review = btn('tab', 'review', `Повторить (${n})`, n ? 'p' : 'c');
  show(`<h1 class="brand"><span aria-hidden="true">W</span>Wortschatz</h1>
  <section class="card today"><h2>Сегодня</h2><div class="metrics"><div><strong>${learned}<small> / ${ST.limit}</small></strong>Новых слов</div><div><strong>${n}</strong>К повторению</div></div>
  <progress aria-label="Новых слов за сегодня" max="${ST.limit}" value="${Math.min(learned, ST.limit)}"></progress></section>
  ${n ? review + learn : learn + review}
  `);
}
function matchesSelection(card, selection) {
  return selection === 'all' || selection.includes(card.cat + ':ALL') ||
    selection.includes(card.cat + ':' + (card.l || 'none'));
}
function activeLearn() {
  if (ST.cat === 'mix') return ST.learnMix || [];
  if (ST.cat === 'all') return 'all';
  return [ST.cat + ':' + (ST.level || 'ALL')];
}
function reviewQueue() {
  if (RC === 'known') return dueList('', 'known');
  if (RC === 'mix') return dueList().filter(({c}) => matchesSelection(c, ST.reviewMix || []));
  return dueList(RC === 'all' ? '' : RC);
}
function mixMenu(mode) {
  const selected = ST[mode + 'Mix'] || [];
  const groups = Object.entries(CATS).filter(([cat]) => D[cat].length).map(([cat,[name]]) => {
    const levels = ['ALL', ...LV, 'none'].filter(l => l === 'ALL' || D[cat].some(c => (c.l || 'none') === l));
    const boxes = levels.map(l => {
      const value = cat + ':' + l;
      return `<label><input type="checkbox" name="section" value="${value}" ${selected.includes(value) ? 'checked' : ''}>${l === 'ALL' ? 'Все уровни' : l === 'none' ? 'Без уровня' : l}</label>`;
    });
    return `<section class="card"><h2>${name}</h2><div class="mix-options">${boxes.join('')}</div></section>`;
  });
  show('<h1>Выбрать разделы</h1><p class="mu">Отметь уровни, которые хочешь объединить.</p>' + groups.join('') + btn('startmix',mode,mode === 'learn' ? 'Начать изучение' : 'Начать повторение','p'));
}
function learnMenu() {
  const label = ST.cat === 'mix' ? 'Выбранные разделы' : ST.cat === 'all' ? 'Все разделы' : CATS[ST.cat]?.[0];
  const level = CATS[ST.cat] && ST.level !== 'ALL' ? ' ' + ST.level : '';
  const cont = label ? btn('cont', '', `Продолжить <span class="mu">· ${E(label + level)}</span>`, 'resume') : '';
  const all = btn('lvl', 'all:ALL', '<span>Учить все разделы</span><span aria-hidden="true">→</span>', 'p learn-all');
  show('<h1>Что учим?</h1>' + all + cont + btn('mix','learn','Выбрать разделы') + Object.keys(CATS).map(c => btn('cat', c, `${CATS[c][0]} <span class="mu">(осталось ${unseen(c, 'ALL').length})</span>`)).join(''));
}
function levelMenu(cat) {
  show(`<h1>${CATS[cat][0]}</h1><p class="mu">Какой уровень учим?</p>` + LV.filter(l => D[cat].some(c => c.l === l)).map(l => btn('lvl', cat + ':' + l, `${l} <span class="mu">(осталось ${unseen(cat, l).length})</span>`)).join('') + btn('lvl', cat + ':ALL', `Все уровни <span class="mu">(${unseen(cat, 'ALL').length})</span>`) + btn('tab', 'learn', 'Назад', 'c'));
}
function newCard(status = '') {
  tab = 'learn'; if (!ST.cat) return learnMenu();
  if (todayN() >= ST.limit) return show(`<h1>Готово на сегодня </h1><p>Лимит новых слов достигнут (${todayN()}/${ST.limit}). Можно повторить слова или изменить лимит в «Ещё».</p>${btn('tab', 'review', 'Повторить', 'p')}${btn('tab', 'set', 'Настройки', 'c')}`);
  const selection = activeLearn();
  const pool = Object.values(D).flat().filter(c => !P[key(c)] && matchesSelection(c, selection));
  if (!pool.length) return show(`<h1>Здесь всё </h1><p>В этом разделе новых слов больше нет.</p>${btn('tab', 'learn', 'Другой раздел', 'c')}`);
  const c = pool[Math.floor(Math.random() * pool.length)];
  const term = c.cat === 'vp' ? prepConstruction(c) : front(c);
  const grammar = c.cat === 'art' ? c.a + ' ' + c.d : '';
  const examples = c.e.map(([de, ru]) =>
    `<p class="study-example"><i lang="de">${E(de)}</i><span>${E(ru)}</span></p>`).join('');
  const token = c.cat + ':' + c.idx;
  show(`<section class="study">
    <header class="study-head"><h1>Учить</h1>${btn('tab', 'learn', 'Разделы', 'c')}</header>
    <div class="study-zone">
      <article class="card study-card">
        <div class="study-term">
          <div class="study-category">${CATS[c.cat][0]}${c.l ? ' · ' + E(c.l) : ''}</div>
          <div lang="de" class="big">${E(term)}</div>
          <span class="swipe-cue" aria-hidden="true"></span>
        </div>
        <details class="study-disclosure">
          <summary><span>Показать ответ</span><span>Скрыть ответ</span></summary>
          <div class="study-answer"><div class="study-translation">${grammar ? `<span lang="de">${E(grammar)}</span> · ` : ''}${E(c.t)}</div>${examples}</div>
        </details>
      </article>
    </div>
    <div class="study-actions">${btn('know', token + ':y', 'Знаю', 'c')}${btn('know', token + ':n', 'Не знаю', 'c')}</div>
    <p class="study-status" role="status">${E(status)}</p>
  </section>`);
}
function ask(c, type, flow, box, store, dir) {
  const o = type.startsWith('choice') ? L.options(c, type, c.cat === 'own' ? [...D.own, ...D.noun] : D[c.cat]) : {};
  Q = { c, type, flow, box, store, dir, opts: o.opts, ok: o.ok, done: false };
  const T = { choice_article: 'Какой артикль?', choice_prep: 'Какой предлог и падеж?', choice_tr: c.cat === 'phr' ? 'Что означает выражение?' : 'Что значит слово?', choice_de: 'Как по-немецки?', type_tr: 'Напиши перевод на русский:', type_de: 'Напиши по-немецки' + (c.cat === 'noun' ? ' (с артиклем)' : '') + ':', type_prep: 'Напиши предлог. Падеж можно дописать.' }[type];
  const word = type === 'choice_de' || type === 'type_de' ? E(c.t) : E(c.cat === 'art' ? c.d : front(c)) + (type.endsWith('prep') ? ' …' : '');
  const core = c.d.replace('sich ', '');
  const sub = type.endsWith('prep') ? `<div class="mu">${E(c.t)}</div>` : type === 'type_de' ? `<div class="mu">Подсказка: ${E(core[0])}…, букв: ${core.length}</div>` : '';
  const left = flow === 'review' ? `<div class="mu">Осталось: ${reviewQueue().length}</div>` : '';
  let body = o.opts ? o.opts.map((t, i) => btn('ans', i, E(t))).join('') : `<input type="text" id="ans" autocapitalize="off" autocorrect="off" autocomplete="off" spellcheck="false" placeholder="Твой ответ">${btn('send', '', 'Проверить', 'p')}`;
  show(`${left}<div class="card"><div class="mu">${T}</div><div class="big">${word}</div>${sub}</div>${body}${btn('ans', -1, 'Не знаю', 'c')}`);
  const i = $('#ans'); if (i) i.focus();
}
function trackActivity(cardKey, kinds, question) {
  const date = question ? (question.activityDate ??= new Date()) : new Date();
  const events = kinds.map(kind => results.activityId(kind, cardKey, date));
  const changes = {};
  if (question?.corrected) {
    for (const id of question.activityAdded || []) {
      if (!events.includes(id)) changes[id] = false;
    }
  }
  for (const id of events) if (activity[id] !== true) changes[id] = true;
  if (question && !question.corrected) question.activityAdded = Object.keys(changes);
  Object.assign(activity, changes);
  save(cardKey, changes);
}
function finish(ok, unknown, given, note) {
  const c = Q.c, k = key(c); if (!Q.done) Q.previous = P[k] && { ...P[k] };
  Q.done = true;
  const checkingKnown = Q.previous && L.queueOf(k, Q.previous) === 'known';
  if (!P[k] || (!Q.corrected && (L.queueOf(k, P[k]) !== (RC === 'known' ? 'known' : 'regular') || P[k].d > now()))) return nextReview();
  const r = L.answer(P, k, ok, now());
  if (Q.store) P[k].r = Q.store;
  let info;
  if (checkingKnown) info = ok ? '' : 'Следующая попытка через ' + L.wait(r.delay) + '.';
  else info = ok ? `Следующее повторение через ${L.wait(r.delay)}.` : r.nb < r.ob ? `Слово вернулось на ступень назад (повтор через ${L.wait(r.delay)}).` : `Следующая попытка через ${L.wait(r.delay)}.`;
  let completion = '', particles = '';
  if (Q.flow === 'review') {
    P[k].lastReview = Q.reviewTime ??= now();
    if (!Q.corrected && !checkingKnown && !dueList().length) {
      const count = Object.values(P).filter(word => word.lastReview >= startDay()).length;
      const forms = { one: 'слово', few: 'слова', many: 'слов' };
      const unit = forms[new Intl.PluralRules('ru').select(count)];
      completion = `На сегодня всё. Повторено ${count} ${unit}`;
      particles = '<div class="confetti" aria-hidden="true">' +
        Array.from({length: 12}, (_, i) => `<i style="--x:${3+i*8.4}%;--drift:${(i%3-1)*14}px;--delay:${i%4*45}ms"></i>`).join('') + '</div>';
    }
  }
  const learned = P[k].b >= L.LEARNED && (Q.previous?.b || 0) < L.LEARNED;
  const kinds = Q.flow === 'review' ? ['reviewed'] : [ok ? 'known' : 'started'];
  if (Q.flow === 'review' && learned) kinds.push('learned');
  if (checkingKnown && !ok) kinds.push('started');
  trackActivity(k, kinds, Q);
  const typed = Q.type.startsWith('type'), extra = Q.corrected ? '' : ok && !typed ? btn('guess', c.cat + ':' + c.idx + ':' + Q.box, 'Угадал, повторить', 'c') : !ok && typed ? btn('over', c.cat + ':' + c.idx + ':' + Q.box, 'Засчитать как верный', 'c') : '';
  show(`<div class="result-wrap">${particles}<div class="card result"><h2 role="status" class="${ok ? 'ok' : unknown ? '' : 'bad'}" style="margin-top:0">${ok ? 'Верно' : unknown ? 'Ответ' : 'Неверно.'}</h2>${note ? `<div class="mu">${E(note)}</div>` : ''}${!ok && given ? `<div>Твой ответ: ${E(given)}</div>` : ''}${reveal(c)}${hint(c)}${learned && !checkingKnown ? '<p class="milestone">Слово выучено</p>' : ''}${info ? `<p>${info}</p>` : ''}</div></div>${extra}${btn(Q.flow === 'review' ? 'nextr' : 'nextl', '', 'Дальше', 'p')}`);
  if (completion) {
    $('#notice').textContent = completion;
    noticeTimer = setTimeout(clearNotice, 4000);
  }
}
function nextReview() {
  tab = 'review'; const all = reviewQueue(), pick = all.filter(x => x.c !== LAST) .length ? all.filter(x => x.c !== LAST) : all;
  if (!pick.length) {
    const known = RC === 'known';
    const selection = RC === 'mix' ? ST.reviewMix || [] : RC === 'all' || known ? 'all' : [RC + ':ALL'];
    const nx = Object.values(D).flat().filter(c => matchesSelection(c, selection)).map(c => {
      const k = key(c), p = P[k];
      return p && L.queueOf(k, p) === (known ? 'known' : 'regular') && p.d > now() ? p.d : Infinity;
    }).reduce((a,b) => Math.min(a,b), Infinity);
    const message = Number.isFinite(nx) ? 'Ближайшее повторение через ' + L.wait(nx - now()) + '.' : known ? 'Здесь появятся слова, которые ты отметил «Знаю».' : 'Начни с «Учить».';
    return show(`<h1>${known ? 'Знакомые слова' : Object.keys(P).length ? 'Очередь пуста' : 'Пока нечего повторять'}</h1><p>${message}</p>${btn('tab', 'review', 'К разделам повторения', 'c')}${btn('tab', 'learn', 'Учить новые слова', 'p')}`);
  }
  const { c, k } = pick[0]; LAST = c; const [type, dir, rem] = L.plan(c, P[k].b, ST, P[k].r);
  ask(c, type, 'review', P[k].b, rem, dir);
}
function reviewMenu() {
  show('<h1>Что повторяем?</h1>' + btn('rev', 'all', `Все разделы (${dueList().length})`, 'p') + btn('rev', 'known', `Знакомые слова <span class="mu">(${dueList('', 'known').length})</span>`) + btn('mix','review','Выбрать разделы') + Object.keys(CATS).map(c => dueList(c).length ? btn('rev', c, `${CATS[c][0]} (${dueList(c).length})`) : '').join(''));
}
function refreshResults(preserveScroll = false) {
  const section = $('.results');
  if (!section) return;
  const oldScroll = preserveScroll ? section.querySelector('.results-scroll')?.scrollLeft : undefined;
  const selected = preserveScroll ? section.querySelector('[data-column][aria-pressed=true]')?.dataset.column : undefined;
  const active = preserveScroll && section.contains(document.activeElement) ? document.activeElement : null;
  results.render(section, {
    progress: P, activity, learnedBox: L.LEARNED, period: resultsPeriod,
    onPeriod: period => {
      const from = section.querySelector('[aria-pressed=true][data-period]').getBoundingClientRect().left;
      resultsPeriod = period;
      refreshResults();
      const activeButton = section.querySelector(`[data-period="${period}"]`);
      activeButton.focus({ preventScroll: true });
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        const offset = from - activeButton.getBoundingClientRect().left;
        activeButton.querySelector('.period-fill').animate([{transform:`translateX(${offset}px)`},{transform:'none'}], {duration:350,easing:'cubic-bezier(.22,.74,.22,1)'});
        section.querySelector('.results-chart').animate([{opacity:.35,transform:`translateX(${offset < 0 ? 8 : -8}px)`},{opacity:1,transform:'none'}], {duration:340,easing:'ease-out'});
      }
    }
  });
  if (oldScroll != null) section.querySelector('.results-scroll').scrollLeft = oldScroll;
  if (selected != null) section.querySelector(`[data-column="${selected}"]`)?.click();
  if (active?.dataset.period) section.querySelector(`[data-period="${active.dataset.period}"]`)?.focus({ preventScroll: true });
  if (active?.dataset.column) section.querySelector(`[data-column="${active.dataset.column}"]`)?.focus({ preventScroll: true });
}
const expandedSections = new Set();
document.addEventListener('toggle', ({ target }) => {
  if (!target.matches?.('.section-progress') || !target.isConnected) return;
  if (target.open) expandedSections.add(target.dataset.category);
  else expandedSections.delete(target.dataset.category);
}, true);
function renderSectionStats() {
  const container = $('.section-list');
  const markup = Object.entries(CATS).map(([category, [name]]) => {
    if (!D[category].length) return '';
    const levels = new Map([...LV, ''].map(level => [level, {
      label: level || 'Без уровня', words: 0, learned: 0, learning: 0
    }]));
    let correct = 0, attempts = 0;
    for (const card of D[category]) {
      const level = levels.get(card.l) || levels.get('');
      level.words++;
      const item = P[key(card)];
      if (!item) continue;
      if (item.b >= L.LEARNED) level.learned++;
      else level.learning++;
      correct += item.o || 0;
      attempts += (item.o || 0) + (item.f || 0);
    }
    return results.sectionMarkup({
      category, name, levels: [...levels.values()].filter(level => level.words),
      accuracy: attempts ? Math.round(100 * correct / attempts) : null,
      listButton: btn('list', category, 'Открыть список слов', 'section-list-button')
    });
  }).join('');
  if (container.sectionMarkup === markup) return;
  container.sectionMarkup = markup;
  const activeSummary = document.activeElement?.closest('.section-progress summary');
  const focusedCategory = activeSummary?.parentElement.dataset.category;
  const open = new Set([...container.querySelectorAll('details[open]')].map(el => el.dataset.category));
  for (const category of expandedSections) open.add(category);
  container.innerHTML = markup;
  for (const detail of container.querySelectorAll('.section-progress')) {
    detail.open = open.has(detail.dataset.category);
    if (detail.dataset.category === focusedCategory) detail.querySelector('summary').focus({ preventScroll: true });
  }
}
function stats() {
  show(`<h1>Слова</h1>${btn('personal','','Добавить своё слово','p')}<section class="card results"></section><h2>По разделам</h2><div class="section-list"></div>`);
  refreshResults();
  renderSectionStats();
}
function list() {
  const c = LS.cat, ks = Object.keys(P).filter(k => k.startsWith(c + ':')).map(k => ({ k, c: D[c].find(x => x.u === k.slice(c.length + 1)), b: P[k].b })).filter(x => x.c);
  const L1 = ks.filter(x => x.b < L.LEARNED), L2 = ks.filter(x => x.b >= L.LEARNED), items = (LS.st === 'D' ? L2 : L1).sort((a, b) => a.c.d.localeCompare(b.c.d));
  show(`<h1>${CATS[c][0]}</h1><div>${`<button class="chip ${LS.st === 'L' ? 'on' : ''}" data-a="lst" data-v="L">Учу (${L1.length})</button><button class="chip ${LS.st === 'D' ? 'on' : ''}" data-a="lst" data-v="D">Выучено (${L2.length})</button>`}</div>
  ${items.slice(0, LS.n).map(x => btn('word', c + ':' + x.c.idx, `${E(front(x.c))} <span class="mu">— ${E(x.c.t)}</span>`)).join('') || '<p class="mu">Здесь пока пусто.</p>'}
  ${items.length > LS.n ? btn('more', '', 'Показать ещё', 'c') : ''}${btn('tab', 'stats', 'Назад', 'c')}`);
}
function personalForm() {
  show(`<h1>Своё слово</h1><form id="personal-form"><section class="card">
    <label>Слово или выражение по-немецки<input required type="text" name="de" lang="de" placeholder="die Vorfreude"></label>
    <label>Перевод<input required type="text" name="ru" placeholder="радостное предвкушение"></label>
    <label>Уровень<select name="level"><option value="">Без уровня</option>${LV.map(l => '<option>' + l + '</option>').join('')}</select></label>
    <label>Примеры на немецком<textarea name="examples" rows="2" placeholder="Каждый пример с новой строки"></textarea></label>
    <label>Переводы примеров<textarea name="translations" rows="2" placeholder="В том же порядке, по желанию"></textarea></label>
    </section><button class="btn p" type="submit">Сохранить слово</button></form>${btn('tab','stats','Назад','c')}`);
}
async function appendPersonal(card) {
  const db = await idb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('kv','readwrite');
    const store = tx.objectStore('kv');
    const read = store.get('own');
    let cards;
    read.onsuccess = () => {
      cards = read.result || [];
      card.idx = cards.length;
      cards.push(card);
      store.put(cards,'own');
    };
    tx.oncomplete = () => { db.close(); resolve(cards); };
    tx.onabort = () => { db.close(); reject(tx.error); };
  });
}
function writeRecords(records) {
  return idb().then(db => new Promise((resolve, reject) => {
    const tx = db.transaction('kv', 'readwrite');
    for (const [k,v] of Object.entries(records)) tx.objectStore('kv').put(v,k);
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onabort = () => { db.close(); reject(tx.error); };
  }));
}
document.addEventListener('submit', async event => {
  if (event.target.id !== 'personal-form') return;
  event.preventDefault();
  const form = event.target, fields = new FormData(form);
  const value = k => fields.get(k).trim();
  const lines = k => value(k) ? value(k).split(/\r?\n/).map(x => x.trim()) : [];
  const de = value('de'), ru = value('ru'), examples = lines('examples'), translations = lines('translations');
  if (!de || !ru) return alert('Введи слово и перевод.');
  if ([de, ru, ...examples, ...translations].join('').length > 4000) {
    return alert('Сократи карточку до 4000 символов.');
  }
  if (translations.some((t,i) => t && !examples[i])) return alert('Для каждого перевода добавь пример в соответствующей строке.');
  const card = {u:crypto.randomUUID(),cat:'own',idx:D.own.length,d:de,t:ru,l:value('level'),e:examples.map((t,i) => [t,translations[i] || '']).filter(([t]) => t)};
  form.querySelector('button').disabled = true;
  try {
    if (profile) await cloud.saveLocal({ ['w:' + card.u]: JSON.stringify(card) });
    else setPersonal(await appendPersonal(card));
    if (form.isConnected) show(`<h1>Слово добавлено</h1><div class="card">${reveal(card)}</div>${btn('lvl','own:ALL','Учить свои слова','p')}${btn('personal','','Добавить ещё','c')}`);
  } catch { form.querySelector('button').disabled = false; alert('Не удалось сохранить слово на устройстве. Попробуй ещё раз.'); }
});
function updateLimitButtons() {
  document.querySelectorAll('[data-a="lim"]').forEach(button => {
    button.classList.toggle('on', Number(button.dataset.v) === ST.limit);
  });
}
function settings() {
  const ch = (a, arr, cur) => arr.map(v => `<button class="chip ${v == cur ? 'on' : ''}" data-a="${a}" data-v="${v}">${v}</button>`).join('');
  const sel = (name, opts, current) => {
    const selected = opts.find(([value]) => value === current) || opts[0];
    const rows = opts.map(([value, label]) => `<label><input type="radio" name="${name}" value="${value}" ${value === selected[0] ? 'checked' : ''}><span>${label}</span></label>`);
    return `<details class="picker"><summary>${selected[1]}</summary>${rows.join('')}</details>`;
  };
  const bk = ST.bk ? new Date(ST.bk * 1000).toLocaleDateString('ru-RU') : 'ещё не было';
  show(`<h1>Настройки</h1><section class="card"><h2 style="margin-top:0">Google и синхронизация</h2><div id="cloud-account"></div></section><section class="card"><h2 style="margin-top:0">Тема</h2><div class="mu">Выбрать тему</div>${sel('theme', Object.entries(themes), ST.theme)}</section><div class="card"><h2 style="margin-top:0">Новых слов в день</h2>${ch('lim', [5, 10, 15, 20, 25, 30, 40, 50], ST.limit)}<input type="number" id="limc" min="1" max="200" placeholder="Своё число, например 6">${btn('limset', '', 'Сохранить число', 'c')}</div>
  <div class="card"><h2 style="margin-top:0">Способ ответов</h2>${sel('meth', [['auto', 'По этапам (сначала варианты, потом ввод)'], ['choice', 'Только варианты'], ['type', 'Только ввод вручную']], ST.method)}
  <h2>Направление вопросов</h2>${sel('dirs', [['alt', 'Чередовать'], ['de_ru', 'Немецкий → русский'], ['ru_de', 'Русский → немецкий']], ST.dir)}</div>
  <details class="card"><summary>Ручная копия прогресса</summary><p class="mu">Последняя копия: <span id="bkd">${bk}</span>.</p>${btn('bk', 'dl', 'Скачать файл', 'c')}${btn('bk', 'share', 'Поделиться файлом', 'c')}${btn('bk', 'copy', 'Скопировать текст', 'c')}<div id="bkm" class="mu"></div>
  ${profile ? '' : `<h2>Загрузить копию</h2>${btn('imp', '', 'Выбрать файл', 'c')}${btn('impclip', '', 'Вставить из буфера', 'c')}`}</details><p class="mu">Wortschatz 2.22</p>`);
  renderCloud();
}
// ---------- действия ----------
function go(t) { tab = t; LAST = null; ({ home, learn: learnMenu, review: reviewMenu, stats, set: settings }[t] || home)(); }
const bkName = () => 'wortschatz-v2-kopie-' + new Date().toISOString().slice(0, 10) + '.json';
function bkMsg(t, ok) {
  const m = $('#bkm'); if (m) { m.className = ok ? 'ok' : 'bad'; m.textContent = t; }
  if (ok) { ST.bk = now(); save(); const d = $('#bkd'); if (d) d.textContent = new Date().toLocaleDateString('ru-RU'); }
}
async function bk(kind) {
  const text = JSON.stringify({ v: 3, P, ST, own: D.own, activity }), name = bkName();
  try {
    if (kind === 'dl') {
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = name; a.style.display = 'none';
      document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 5000);
      bkMsg('Файл «' + name + '» скачан. Ищи его в папке «Загрузки» (приложение «Файлы»). Если там его нет, нажми «Скопировать текст».', true);
    } else if (kind === 'share') {
      const f = new File([text], name, { type: 'text/plain' });
      if (!(navigator.canShare && navigator.canShare({ files: [f] }))) return bkMsg('Это устройство не умеет делиться файлом. Попробуй «Скачать файл» или «Скопировать текст».', false);
      await navigator.share({ files: [f], title: 'Копия Wortschatz' }); bkMsg('Копия отправлена ', true);
    } else { await navigator.clipboard.writeText(text); bkMsg('Текст копии скопирован Вставь его в заметки или в сообщение себе и сохрани там.', true); }
  } catch (e) { bkMsg(e && e.name === 'AbortError' ? 'Отменено.' : 'Не получилось (' + ((e && e.name) || 'ошибка') + '). Попробуй другой способ.', false); }
}
async function applyImport(t) {
  if (profile) return alert('Выйди из аккаунта, чтобы загрузить локальную копию.');
  try {
    const d = JSON.parse(t);
    if (d.v === 1) return alert('Это копия первой версии Wortschatz. Здесь нужна копия Wortschatz 2.');
    if (![2,3].includes(d.v) || !d.P || typeof d.P !== 'object' || Array.isArray(d.P)) throw Error();
    const own = d.v === 3 ? d.own : D.own;
    const ids = new Set();
    if (!Array.isArray(own)) throw Error();
    const cards = own.map((c,idx) => {
      if (!c || typeof c.u !== 'string' || !c.u || ids.has(c.u) ||
        ![c.d,c.t].every(x => typeof x === 'string' && x.trim()) ||
        !['', ...LV].includes(c.l) || !Array.isArray(c.e) ||
        !c.e.every(x => Array.isArray(x) && x.length === 2 && x.every(s => typeof s === 'string'))) throw Error();
      ids.add(c.u);
      return {u:c.u,d:c.d,t:c.t,l:c.l,e:c.e,cat:'own',idx};
    });
    if (!confirm(d.v === 3 ? 'Заменить текущий прогресс и свои слова данными из копии?' : 'Заменить прогресс данными из копии? Свои слова сохранятся.')) return;
    const settings = {...ST,...d.ST,bk:now()};
    const progress = {...d.P};
    if (d.v === 2) for (const c of cards) { const k = key(c); if (P[k]) progress[k] = P[k]; }
    const importedActivity = Object.fromEntries(Object.entries(d.activity || {}).filter(
      ([id, value]) => /^\d{4}-\d{2}-\d{2}\|(started|reviewed|learned|known)\|.+$/.test(id) &&
        id.length <= 450 && typeof value === 'boolean'));
    await writeRecords({own:cards,progress,settings,activity:importedActivity});
    setPersonal(cards); P = progress; ST = settings; activity = importedActivity;
    applyTheme(); go('home');
  } catch { alert('Не удалось загрузить копию. Проверь файл и свободное место на устройстве.'); }
}
async function impClip() {
  let t = ''; try { t = await navigator.clipboard.readText(); } catch (e) { t = prompt('Вставь сюда текст копии:') || ''; }
  if (t) applyImport(t);
}
document.addEventListener('click', e => {
  const picker = e.target.closest('.picker');
  if (picker && e.target.type === 'radio') {
    const field = { theme: 'theme', meth: 'method', dirs: 'dir' }[e.target.name];
    ST[field] = e.target.value;
    if (field === 'theme') applyTheme();
    save();
    const summary = picker.querySelector('summary');
    summary.textContent = e.target.closest('label').textContent.trim();
    summary.focus({ preventScroll: true });
  }

  const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a, v = b.dataset.v;
  if (a === 'tab') go(v);
  else if (a === 'cloud-in') cloud.login();
  else if (a === 'cloud-out') cloud.logout();
  else if (a === 'personal') personalForm();
  else if (a === 'mix') mixMenu(v);
  else if (a === 'startmix') {
    const selection = Array.from(document.querySelectorAll('[name="section"]:checked'), input => input.value);
    if (!selection.length) return alert('Выбери хотя бы один раздел или уровень.');
    ST[v + 'Mix'] = selection;
    if (v === 'learn') ST.cat = 'mix'; else RC = 'mix';
    save();
    if (v === 'learn') newCard(); else nextReview();
  }
  else if (a === 'cat') { if (v === 'own' && !D.own.length) personalForm(); else if (v !== 'own' || D.own.some(c => c.l)) levelMenu(v); else { ST.cat = v; ST.level = 'ALL'; save(); newCard(); } }
  else if (a === 'lvl') { const [c, l] = v.split(':'); ST.cat = c; ST.level = l; save(); newCard(); }
  else if (a === 'cont') newCard();
  else if (a === 'rev') { RC = v; LAST = null; nextReview(); }
  else if (a === 'ans') { if (!Q || Q.done) return go('home'); const i = +v; finish(i !== -1 && i === Q.ok, i === -1, i >= 0 && Q.opts ? Q.opts[i] : '', ''); }
  else if (a === 'send') sendAns();
  else if (a === 'nextl') newCard(); else if (a === 'nextr') nextReview();
  else if ((a === 'guess' || a === 'over') && Q && Q.done && !Q.corrected) {
    const k = key(Q.c);
    if (Q.previous) P[k] = { ...Q.previous }; else delete P[k];
    Q.corrected = true;
    finish(a === 'over', a === 'guess', '', '');
  }
  else if (a === 'list') { LS = { cat: v, st: 'L', n: 30 }; list(); }
  else if (a === 'lst') { LS.st = v; LS.n = 30; list(); } else if (a === 'more') { LS.n += 30; list(); }
  else if (a === 'word') { const [c, i] = v.split(':'), card = cardOf(c, +i), p = card && P[key(card)]; if (!p) return list(); const w = p.d - now(), retired = L.queueOf(key(card), p) === 'retired'; show(`<div class="card">${reveal(card)}<p class="mu">Ступень ${p.b} из ${L.INT.length - 1}, ${retired ? 'повторение завершено' : w <= 0 ? 'можно повторять уже сейчас' : 'повтор через ' + L.wait(w)}</p></div>${btn('back', v, 'Вернуть на повтор', 'p')}${btn('list', c, 'К списку', 'c')}`); }
  else if (a === 'back') { const [c, i] = v.split(':'), card = cardOf(c, +i); if (!card || !P[key(card)]) return list(); L.giveBack(P, key(card), now()); save(key(card)); show(`<div class="card">${reveal(card)}<p>Слово вернулось на повтор: оно уже ждёт в разделе «Повторить».</p></div>${btn('list', c, 'К списку', 'c')}`); }
  else if (a === 'lim') { ST.limit = +v; save(); updateLimitButtons(); }
  else if (a === 'limset') { const n = Math.round(+$('#limc').value); if (n >= 1 && n <= 200) { ST.limit = n; save(); updateLimitButtons(); $('#limc').value = ''; } }
  else if (a === 'bk') bk(v); else if (a === 'imp') $('#imp').click(); else if (a === 'impclip') impClip();
});
document.addEventListener('word-decision', event => {
  const button = event.target;
  if (!button.closest('.study') || tab !== 'learn') return;
  const [cat, index, choice] = button.dataset.v.split(':');
  const card = cardOf(cat, Number(index));
  if (!card || P[key(card)]) return newCard();
  const k = key(card), known = choice === 'y';
  if (known) L.addKnown(P, k, L.KNOWN(cat), now());
  else L.addLearning(P, k, now());
  trackActivity(k, [known ? 'known' : 'started']);
  const status = known ? 'Знакомое · проверка через 7 дней' : 'На изучении · повтор через 10 минут';
  newCard(status);
});
function sendAns() {
  if (!Q || Q.done) return; const t = $('#ans').value.trim(); if (!t) return; let r;
  if (Q.type === 'type_tr') r = L.checkRu(t, Q.c.t); else if (Q.type === 'type_de') r = L.checkDe(t, Q.c); else r = L.checkPrep(t, Q.c);
  finish(r[0], false, t, r[1]);
}
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'ans') sendAns(); });
document.addEventListener('change', e => {
  if (e.target.id === 'imp' && e.target.files[0]) { e.target.files[0].text().then(applyImport); e.target.value = ''; }
});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
cloud = WortschatzCloud.create({
  get: kvGet,
  change: update => idb().then(db => new Promise((resolve, reject) => {
    const tx = db.transaction('kv', 'readwrite');
    update(tx.objectStore('kv'));
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onabort = () => { db.close(); reject(tx.error); };
  })),
  onAccount: setAccount,
  onRecords: cloudValues,
  onStatus: status => { cloudStatus = status; renderCloud(); },
  guestRecords: guestValues
});
await cloud.restore().catch(() => {});
go('home');
})();
