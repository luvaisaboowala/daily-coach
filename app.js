/* Daily Coach — all personal data stays on this device (localStorage). */
(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = {
    get(k, d) { try { const v = localStorage.getItem('dc:' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem('dc:' + k, JSON.stringify(v)); } catch {} },
  };

  // ---------- dates ----------
  const ymd = (d) => d.toLocaleDateString('en-CA'); // YYYY-MM-DD in device time zone
  const today = ymd(new Date());
  const shift = (key, n) => { const d = new Date(key + 'T12:00:00'); d.setDate(d.getDate() + n); return ymd(d); };
  const dayIndex = Math.floor(Date.parse(today + 'T00:00:00Z') / 864e5);
  const timeAgo = (iso) => {
    if (!iso) return '';
    const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
    if (m < 1) return 'just now'; if (m < 60) return `${m} min ago`;
    const h = Math.round(m / 60); if (h < 24) return `${h} hr ago`;
    const d = Math.round(h / 24); return `${d} day${d > 1 ? 's' : ''} ago`;
  };

  // ---------- state ----------
  let cfg = { habits: [], focusTopics: [], workdayStart: '09:30' };
  let data = null;
  const settings = () => ({ name: cfg.name || '', workdayStart: cfg.workdayStart || '09:30', habits: cfg.habits || [], ...store.get('settings', {}) });
  const blankPlan = () => ({ top: [{ t: '', done: false }, { t: '', done: false }, { t: '', done: false }], blocks: [], habits: {}, notes: '', rating: 0, wins: '', better: '' });
  const getPlan = (k = today) => ({ ...blankPlan(), ...store.get('plan:' + k, {}) });
  const savePlan = (p, k = today) => store.set('plan:' + k, p);

  // ---------- header ----------
  function renderHeader() {
    const s = settings();
    const h = new Date().getHours();
    const part = h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening';
    $('#greeting').innerHTML = s.name ? `Good ${part},<br><span class="dim">${esc(s.name)}</span>` : `Good<br><span class="dim">${part}</span>`;
    $('#today-date').textContent = new Date().toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
  }

  function renderMarkets() {
    const el = $('#markets');
    if (!data?.markets?.length) { el.innerHTML = ''; return; }
    const fmt = (n) => n == null ? '—' : n.toLocaleString('en-IN', { maximumFractionDigits: n < 1000 ? 2 : 0 });
    el.innerHTML = data.markets.map((m) => {
      const cls = m.change >= 0 ? 'up' : 'down';
      return `<div class="tick"><div class="l">${esc(m.label)}</div><div class="p">${fmt(m.price)}</div><div class="c ${cls}">${m.change >= 0 ? '▲' : '▼'} ${Math.abs(m.pct ?? 0).toFixed(2)}%</div></div>`;
    }).join('');
  }

  // ---------- shared pieces ----------
  const COLORS = ['c-yellow', 'c-lav', 'c-sage', 'c-pink', 'c-peach', 'c-lilac', 'c-mint'];
  const lesson = () => window.LESSONS[((dayIndex % LESSONS.length) + LESSONS.length) % LESSONS.length];
  const quizToday = () => [0, 1, 2].map((k) => QUIZ[((dayIndex * 3 + k) % QUIZ.length + QUIZ.length) % QUIZ.length]);
  const section = (id) => data?.sections?.find((s) => s.id === id);
  const sectionByTitle = (t) => data?.sections?.find((s) => s.title === t);
  const twoTone = (str) => { const w = String(str).split(' '); const k = Math.ceil(w.length / 2); return `${esc(w.slice(0, k).join(' '))} <span class="dim">${esc(w.slice(k).join(' '))}</span>`; };

  function newsList(items, numbered = false) {
    if (!items?.length) return `<div class="card empty">Headlines will appear after the first refresh.</div>`;
    return `<ul class="news-list">${items.map((it, i) => `
      <li><a href="${esc(it.link)}" target="_blank" rel="noopener">
        ${numbered ? `<span class="n">${i + 1}</span>` : ''}
        <div><div class="t">${esc(it.title)}</div>
        ${it.summary ? `<div class="s">${esc(it.summary)}</div>` : ''}
        <div class="m">${esc(it.source || '')}${it.date ? ' · ' + timeAgo(it.date) : ''}</div></div>
      </a></li>`).join('')}</ul>`;
  }

  const getRead = (k = today) => store.get('read:' + k, {});
  function lessonCard() {
    const l = lesson();
    const tried = !!getRead().leadership;
    return `<div class="card c-lav lesson">
      <div class="tags"><span class="pill">Today's lesson</span><span class="pill">${esc(l.tag)}</span></div>
      <h2 class="big">${twoTone(l.title)}</h2><p>${esc(l.body)}</p>
      <div class="btn-row"><button class="btn" data-reveal>${tried ? '✓ Done today' : 'Try this today ↓'}</button></div>
      <div class="reveal ${tried ? 'open' : ''}"><div class="reveal-inner">→ ${esc(l.action)}
        <div class="btn-row" style="margin-top:10px"><button class="btn ghost" data-read="leadership">${tried ? 'Undo' : 'Mark as done'}</button></div></div></div>
    </div>`;
  }
  document.addEventListener('click', (e) => {
    const r = e.target.closest('[data-reveal]');
    if (r) r.closest('.lesson').querySelector('.reveal').classList.toggle('open');
    const t = e.target.closest('[data-read]');
    if (t) {
      const rd = getRead(); rd[t.dataset.read] = !rd[t.dataset.read]; store.set('read:' + today, rd);
      const v = document.querySelector('.view.active').id.replace('view-', ''); const y = scrollY; renderers[v](); scrollTo(0, y);
    }
  });

  // ---------- follow-ups ----------
  const getFU = () => store.get('followups', []);
  const saveFU = (l) => store.set('followups', l);
  let fuWhen = 0;
  function dueLabel(due) {
    const d = Math.round((Date.parse(due + 'T12:00') - Date.parse(today + 'T12:00')) / 864e5);
    if (d < 0) return `<span class="due late">${-d}d overdue</span>`;
    if (d === 0) return `<span class="due now">Today</span>`;
    if (d === 1) return `<span class="due">Tomorrow</span>`;
    return `<span class="due">${new Date(due + 'T12:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</span>`;
  }
  function followupsCard(all = false) {
    const list = getFU();
    const open = list.filter((f) => !f.done).sort((a, b) => a.due.localeCompare(b.due));
    const shown = all ? open : open.filter((f) => f.due <= today);
    const doneToday = list.filter((f) => f.done && f.doneOn === today);
    const later = open.length - shown.length;
    const opts = [['Today', 0], ['Tomorrow', 1], ['In 3 days', 3], ['Next week', 7]];
    return `<div class="card fu">
      ${shown.length || doneToday.length ? [...shown, ...doneToday].map((f) => `
        <div class="row ${f.done ? 'done' : ''}"><input type="checkbox" class="check" data-fu-done="${f.id}" ${f.done ? 'checked' : ''}>
          <span class="what">${esc(f.text)}</span>${f.done ? '' : dueLabel(f.due)}<button class="x" data-fu-del="${f.id}" aria-label="Remove">×</button></div>`).join('')
        : `<p class="muted">Nobody to chase today${later ? '' : ' — add dealers, clients or quotes to follow up on'}.</p>`}
      ${!all && later ? `<p class="muted" style="margin-top:8px">+ ${later} coming up · <a href="#" data-go="plan" style="text-decoration:underline">see all</a></p>` : ''}
      <form class="add" data-fu-add><input name="t" placeholder="Call dealer about the Pune order…" autocomplete="off"><button class="arrow" aria-label="Add">+</button></form>
      <div class="when">${opts.map(([l, n]) => `<button type="button" data-when="${n}" class="${fuWhen === n ? 'on' : ''}">${l}</button>`).join('')}</div>
    </div>`;
  }
  function bindFollowups(root, rerender) {
    root.querySelectorAll('[data-fu-done]').forEach((el) => el.addEventListener('change', () => {
      const l = getFU(); const f = l.find((x) => x.id === el.dataset.fuDone); f.done = el.checked; f.doneOn = el.checked ? today : null; saveFU(l); rerender();
    }));
    root.querySelectorAll('[data-fu-del]').forEach((el) => el.addEventListener('click', () => { saveFU(getFU().filter((x) => x.id !== el.dataset.fuDel)); rerender(); }));
    root.querySelectorAll('[data-when]').forEach((el) => el.addEventListener('click', () => {
      fuWhen = +el.dataset.when; root.querySelectorAll('[data-when]').forEach((b) => b.classList.toggle('on', b === el));
    }));
    root.querySelectorAll('[data-fu-add]').forEach((form) => form.addEventListener('submit', (e) => {
      e.preventDefault(); const t = form.t.value.trim(); if (!t) return;
      const l = getFU(); l.push({ id: Date.now().toString(36), text: t, due: shift(today, fuWhen), done: false }); saveFU(l); fuWhen = 0; rerender();
    }));
  }

  // ---------- TODAY ----------
  function renderToday() {
    const p = getPlan();
    const L = cfg.todayLayout || {};
    const top = section('top')?.items?.length ? section('top') : section('business');
    const heads = top?.items?.slice(0, L.headlines || 5) || [];
    const set = p.top.filter((t) => t.t.trim());
    const done = set.filter((t) => t.done).length;
    const industry = (L.industrySections || []).map(sectionByTitle).filter((s) => s?.items?.length);
    const world = (L.worldSections || []).map(sectionByTitle).filter((s) => s?.items?.length);
    const worldColors = ['c-sage', 'c-peach', 'c-blue'];

    $('#view-today').innerHTML = `
      <div class="card c-yellow">
        <div class="tags"><span class="pill">Your day</span><span class="pill">${set.length ? `${done}/${set.length} done` : 'Not planned yet'}</span></div>
        <h2 class="big">Today's <span class="dim">3 wins</span></h2>
        ${p.top.map((t, i) => `<div class="row ${t.done ? 'done' : ''}"><input type="checkbox" class="check" data-tdone="${i}" ${t.done ? 'checked' : ''} ${t.t ? '' : 'disabled'}><input type="text" data-ttext="${i}" value="${esc(t.t)}" placeholder="${['The one thing that matters most', 'Second win', 'Third win'][i]}"></div>`).join('')}
        <div class="progress"><span style="width:${set.length ? (done / set.length) * 100 : 0}%"></span></div>
      </div>

      <h3>Follow-ups <button class="more" data-go="plan">All</button></h3>
      ${followupsCard()}

      <h3>${heads.length} things to know <button class="more" data-go="news">All news</button></h3>
      ${heads.length ? `<div class="carousel" id="heads">${heads.map((it, i) => `
        <a class="card slide tap ${COLORS[i % COLORS.length]}" href="${esc(it.link)}" target="_blank" rel="noopener">
          <div><div class="tags"><span class="pill">${esc(it.source || 'News')}</span>${it.date ? `<span class="pill">${timeAgo(it.date)}</span>` : ''}</div>
          <div class="num">0${i + 1}</div><div class="t">${esc(it.title)}</div></div>
          <div class="foot-row"><span class="muted">Tap to read</span><span class="arrow">↗</span></div></a>`).join('')}</div>
        <div class="dots" id="dots">${heads.map((_, i) => `<i class="${i ? '' : 'on'}"></i>`).join('')}</div>` : `<div class="card empty">Headlines appear after the first refresh.</div>`}

      <h3>Grow 1% today</h3>
      ${lessonCard()}

      ${industry.length ? `<h3>Your industry <button class="more" data-go="news">More</button></h3>
        <div class="stack">${industry.map((s, i) => `<div class="card ${['c-ink', 'c-pink', 'c-mint'][i % 3]}">
          <div class="tags"><span class="pill">${s.items.length} ${s.items.length === 1 ? 'story' : 'stories'}</span></div>
          <h2 class="tap" data-go="news" data-sec="${s.id}">${twoTone(s.title)}</h2>
          <ul class="mini">${s.items.slice(0, 2).map((it) => `<li><a href="${esc(it.link)}" target="_blank" rel="noopener"><span>${esc(it.title)}<small>${esc(it.source || '')}${it.date ? ' · ' + timeAgo(it.date) : ''}</small></span><span class="go">↗</span></a></li>`).join('')}</ul>
        </div>`).join('')}</div>` : ''}

      ${world.length ? `<h3>Growth markets</h3>
        <div class="grid2">${world.map((s, i) => `<div class="card tile tap ${worldColors[i % 3]} ${world.length % 2 && i === world.length - 1 ? 'wide' : ''}" data-go="news" data-sec="${s.id}">
          <span class="arrow light corner">↗</span>
          <div><h2>${esc(s.title)}</h2><span class="count">${s.items.length} ${s.items.length === 1 ? 'story' : 'stories'}</span></div>
          <span class="t">${esc(s.items[0].title)}</span></div>`).join('')}</div>` : ''}

      <h3>Sharpen up</h3>
      <div class="card c-ink tap" data-go="learn">
        <div class="tags"><span class="pill">Daily quiz</span><span class="pill">GK · Business · Roofing · Export</span></div>
        <div style="display:flex;justify-content:space-between;align-items:flex-end;gap:12px"><h2 class="big" style="margin:0">4 quick<br><span class="dim">questions</span></h2><span class="arrow light">↗</span></div>
      </div>

      <div class="foot">${data?.updated ? `News updated ${timeAgo(data.updated)}` : 'Waiting for first news refresh'}<br>Google News · Economic Times · Wikipedia</div>`;

    const v = $('#view-today');
    v.querySelectorAll('[data-ttext]').forEach((el) => el.addEventListener('input', () => {
      const pl = getPlan(); pl.top[+el.dataset.ttext].t = el.value; savePlan(pl);
      v.querySelector(`[data-tdone="${el.dataset.ttext}"]`).disabled = !el.value.trim();
    }));
    v.querySelectorAll('[data-ttext]').forEach((el) => el.addEventListener('blur', () => setTimeout(() => {
      if (document.activeElement?.matches?.('#view-today [data-ttext]')) return;
      if ($('#view-today').classList.contains('active')) { const y = scrollY; renderToday(); scrollTo(0, y); }
    }, 50)));
    v.querySelectorAll('[data-tdone]').forEach((cb) => cb.addEventListener('change', () => {
      const pl = getPlan(); pl.top[+cb.dataset.tdone].done = cb.checked; savePlan(pl); const y = scrollY; renderToday(); scrollTo(0, y);
    }));
    bindFollowups(v, () => { const y = scrollY; renderToday(); scrollTo(0, y); });
    const car = $('#heads');
    if (car) car.addEventListener('scroll', () => {
      const i = Math.round(car.scrollLeft / (car.firstElementChild.offsetWidth + 10));
      $('#dots').querySelectorAll('i').forEach((d, j) => d.classList.toggle('on', j === i));
    }, { passive: true });
  }

  // ---------- NEWS ----------
  let newsSec = 'top';
  const getSaved = () => store.get('saved', []);
  const isSaved = (link) => getSaved().some((x) => x.link === link);
  const waIcon = '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.4.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.1.6a2.7 2.7 0 0 0 1.8-1.2 2.2 2.2 0 0 0 .1-1.2c0-.1-.2-.2-.4-.3z"/></svg>';

  function newsTabs() {
    const secs = (data?.sections || []).filter((s) => s.items.length);
    const top = secs.filter((s) => s.id === 'top');
    const focus = secs.filter((s) => s.focus);
    const rest = secs.filter((s) => s.id !== 'top' && !s.focus);
    const saved = { id: 'saved', title: `★ Saved${getSaved().length ? ' ' + getSaved().length : ''}`, items: getSaved() };
    return [...top, saved, ...focus, ...rest];
  }

  function storyList(items, savedView = false) {
    if (!items?.length) return `<div class="card empty">${savedView ? 'Nothing saved yet. Tap ☆ Save on any story to read it later.' : 'No stories here right now.'}</div>`;
    return `<ul class="stories">${items.map((it, i) => `
      <li class="card story ${i === 0 && !savedView ? COLORS[(newsTabs().findIndex((s) => s.id === newsSec)) % COLORS.length] : ''}">
        <a href="${esc(it.link)}" target="_blank" rel="noopener" class="tap">
          <div class="tags"><span class="pill">${esc(it.source || 'News')}</span>${it.date ? `<span class="pill">${timeAgo(it.date)}</span>` : ''}</div>
          <div class="st">${esc(it.title)}</div>
          ${it.summary ? `<p class="muted">${esc(it.summary)}</p>` : ''}
        </a>
        <div class="acts">
          ${savedView ? `<button data-unsave="${i}">Remove</button>` : `<button data-save="${i}" class="${isSaved(it.link) ? 'on' : ''}">${isSaved(it.link) ? '★ Saved' : '☆ Save'}</button>`}
          <button data-wa="${i}">${waIcon} WhatsApp</button>
          <a class="arrow" href="${esc(it.link)}" target="_blank" rel="noopener" aria-label="Open">↗</a>
        </div>
      </li>`).join('')}</ul>`;
  }

  function renderNews() {
    const tabs = newsTabs();
    if (!tabs.find((s) => s.id === newsSec)) newsSec = tabs[0]?.id || 'saved';
    const cur = tabs.find((s) => s.id === newsSec);
    const items = cur?.items || [];
    const title = newsSec === 'top' ? 'Top stories' : newsSec === 'saved' ? 'Saved for later' : cur?.title;

    $('#view-news').innerHTML = `<h1 style="margin:8px 4px 14px">The <span class="dim">news</span></h1>
      <div class="chips" id="news-chips">${tabs.map((s) => `<button class="chip ${s.id === newsSec ? 'on' : ''}" data-sec="${s.id}">${esc(s.title)}</button>`).join('')}</div>
      <div id="news-body">
        <div class="sec-head"><h2>${twoTone(title || '')}</h2><span class="count">${items.length} ${items.length === 1 ? 'story' : 'stories'}</span></div>
        ${storyList(items, newsSec === 'saved')}
        <p class="foot">Swipe left or right to change topic<br>${data?.updated ? `Updated ${timeAgo(data.updated)} · refreshes 5× a day` : ''}</p>
      </div>`;

    const v = $('#view-news');
    const chips = $('#news-chips');
    const on = chips.querySelector('.on'); if (on) chips.scrollLeft = on.offsetLeft - 16;
    chips.querySelectorAll('.chip').forEach((b) => b.addEventListener('click', () => { newsSec = b.dataset.sec; renderNews(); window.scrollTo({ top: 0 }); }));
    v.querySelectorAll('[data-save]').forEach((b) => b.addEventListener('click', () => {
      const it = items[+b.dataset.save]; let l = getSaved();
      if (isSaved(it.link)) l = l.filter((x) => x.link !== it.link); else l.unshift({ ...it, savedAt: new Date().toISOString() });
      store.set('saved', l); const y = scrollY; renderNews(); scrollTo(0, y);
    }));
    v.querySelectorAll('[data-unsave]').forEach((b) => b.addEventListener('click', () => {
      const it = items[+b.dataset.unsave]; store.set('saved', getSaved().filter((x) => x.link !== it.link)); const y = scrollY; renderNews(); scrollTo(0, y);
    }));
    v.querySelectorAll('[data-wa]').forEach((b) => b.addEventListener('click', () => {
      const it = items[+b.dataset.wa];
      window.open('https://wa.me/?text=' + encodeURIComponent(`${it.title}\n${it.link}`), '_blank');
    }));
    // swipe between topics
    const body = $('#news-body'); let sx = 0, sy = 0;
    body.addEventListener('touchstart', (e) => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
    body.addEventListener('touchend', (e) => {
      const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
      if (Math.abs(dx) < 70 || Math.abs(dy) > 50) return;
      const i = tabs.findIndex((s) => s.id === newsSec) + (dx < 0 ? 1 : -1);
      if (tabs[i]) { newsSec = tabs[i].id; renderNews(); window.scrollTo({ top: 0 }); }
    }, { passive: true });
  }

  // ---------- LEARN ----------
  const pick = (bank, salt = 0) => bank[(((dayIndex + salt) % bank.length) + bank.length) % bank.length];
  const BIZ = /SEBI|RBI|repo|Nifty|GDP|bear market|IPO|EBITDA|inflation|UPI|capitali|P\/E|Wealth of Nations|GST|CAGR|unicorn|Make in India|ROI|Infosys|fiscal|liquidity|break-even|SIP|B2B|diversification|compound interest|FDI|balance sheet|MSME|stock split|brand equity|gross margin|startup|currency/i;
  function quizMixed() {
    const biz = QUIZ.filter((q) => BIZ.test(q.q)), gk = QUIZ.filter((q) => !BIZ.test(q.q));
    return [
      { ...pick(gk), cat: 'General knowledge' },
      { ...pick(biz), cat: 'Business & money' },
      { ...pick(window.QUIZ_INDUSTRY || []), cat: 'Roofing know-how' },
      { ...pick(window.QUIZ_EXPORT || []), cat: 'Export & trade' },
    ].filter((q) => q.q);
  }
  const week = Math.floor((dayIndex + 3) / 7); // weeks start Monday
  const weekday = ((dayIndex + 3) % 7 + 7) % 7; // 0 = Monday
  const book = () => pick(window.BOOKS || [], 0) && BOOKS[((week % BOOKS.length) + BOOKS.length) % BOOKS.length];

  function learningStats() {
    const days = new Set(); let right = 0, total = 0, lessons = 0;
    const qs = {};
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k.startsWith('dc:read:')) { const r = store.get(k.slice(3), {}); const n = Object.values(r).filter(Boolean).length; lessons += n; if (n) days.add(k.slice(8)); }
      if (k.startsWith('dc:quiz2:')) { const d = k.slice(9); const a = store.get(k.slice(3), {}); qs[d] = a; if (Object.keys(a).length) days.add(d); }
    }
    // accuracy is based on answers stored with correctness
    Object.values(qs).forEach((a) => Object.values(a).forEach((v) => { total++; if (v && v.ok) right++; }));
    let streak = 0, k = today;
    if (!days.has(k)) k = shift(k, -1);
    while (days.has(k)) { streak++; k = shift(k, -1); }
    return { days, streak, lessons, acc: total ? Math.round((right / total) * 100) : null };
  }

  function readCard({ key, color, label, item, bodyKey = 'body' }) {
    const done = !!getRead()[key];
    return `<div class="card ${color} lesson">
      <div class="tags"><span class="pill">${esc(label)}</span><span class="pill">${esc(item.tag)}</span>${done ? '<span class="pill">✓ Read</span>' : ''}</div>
      <h2 class="big">${twoTone(item.title)}</h2><p>${esc(item[bodyKey])}</p>
      <div class="btn-row"><button class="btn" data-reveal>${item.action ? 'Try this today ↓' : 'Why it matters ↓'}</button></div>
      <div class="reveal ${done ? 'open' : ''}"><div class="reveal-inner">→ ${esc(item.action || item.why)}
        <div class="btn-row" style="margin-top:10px"><button class="btn ghost" data-read="${key}">${done ? 'Undo' : 'Mark as read'}</button></div></div></div>
    </div>`;
  }

  function renderLearn() {
    const qs = quizMixed();
    const answers = store.get('quiz2:' + today, {});
    const answered = Object.keys(answers).length;
    const score = Object.values(answers).filter((a) => a.ok).length;
    const w = data?.wiki;
    const st = learningStats();
    const r = getRead();
    const tasks = ['leadership', 'industry', 'export', 'word', 'book'];
    const doneToday = tasks.filter((t) => r[t]).length + (answered === qs.length ? 1 : 0);
    const b = book();
    const word = pick(window.WORDS || [{}]);
    const heat = [...Array(28)].map((_, i) => shift(today, i - 27));

    $('#view-learn').innerHTML = `<h1 style="margin:8px 4px 14px">Keep <span class="dim">learning</span></h1>

      <div class="card c-ink">
        <div class="tags"><span class="pill">Your progress</span><span class="pill">${doneToday}/6 today</span></div>
        <div style="display:flex;align-items:flex-end;justify-content:space-between;gap:12px">
          <div><div class="stat-big">${st.streak}</div><div class="muted">day streak${st.streak >= 3 ? ' 🔥' : ''}</div></div>
          <div class="heat">${heat.map((d) => `<i class="${st.days.has(d) ? 'on' : ''} ${d === today ? 'today' : ''}"></i>`).join('')}</div>
        </div>
        <div class="stats">
          <div><b>${st.days.size}</b><span>days learned</span></div>
          <div><b>${st.lessons}</b><span>lessons read</span></div>
          <div><b>${st.acc == null ? '—' : st.acc + '%'}</b><span>quiz accuracy</span></div>
        </div>
        <div class="progress" style="background:rgba(255,255,255,.15)"><span style="background:#fdf06a;width:${(doneToday / 6) * 100}%"></span></div>
      </div>

      <h3>Today's lessons</h3>
      ${readCard({ key: 'leadership', color: 'c-lav', label: 'Business & leadership', item: lesson() })}
      ${readCard({ key: 'industry', color: 'c-sage', label: 'Roofing know-how', item: pick(window.INDUSTRY || []) })}
      ${readCard({ key: 'export', color: 'c-peach', label: 'Export playbook', item: pick(window.EXPORT || []) })}

      <h3>Word of the day</h3>
      <div class="card c-yellow">
        <div class="tags"><span class="pill">${esc(word.t || '')}</span>${r.word ? '<span class="pill">✓ Learned</span>' : ''}</div>
        <div class="word">${esc(word.w || '')}</div>
        <p style="font-size:17px;font-weight:600">${esc(word.m || '')}</p>
        <p class="muted" style="font-style:italic">“${esc(word.ex || '')}”</p>
        <div class="btn-row"><button class="btn ${r.word ? 'ghost' : ''}" data-read="word">${r.word ? 'Undo' : 'Got it'}</button></div>
      </div>

      <h3>Daily quiz ${answered === qs.length ? `<span class="count">${score}/${qs.length}</span>` : `<span class="count">${answered}/${qs.length}</span>`}</h3>
      ${qs.map((q, i) => {
        const picked = answers[i]?.o;
        return `<div class="card"><div class="tags"><span class="pill">${esc(q.cat)}</span></div><div class="quiz-q">${esc(q.q)}</div>
          ${q.o.map((o, j) => {
            let cls = '';
            if (picked != null) { if (j === q.a) cls = 'right'; else if (j === picked) cls = 'wrong'; }
            return `<button class="opt ${cls}" data-q="${i}" data-o="${j}" ${picked != null ? 'disabled' : ''}>${esc(o)}</button>`;
          }).join('')}
          ${picked != null ? `<div class="explain">${picked === q.a ? '✓ Correct. ' : '✗ Not quite. '}${esc(q.e)}</div>` : ''}</div>`;
      }).join('')}

      ${b ? `<h3>Book of the week</h3>
      <div class="card c-pink">
        <div class="tags"><span class="pill">Day ${weekday + 1} of 7</span>${r.book ? '<span class="pill">✓ Read</span>' : ''}</div>
        <h2 class="big">${esc(b.title)}<br><span class="dim">${esc(b.author)}</span></h2>
        <p style="font-size:17px;font-weight:600;line-height:1.4">${esc(b.ideas[weekday])}</p>
        ${weekday ? `<details class="earlier"><summary>Earlier this week (${weekday})</summary><ol>${b.ideas.slice(0, weekday).map((x) => `<li>${esc(x)}</li>`).join('')}</ol></details>` : ''}
        <div class="btn-row"><button class="btn ${r.book ? 'ghost' : ''}" data-read="book">${r.book ? 'Undo' : 'Mark as read'}</button></div>
      </div>` : ''}

      ${w?.featured ? `<h3>Read something new</h3>
        <a class="card wiki tap" href="${esc(w.featured.url)}" target="_blank" rel="noopener">
          ${w.featured.image ? `<img src="${esc(w.featured.image)}" alt="" loading="lazy">` : ''}
          <div><div class="tags"><span class="pill">Wikipedia · article of the day</span></div><h2 style="font-size:21px">${esc(w.featured.title)}</h2>
          <p class="muted">${esc((w.featured.extract || '').slice(0, 240))}${(w.featured.extract || '').length > 240 ? '…' : ''}</p></div></a>` : ''}

      ${w?.inTheNews?.length ? `<h3>The world in brief</h3><div class="card"><ul class="otd">${w.inTheNews.map((n) => `<li><b>•</b><span>${esc(n.text)}</span></li>`).join('')}</ul></div>` : ''}

      ${w?.onThisDay?.length ? `<h3>On this day</h3><div class="card"><ul class="otd">${w.onThisDay.map((e) => `<li><b>${e.year}</b><span>${esc(e.text)}</span></li>`).join('')}</ul></div>` : ''}
      <div class="foot">Lessons, word and quiz change daily · Book changes weekly<br>Articles from Wikipedia (CC BY-SA)</div>`;

    $('#view-learn').querySelectorAll('.opt').forEach((btn) => btn.addEventListener('click', () => {
      const a = store.get('quiz2:' + today, {}); const q = qs[+btn.dataset.q];
      a[btn.dataset.q] = { o: +btn.dataset.o, ok: +btn.dataset.o === q.a }; store.set('quiz2:' + today, a);
      const y = window.scrollY; renderLearn(); window.scrollTo(0, y);
    }));
  }

  // ---------- PLAN ----------
  function streak(habit) {
    let n = 0, k = today;
    if (!getPlan(k).habits[habit]) k = shift(k, -1); // today not done yet doesn't break streak
    while (getPlan(k).habits[habit]) { n++; k = shift(k, -1); }
    return n;
  }

  function template(start) {
    const [h0, m0] = start.split(':').map(Number);
    let t = h0 * 60 + m0;
    const fmt = (x) => `${String(Math.floor(x / 60) % 24).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`;
    const plan = [['Deep work: #1', 120], ['Calls & email', 30], ['Team check-in', 30], ['Lunch', 45], ['Meetings / #2', 90], ['Admin & follow-ups', 45], ['Review & plan', 15]];
    return plan.map(([task, mins]) => { const b = { time: fmt(t), task, done: false }; t += mins; return b; });
  }

  function renderPlan() {
    const p = getPlan();
    const s = settings();
    const y = getPlan(shift(today, -1));
    const carry = y.top.filter((t) => t.t && !t.done);
    const week = [...Array(7)].map((_, i) => {
      const k = shift(today, i - 6); const pl = getPlan(k); const set = pl.top.filter((t) => t.t);
      return { k, pct: set.length ? set.filter((t) => t.done).length / set.length : 0, d: new Date(k + 'T12:00').toLocaleDateString('en-IN', { weekday: 'narrow' }) };
    });

    $('#view-plan').innerHTML = `<h1 style="margin:8px 4px 6px">Plan <span class="dim">your day</span></h1>
      <h3>Top 3 wins ${carry.length && !p.top.some((t) => t.t) ? `<button class="more" id="carry">Carry over ${carry.length} from yesterday</button>` : ''}</h3>
      <div class="card c-yellow">${p.top.map((t, i) => `<div class="row ${t.done ? 'done' : ''}"><input type="checkbox" class="check" data-tdone="${i}" ${t.done ? 'checked' : ''}><input type="text" data-ttext="${i}" placeholder="${['The one thing that matters most', 'Second priority', 'Third priority'][i]}" value="${esc(t.t)}"></div>`).join('')}</div>

      <h3>Follow-ups</h3>
      ${followupsCard(true)}

      <h3>Time blocks ${!p.blocks.length ? `<button class="more" id="tpl">Use template</button>` : ''}</h3>
      <div class="card" id="blocks">${p.blocks.length ? p.blocks.map((b, i) => `<div class="row ${b.done ? 'done' : ''}"><input type="checkbox" class="check" data-bdone="${i}" ${b.done ? 'checked' : ''}><input type="time" data-btime="${i}" value="${esc(b.time)}"><input type="text" data-btext="${i}" value="${esc(b.task)}" placeholder="What will you do?"><button class="x" data-bdel="${i}" aria-label="Remove">×</button></div>`).join('') : `<p class="muted">Give your work a time slot. Tap "Use template" for a ready-made day starting ${esc(s.workdayStart)}.</p>`}
        <div class="btn-row"><button class="btn ghost" id="addblock">+ Add block</button></div></div>

      <h3>Habits</h3>
      <div class="card">${s.habits.length ? s.habits.map((h) => { const st = streak(h); return `<label class="row"><input type="checkbox" class="check" data-habit="${esc(h)}" ${p.habits[h] ? 'checked' : ''}><span style="flex:1;padding:8px 0">${esc(h)}</span>${st ? `<span class="streak">🔥 ${st} day${st > 1 ? 's' : ''}</span>` : ''}</label>`; }).join('') : '<p class="muted">Add habits in Settings.</p>'}</div>

      <h3>Notes</h3>
      <div class="card"><textarea id="notes" placeholder="Ideas, calls to make, things to remember…">${esc(p.notes)}</textarea></div>

      <h3>End-of-day review</h3>
      <div class="card">
        <div class="label">How did today go?</div>
        <div class="stars">${[1, 2, 3, 4, 5].map((n) => `<button data-rate="${n}" class="${p.rating >= n ? 'on' : ''}">${n}</button>`).join('')}</div>
        <div class="label">Wins today</div><textarea id="wins" placeholder="What went well, however small?">${esc(p.wins)}</textarea>
        <div class="label">What would I do differently?</div><textarea id="better" placeholder="One lesson for tomorrow">${esc(p.better)}</textarea>
        <div class="label">Tomorrow's #1 priority</div>
        <div class="field"><input type="text" id="tomorrow" placeholder="Set it now, start fresh tomorrow" value="${esc(getPlan(shift(today, 1)).top[0].t)}"></div>
      </div>

      <h3>Last 7 days</h3>
      <div class="card"><div style="display:flex;gap:8px;align-items:flex-end;height:70px">${week.map((w) => `<div style="flex:1;text-align:center"><div style="height:50px;display:flex;align-items:flex-end"><div style="width:100%;border-radius:6px;background:${w.k === today ? 'var(--accent)' : 'color-mix(in srgb, var(--accent) 45%, var(--chip))'};height:${Math.max(4, w.pct * 50)}px"></div></div><div class="muted" style="font-size:11px;margin-top:4px">${w.d}</div></div>`).join('')}</div>
      <p class="muted" style="margin-top:8px">Share of top priorities completed each day.</p></div>`;

    const v = $('#view-plan');
    bindFollowups(v, () => { const y = window.scrollY; renderPlan(); window.scrollTo(0, y); });
    const upd = (fn, rerender = false) => { const pl = getPlan(); fn(pl); savePlan(pl); if (rerender) { const y = window.scrollY; renderPlan(); window.scrollTo(0, y); } };
    v.querySelectorAll('[data-ttext]').forEach((el) => el.addEventListener('input', () => upd((pl) => { pl.top[+el.dataset.ttext].t = el.value; })));
    v.querySelectorAll('[data-tdone]').forEach((el) => el.addEventListener('change', () => upd((pl) => { pl.top[+el.dataset.tdone].done = el.checked; }, true)));
    v.querySelectorAll('[data-btext]').forEach((el) => el.addEventListener('input', () => upd((pl) => { pl.blocks[+el.dataset.btext].task = el.value; })));
    v.querySelectorAll('[data-btime]').forEach((el) => el.addEventListener('change', () => upd((pl) => { pl.blocks[+el.dataset.btime].time = el.value; pl.blocks.sort((a, b) => a.time.localeCompare(b.time)); }, true)));
    v.querySelectorAll('[data-bdone]').forEach((el) => el.addEventListener('change', () => upd((pl) => { pl.blocks[+el.dataset.bdone].done = el.checked; }, true)));
    v.querySelectorAll('[data-bdel]').forEach((el) => el.addEventListener('click', () => upd((pl) => { pl.blocks.splice(+el.dataset.bdel, 1); }, true)));
    v.querySelectorAll('[data-habit]').forEach((el) => el.addEventListener('change', () => upd((pl) => { pl.habits[el.dataset.habit] = el.checked; }, true)));
    v.querySelectorAll('[data-rate]').forEach((el) => el.addEventListener('click', () => upd((pl) => { pl.rating = +el.dataset.rate; }, true)));
    ['notes', 'wins', 'better'].forEach((id) => $('#' + id).addEventListener('input', (e) => upd((pl) => { pl[id] = e.target.value; })));
    $('#tomorrow').addEventListener('input', (e) => { const k = shift(today, 1); const pl = getPlan(k); pl.top[0].t = e.target.value; savePlan(pl, k); });
    $('#addblock').addEventListener('click', () => upd((pl) => { const last = pl.blocks.at(-1); pl.blocks.push({ time: last ? last.time : s.workdayStart, task: '', done: false }); }, true));
    $('#tpl')?.addEventListener('click', () => upd((pl) => { pl.blocks = template(s.workdayStart); }, true));
    $('#carry')?.addEventListener('click', () => upd((pl) => { carry.slice(0, 3).forEach((t, i) => { pl.top[i] = { t: t.t, done: false }; }); }, true));
  }

  // ---------- SETTINGS ----------
  function renderSettings() {
    const s = settings();
    $('#view-settings').innerHTML = `<h1 style="margin:8px 4px 14px">Settings</h1>
      <div class="card">
        <div class="label">Your name</div><div class="field"><input type="text" id="s-name" value="${esc(s.name)}" placeholder="For your greeting"></div>
        <div class="label">Workday starts at</div><div class="field"><input type="time" id="s-start" value="${esc(s.workdayStart)}"></div>
        <div class="label">Daily habits (one per line)</div><textarea id="s-habits" rows="5">${esc(s.habits.join('\n'))}</textarea>
        <div class="btn-row"><button class="btn" id="s-save">Save</button><button class="btn ghost" data-go="today">Back</button></div>
      </div>
      <h3>Privacy</h3>
      <div class="card"><p class="muted">${store.get('pin') ? 'After the swipe, the app asks for your PIN.' : 'Swipe up to open. Add a PIN if you want extra privacy.'}</p>
        <div class="btn-row">${store.get('pin') ? '<button class="btn" id="s-lock">Lock now</button><button class="btn ghost" id="s-pin">Change PIN</button><button class="btn ghost" id="s-nopin">Remove PIN</button>' : '<button class="btn" id="s-pin">Set a PIN</button>'}</div></div>
      <h3>Your data</h3>
      <div class="card"><p class="muted">Plans, notes and habits are saved only on this device. Make a backup now and then.</p>
        <div class="btn-row"><button class="btn ghost" id="s-export">Download backup</button><label class="btn ghost" style="cursor:pointer">Restore backup<input type="file" id="s-import" accept="application/json" hidden></label></div></div>
      <h3>Install on your phone</h3>
      <div class="card"><p><b>iPhone:</b> open in Safari → Share → <i>Add to Home Screen</i>.</p><p><b>Android:</b> open in Chrome → ⋮ menu → <i>Install app</i> or <i>Add to Home screen</i>.</p></div>
      <div class="foot">Daily Coach · made with love 🧡</div>`;

    $('#s-save').addEventListener('click', () => {
      store.set('settings', { name: $('#s-name').value.trim(), workdayStart: $('#s-start').value || '09:30', habits: $('#s-habits').value.split('\n').map((x) => x.trim()).filter(Boolean) });
      renderHeader(); go('today');
    });
    $('#s-lock')?.addEventListener('click', () => showLock('stack'));
    $('#s-pin')?.addEventListener('click', () => { showLock('set'); });
    $('#s-nopin')?.addEventListener('click', () => { store.set('pin', null); renderSettings(); });
    $('#s-export').addEventListener('click', () => {
      const dump = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith('dc:')) dump[k] = localStorage.getItem(k); }
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(dump)], { type: 'application/json' }));
      a.download = `daily-coach-backup-${today}.json`; a.click();
    });
    $('#s-import').addEventListener('change', async (e) => {
      try { const dump = JSON.parse(await e.target.files[0].text()); Object.entries(dump).forEach(([k, v]) => k.startsWith('dc:') && localStorage.setItem(k, v)); location.reload(); }
      catch { e.target.value = ''; $('#s-export').insertAdjacentHTML('afterend', '<span class="muted">That file could not be read.</span>'); }
    });
  }

  // ---------- OPENING SCREEN: CARD STACK (+ optional PIN) ----------
  async function hash(pin) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('daily-coach:' + pin));
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  const lockEl = $('#lock');
  let lockMode = null;

  function todaySummary() {
    const p = getPlan();
    const wins = p.top.filter((t) => t.t.trim());
    const left = wins.filter((t) => !t.done).length;
    const fu = getFU().filter((f) => !f.done && f.due <= today).length;
    const heads = (section('top')?.items || []).slice(0, 5).length;
    const a = wins.length ? `${left} win${left === 1 ? '' : 's'} to go` : 'Plan 3 wins';
    const b = fu ? `${fu} follow-up${fu === 1 ? '' : 's'}` : 'No follow-ups due';
    return { a, b, heads, lessonTitle: lesson().title };
  }

  function showLock(mode) {
    lockMode = mode;
    const s = settings();
    const h = new Date().getHours();
    const hi = mode === 'welcome' ? 'Hello,' : h < 12 ? 'Good<br>morning,' : h < 17 ? 'Good<br>afternoon,' : 'Good<br>evening,';
    $('#lock-date').textContent = new Date().toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
    $('#lock-title').innerHTML = `${hi}<br><span class="dim">${esc(s.name || 'there')}</span>`;
    lockEl.hidden = false; lockEl.classList.remove('leaving'); document.body.style.overflow = 'hidden';
    if (mode === 'set' || mode === 'pin') return pinPad(mode === 'set' ? 'set' : 'unlock');

    const sm = todaySummary();
    const top = mode === 'welcome'
      ? `<span class="pill">A gift for you</span>
         <p class="gift-text">${esc(cfg.giftMessage || '')}</p>${cfg.giftFrom ? `<span class="mono-s">— ${esc(cfg.giftFrom)}</span>` : ''}`
      : `<span class="pill">Today</span>
         <div class="sum">${esc(sm.a)},<br>${esc(sm.b)}<br><span class="sum-dim">+ ${esc(sm.lessonTitle)}</span></div>`;
    $('#lock-body').innerHTML = `
      <div class="stack-wrap">
        <div class="scard back c-pink"><span class="pill">Learn</span></div>
        <div class="scard mid c-lav"><span class="pill">${sm.heads ? sm.heads + ' things to know' : 'The news'}</span></div>
        <div class="scard topc c-yellow" id="swipe-card" role="button" tabindex="0" aria-label="Swipe up or press Enter to open">
          ${top}
          <div class="swipe-hint"><span class="mono-s">↑ Swipe up${mode === 'welcome' ? ' to begin' : ''}</span><span class="nudge">↑</span></div>
        </div>
      </div>`;
    bindSwipe($('#swipe-card'));
  }

  function bindSwipe(card) {
    let sy = null, sx = 0, t0 = 0, dy = 0;
    const done = () => {
      card.style.transition = 'transform .45s cubic-bezier(.2,.8,.2,1), opacity .45s';
      card.style.transform = 'translateY(-120vh) rotate(-14deg)';
      lockEl.querySelector('.mid').classList.add('fly'); lockEl.querySelector('.back').classList.add('fly2');
      setTimeout(afterSwipe, 380);
    };
    card.addEventListener('pointerdown', (e) => { e.preventDefault(); sy = e.clientY; sx = e.clientX; t0 = performance.now(); dy = 0; card.style.transition = 'none'; card.setPointerCapture(e.pointerId); });
    card.addEventListener('pointermove', (e) => {
      if (sy == null) return;
      dy = e.clientY - sy; const dx = e.clientX - sx;
      const y = dy < 0 ? dy : dy * 0.25;
      card.style.transform = `translate(${dx * 0.15}px, ${y}px) rotate(${y / 25}deg)`;
    });
    const end = () => {
      if (sy == null) return; sy = null;
      const v = dy / Math.max(1, performance.now() - t0);
      if (dy < -90 || v < -0.6) done();
      else { card.style.transition = 'transform .4s cubic-bezier(.3,1.4,.5,1)'; card.style.transform = 'none'; }
    };
    card.addEventListener('pointerup', end); card.addEventListener('pointercancel', end);
    card.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowUp') { e.preventDefault(); done(); } });
  }

  function afterSwipe() {
    if (lockMode === 'welcome') store.set('onboarded', true);
    if (store.get('pin')) return pinPad('unlock');
    unlock();
  }

  function pinPad(mode) {
    let entry = '', first = null;
    const label = { set: 'Choose a 4-digit PIN', unlock: 'Enter your PIN' }[mode];
    $('#lock-body').innerHTML = `
      <div class="pin-label" id="pin-label">${label}</div>
      <div class="pin-dots" id="pin-dots"><i></i><i></i><i></i><i></i></div>
      <div class="keypad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button data-k="${n}">${n}</button>`).join('')}
        <button class="ghost" data-k="alt">${mode === 'unlock' ? 'Forgot' : 'Cancel'}</button><button data-k="0">0</button><button class="ghost" data-k="del">⌫</button></div>`;
    const dots = () => $('#pin-dots').querySelectorAll('i').forEach((d, i) => d.classList.toggle('on', i < entry.length));
    const say = (t, err) => { const l = $('#pin-label'); l.textContent = t; l.classList.toggle('err', !!err); };
    const fail = (t) => { say(t, true); const d = $('#pin-dots'); d.classList.remove('shake'); void d.offsetWidth; d.classList.add('shake'); entry = ''; setTimeout(dots, 300); };
    $('#lock-body').querySelectorAll('[data-k]').forEach((b) => b.addEventListener('click', async () => {
      const k = b.dataset.k;
      if (k === 'del') { entry = entry.slice(0, -1); return dots(); }
      if (k === 'alt') {
        if (mode === 'set') return unlock();
        $('#pin-label').innerHTML = 'Reset PIN? Your plans stay safe. <button class="link" style="display:inline;margin:0" id="r-yes">Yes, reset</button>';
        $('#r-yes').onclick = () => { store.set('pin', null); unlock(); };
        return;
      }
      if (entry.length >= 4) return;
      entry += k; dots();
      if (entry.length < 4) return;
      await new Promise((r) => setTimeout(r, 120));
      if (mode === 'unlock') {
        if (await hash(entry) === store.get('pin')) unlock(); else fail('Wrong PIN, try again');
      } else if (first == null) { first = entry; entry = ''; dots(); say('Enter it once more'); }
      else if (entry === first) { store.set('pin', await hash(entry)); unlock(); }
      else { first = null; fail("PINs didn't match, choose again"); }
    }));
  }

  function unlock() {
    store.set('lastActive', Date.now());
    lockEl.classList.add('leaving');
    setTimeout(() => { lockEl.hidden = true; lockEl.classList.remove('leaving'); document.body.style.overflow = ''; }, 300);
    renderHeader();
    const v = document.querySelector('.view.active').id.replace('view-', ''); renderers[v]();
  }
  function checkLock() {
    if (!store.get('onboarded', false)) return showLock('welcome');
    const idle = Date.now() - store.get('lastActive', 0);
    if (idle > (cfg.lockAfterMinutes ?? 10) * 60000) showLock('stack');
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { if (lockEl.hidden) store.set('lastActive', Date.now()); }
    else if (lockEl.hidden) checkLock();
  });

  // ---------- navigation ----------
  const renderers = { today: renderToday, news: renderNews, learn: renderLearn, plan: renderPlan, settings: renderSettings };
  function go(view, sec) {
    if (sec) newsSec = sec;
    document.querySelectorAll('.view').forEach((v) => v.classList.toggle('active', v.id === 'view-' + view));
    document.body.dataset.view = view;
    document.querySelectorAll('.tabs button').forEach((b) => b.classList.toggle('on', b.dataset.view === view));
    $('#markets').style.display = (view === 'today' || view === 'news') && cfg.markets?.length ? '' : 'none';
    renderers[view]();
    window.scrollTo({ top: 0 });
  }
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-go], .tabs button');
    if (!t) return;
    if (t.dataset.view) go(t.dataset.view); else go(t.dataset.go, t.dataset.sec);
  });
  $('#open-settings').addEventListener('click', () => go('settings'));

  // ---------- boot ----------
  async function load() {
    const bust = `?t=${Math.floor(Date.now() / 6e5)}`;
    try { cfg = { ...cfg, ...(await (await fetch('config.json' + bust)).json()) }; } catch {}
    try { data = await (await fetch('data/today.json' + bust)).json(); } catch {}
    if (cfg.appName) document.title = cfg.appName;
    renderHeader(); renderMarkets();
    const active = document.querySelector('.view.active').id.replace('view-', '');
    renderers[active]();
  }
  renderHeader(); renderToday();
  showLock(store.get('onboarded', false) ? 'stack' : 'welcome');
  load().then(() => { if (!lockEl.hidden && $('#swipe-card')) showLock(lockMode); }); // refresh with real news count and gift text
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { if (ymd(new Date()) !== today) location.reload(); else load(); } });
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
