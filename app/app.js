// 교육자료 홈페이지 화면 동작. 서버 없이 휴대폰(브라우저) 안에 이름별로 저장한다.
// 저장 열쇠: g:users(이름 목록) · g:user(지금 이름) · g:fs(글자 크기) · g:d:<이름>(진도·다시 볼 대목·복습·코스).
(() => {
  'use strict';
  const D = window.GUIDE || { places: [], notes: [], pairs: [] };
  const ROOT = document.querySelector('meta[name="g-root"]')?.content ?? '';
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const url = (p) => ROOT + p;
  const placeById = Object.fromEntries(D.places.map((p) => [p.id, p]));
  const placeHref = (p, sec) => url(`${p.doc}/${sec ? `#${sec}` : (p.anchor ? `#${p.anchor}` : '')}`);
  // 지역 탭: 정한 순서대로, 자료가 있는 지역만(새 지역은 뒤에 붙는다).
  const AREA_ORDER = ['서울', '서울 밖', '부산', '부산 근교'];
  const AREAS = (() => {
    const have = [...new Set(D.places.map((p) => p.area))];
    return [...AREA_ORDER.filter((a) => have.includes(a)), ...have.filter((a) => !AREA_ORDER.includes(a))];
  })();
  const SEARCH_SVG = '<svg viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/></svg>';
  const nameHit = (p, q) => p.title.toLowerCase().includes(q);
  // 식사 노트 연결: 묶음 제목에 이름이 있는 곳은 그 묶음(near), 나머지는 지역 식사 노트, 노트가 없는 지역은 없음.
  const F = D.food || { groups: {}, near: {}, region: {}, docs: {} };
  function foodOf(p) {
    const g = F.near[p.id];
    if (g && F.groups[g]) { const [doc, id] = g.split('#'); return { near: true, g, href: url(`${doc}/#${id}`), t: F.groups[g].t }; }
    const doc = F.region[p.area];
    return doc ? { near: false, href: url(`${doc}/`), t: F.docs[doc] || '식사 노트' } : null;
  }
  const daysSince = (d, now = Date.now()) => {
    const m = String(d || '').match(/(\d{4})-(\d{2})-(\d{2})/);
    return m ? (now - new Date(+m[1], m[2] - 1, +m[3])) / 864e5 : Infinity;
  };
  // '과/와': 받침이 있으면 '과'. 괄호 속 영문은 떼고 보고, 끝이 숫자면 읽는 소리로 정한다.
  const gwa = (s) => {
    const t = String(s).replace(/\s*\([^)]*\)\s*$/, '');
    const ch = t.charCodeAt(t.length - 1);
    if (ch >= 0xac00 && ch <= 0xd7a3) return (ch - 0xac00) % 28 ? '과' : '와';
    return /[013678]$/.test(t) ? '과' : '와';
  };

  // ---------- 저장 ----------
  const ls = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 저장 공간 없음 */ } },
  };
  let user = ls.get('g:user', null);
  const blank = () => ({ prog: {}, last: null, marks: [], known: {}, course: { items: [], cut: '' } });
  let data = user ? { ...blank(), ...ls.get(`g:d:${user}`, {}) } : blank();
  const save = () => { if (user) ls.set(`g:d:${user}`, data); };
  const readOf = (p) => (data.prog[p.id]?.read || []).filter((id) => p.secs.some((s) => s.id === id));

  // ---------- 글자 크기(가가) ----------
  const applyFs = () => { document.documentElement.dataset.fs = String(ls.get('g:fs', 0)); };
  applyFs();
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.g-fsbtn')) return;
    ls.set('g:fs', (ls.get('g:fs', 0) + 1) % 3); applyFs();
    toast(['글자 보통', '글자 크게', '글자 아주 크게'][ls.get('g:fs', 0)]);
  });

  // ---------- 공통 조각 ----------
  const RIBBON = '<svg class="g-ribbon" viewBox="0 0 22 28"><path d="M0 0h22v28l-11-7-11 7z"/></svg>';
  function toast(msg) {
    $('.g-toast')?.remove();
    const t = Object.assign(document.createElement('div'), { className: 'g-toast', textContent: msg });
    document.body.append(t); setTimeout(() => t.remove(), 1600);
  }
  function sheet(html, onReady) {
    const bg = document.createElement('div');
    bg.className = 'g-sheetbg';
    bg.innerHTML = `<div class="g-sheet" role="dialog" aria-modal="true">${html}</div>`;
    const close = () => bg.remove();
    bg.addEventListener('click', (e) => { if (e.target === bg && !bg.dataset.lock) close(); });
    document.body.append(bg);
    onReady?.($('.g-sheet', bg), close, bg);
    return close;
  }

  // ---------- 누가 공부하나(이름 고르기) ----------
  function pickUser(force) {
    const names = ls.get('g:users', []);
    sheet(`<h2>누가 공부하나요?</h2><p>진도와 표시는 이 휴대폰 안에 이름별로 따로 저장됩니다. 비밀번호는 없습니다.</p>
      <div class="opts">${names.map((n) => `<button class="opt" type="button" data-n="${esc(n)}">${esc(n)}${n === user ? ' · 지금' : ''}</button>`).join('')}</div>
      <form class="new"><input name="n" maxlength="12" placeholder="새 이름 (예: 아내)" autocomplete="off"><button class="g-btn square" type="submit">시작</button></form>`,
    (el, close, bg) => {
      if (!force) bg.dataset.lock = '1';
      const use = (n) => {
        n = n.trim(); if (!n) return;
        if (!names.includes(n)) { names.push(n); ls.set('g:users', names); }
        user = n; ls.set('g:user', n);
        data = { ...blank(), ...ls.get(`g:d:${n}`, {}) };
        close(); render();
      };
      $$('.opt', el).forEach((b) => b.addEventListener('click', () => use(b.dataset.n)));
      $('form', el).addEventListener('submit', (e) => { e.preventDefault(); use(e.target.n.value); });
    });
  }
  document.addEventListener('click', (e) => { if (e.target.closest('.g-who')) pickUser(true); });

  // ---------- 화면 그리기 ----------
  const main = $('#g-main');
  const screen = main?.dataset.screen;
  const head = (title, cls = 'bar') => `<div class="g-head"><h1 class="g-title ${cls}">${title}</h1><span>${user ? `<button class="g-who" type="button">${esc(user)} · 바꾸기</button>` : ''}<button class="g-fsbtn" type="button" aria-label="글자 크기">가<small>가</small></button></span></div>`;
  const progOf = (p) => `${readOf(p).length}/${p.secs.length}`;

  function renderHome() {
    const last = data.last && placeById[data.last.place];
    const lp = last || placeById.ddp || D.places[0];
    const lsec = last ? lp.secs.find((s) => s.id === data.last.sec) : null;
    const li = lsec ? lp.secs.indexOf(lsec) + 1 : 1;
    // 읽기 시작한 곳만, 최근에 읽은 순(시각이 없던 옛 기록은 마지막에 읽던 곳을 앞에). 다 읽은 곳은 접어 둔다.
    const recent = (p) => data.prog[p.id]?.t || (p.id === data.last?.place ? 1 : 0);
    const mine = D.places.filter((p) => readOf(p).length).sort((a, b) => recent(b) - recent(a));
    const going = mine.filter((p) => readOf(p).length < p.secs.length);
    const done = mine.filter((p) => readOf(p).length >= p.secs.length);
    const progList = (ps) => `<ol class="g-prog">${ps.map((p, i) => {
      const r = readOf(p).length;
      const short = (p.title.match(/\(([^)]+)\)$/) || [, p.title])[1];
      return `<li><a href="${placeHref(p)}"><span class="g-num">${i + 1}</span><span class="n">${esc(short)}</span><span class="g-bar"><i style="width:${(r / p.secs.length) * 100}%"></i></span><span class="c">${r}/${p.secs.length}</span></a></li>`;
    }).join('')}</ol>`;
    const marks = data.marks.slice().reverse();
    main.innerHTML = `${head('공부방', 'teal')}
      <a class="g-card g-resume" href="${placeHref(lp, lsec?.id)}" style="text-decoration:none;color:inherit">
        <img src="${url(lp.cover)}" alt="">
        <div><div class="k">${last ? '이어 읽기' : '처음 읽기'}</div><div class="t">${esc(lp.title)}</div>
          <div class="s"><span class="g-num">${li}</span><span>${esc((lsec || lp.secs[0])?.t || '')}</span></div>
          <span class="g-btn">${last ? '이어서 읽기' : '읽기 시작'}</span></div>
      </a>
      <h2 class="g-h2">관광지별 진도</h2>
      ${going.length ? progList(going) : `<p class="g-empty">${done.length ? '읽던 곳을 모두 다 읽었습니다.' : '아직 읽은 곳이 없습니다. 관광지에서 골라 읽기 시작하면 여기에 쌓입니다.'}</p>`}
      ${done.length ? `<details class="g-done"><summary>다 읽은 곳 ${done.length}</summary>${progList(done)}</details>` : ''}
      <p class="g-sub" style="margin-top:8px"><a href="${url('places/')}">관광지 전체 보기 ›</a></p>
      <h2 class="g-h2">다시 볼 대목 ${marks.length}</h2>
      <div class="g-marks">${marks.length ? marks.map((m) => {
        const p = placeById[m.place];
        if (!p) return '';
        return `<div class="g-card" style="display:flex"><a class="g-markrow" href="${url(`${p.doc}/#${m.hid}`)}">${RIBBON}<span><span class="t" style="display:block">${esc(p.title)} · ${esc(m.title)}</span>${m.memo ? `<span class="m" style="display:block">— ${esc(m.memo)}</span>` : ''}</span></a><button class="x" type="button" data-del="${esc(m.hid)}" aria-label="표시 지우기">×</button></div>`;
      }).join('') : '<p class="g-empty">자료를 읽다가 소제목 오른쪽 책갈피를 누르면 여기에 모입니다.</p>'}</div>
      <h2 class="g-h2">백업</h2>
      <p class="g-sub">휴대폰을 바꾸기 전에 내 기록(진도·책갈피·메모·코스·복습)을 파일로 저장해 두세요. 파일은 이 휴대폰에만 저장되고 홈페이지에는 올라가지 않습니다.</p>
      <div class="g-two g-backup"><button class="g-btn line" type="button" data-export>내보내기</button><button class="g-btn line" type="button" data-import>불러오기</button></div>
      <input type="file" accept=".json,application/json" data-file hidden>`;
    $$('[data-del]', main).forEach((b) => b.addEventListener('click', () => {
      data.marks = data.marks.filter((m) => m.hid !== b.dataset.del); save(); render();
    }));
    $('[data-export]', main).addEventListener('click', exportData);
    $('[data-import]', main).addEventListener('click', () => $('[data-file]', main).click());
    $('[data-file]', main).addEventListener('change', (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) importData(f); });
  }

  // ---------- 백업: 이름별 기록을 파일로 내보내고 불러온다(기기 안에서만) ----------
  const BACKUP_APP = 'guide-qx6ps8';
  const tally = (d) => `읽은 절 ${Object.values(d.prog || {}).reduce((s, x) => s + (x?.read?.length || 0), 0)} · 책갈피 ${d.marks?.length || 0} · 코스 ${d.course?.items?.length || 0}곳 · 외운 카드 ${Object.keys(d.known || {}).length}`;
  function exportData() {
    if (!user) return pickUser(false);
    const now = new Date();
    const ymd = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
    const blob = new Blob([JSON.stringify({ app: BACKUP_APP, v: 1, name: user, at: now.toISOString(), data })], { type: 'application/json' });
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `공부기록-${user}-${ymd}.json` });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast('파일로 저장했습니다');
  }
  const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);
  const okShape = (d) => isObj(d) && (d.prog == null || isObj(d.prog)) && (d.marks == null || Array.isArray(d.marks))
    && (d.known == null || isObj(d.known)) && (d.course == null || (isObj(d.course) && Array.isArray(d.course.items)));
  function importData(file) {
    const r = new FileReader();
    r.onload = () => {
      let f = null;
      try { f = JSON.parse(r.result); } catch { /* 아래에서 거른다 */ }
      if (!isObj(f) || f.app !== BACKUP_APP || !okShape(f.data)) { toast('이 홈페이지의 백업 파일이 아닙니다'); return; }
      const incoming = { ...blank(), ...f.data };
      const name = String(f.name || '').trim().slice(0, 12);
      const names = ls.get('g:users', []);
      const targets = [...new Set([user, name].filter(Boolean))];
      sheet(`<h2>기록 불러오기</h2><p>파일: ‘${esc(name || '이름 없음')}’ · ${esc(String(f.at || '').slice(0, 10))} 저장<br>${esc(tally(incoming))}</p>
        <div class="opts">${targets.map((n) => {
          const has = names.includes(n);
          return `<button class="opt" type="button" data-to="${esc(n)}" style="padding:10px 16px">‘${esc(n)}’ ${has ? '기록에 덮어쓰기' : '이름으로 새로 만들기'}${has ? `<small style="display:block;color:var(--g-muted);font-weight:400">지금 기록: ${esc(tally(ls.get(`g:d:${n}`, {})))}</small>` : ''}</button>`;
        }).join('')}</div>
        <div class="acts"><button class="g-btn line" type="button" data-cancel>취소</button></div>`,
      (el, close) => {
        $('[data-cancel]', el).addEventListener('click', close);
        $$('[data-to]', el).forEach((b) => b.addEventListener('click', () => {
          const n = b.dataset.to;
          if (!names.includes(n)) { names.push(n); ls.set('g:users', names); }
          ls.set(`g:d:${n}`, incoming);
          user = n; ls.set('g:user', n); data = { ...blank(), ...incoming };
          close(); render(); toast('불러왔습니다');
        }));
      });
    };
    r.readAsText(file);
  }

  let area = sessionStorage.getItem('g:area') || '서울';
  let query = '';
  function renderPlaces() {
    main.innerHTML = `${head('관광지')}
      <label class="g-search">${SEARCH_SVG}<input type="search" placeholder="장소·용어 검색" value="${esc(query)}" aria-label="장소·용어 검색"></label>
      <div class="g-seg" role="group" aria-label="지역">${AREAS.map((a) => `<button type="button" aria-pressed="${!query && a === area}" data-a="${a}">${a}</button>`).join('')}</div>
      <div class="g-places"></div>`;
    const list = $('.g-places', main);
    const draw = () => {
      const q = query.trim().toLowerCase();
      const hit = D.places.filter((p) => q
        ? [p.title, p.q, p.tag, ...p.terms.flatMap((t) => [t.ko, t.en])].some((s) => String(s || '').toLowerCase().includes(q))
        : p.area === area);
      list.innerHTML = hit.length ? hit.map((p) => `<a class="g-card g-place" href="${placeHref(p)}">
          <img src="${url(p.cover)}" alt="" loading="lazy">
          <span class="b"><span class="t">${esc(p.title)}</span><span class="q">${esc(p.q || p.tag)}</span>
          <span class="p${p.nine ? '' : ' old'}">${p.nine ? progOf(p) : `${progOf(p)} · 9절 정리 전`}</span></span></a>`).join('')
        : '<p class="g-empty">찾는 장소가 없습니다.</p>';
      $$('.g-seg button', main).forEach((b) => b.setAttribute('aria-pressed', String(!q && b.dataset.a === area)));
    };
    $$('.g-seg button', main).forEach((b) => b.addEventListener('click', () => {
      area = b.dataset.a; sessionStorage.setItem('g:area', area); query = ''; $('input', main).value = ''; draw();
    }));
    $('input', main).addEventListener('input', (e) => { query = e.target.value; draw(); });
    draw();
  }

  // 출발 전 확인: 내 코스 장소와 이어진 식사 노트 묶음에서 확인일이 STALE_DAYS일 넘은 식당만 모은다.
  // 응급실 표에는 확인일 열이 없어 날짜로 거르지 못하므로 이름과 함께 '출발 전 확인'으로 적는다.
  function departCheck(c) {
    if (!c.items.length) return '';
    const ps = [...new Set(c.items.map((it) => it.place))].map((id) => placeById[id]).filter(Boolean);
    const groups = new Map(), regional = [], none = [];
    for (const p of ps) {
      const f = foodOf(p);
      if (!f) none.push(p);
      else if (f.near) { if (!groups.has(f.g)) groups.set(f.g, { f, ps: [] }); groups.get(f.g).ps.push(p); }
      else regional.push({ p, f });
    }
    const cards = [...groups.values()].map(({ f, ps: gp }) => {
      const g = F.groups[f.g];
      const stale = g.r.filter((x) => daysSince(x.d) > STALE_DAYS);
      const rest = !g.r.length ? '<li>이 묶음에는 식당이 없습니다. 편의점 대안을 보세요.</li>'
        : stale.length ? stale.map((x) => `<li>${esc(x.n)} <span class="g-chip g-stale">다시 확인 필요</span><small>확인일 ${esc(x.d || '없음')}</small></li>`).join('')
          : `<li>식당 ${g.r.length}곳 모두 ${STALE_DAYS}일 안에 확인함</li>`;
      const er = g.er.length ? `<li>응급실 ${g.er.length}곳(${esc(g.er.join(', '))}): 표에 확인일이 없어 출발 전에 운영 여부 확인</li>` : '';
      return `<div class="g-card g-check"><a class="t" href="${f.href}">${esc(g.t.split(' — ')[0])} 묶음 ›</a><div class="s">${gp.map((p) => esc(p.title)).join(', ')}</div><ul>${rest}${er}</ul></div>`;
    }).join('');
    const reg = regional.length ? `<p class="g-sub">가까운 묶음이 없는 곳: ${regional.map(({ p, f }) => `${esc(p.title)} → <a href="${f.href}">${esc(f.t)}</a>`).join(', ')}</p>` : '';
    const no = none.length ? `<p class="g-sub">식사 노트가 없는 곳: ${none.map((p) => esc(p.title)).join(', ')}</p>` : '';
    return `<h2 class="g-h2">출발 전 확인</h2><p class="g-sub">내 코스 장소 근처 식당 가운데 확인일이 ${STALE_DAYS}일 넘은 곳만 모았습니다.</p>${cards}${reg}${no}`;
  }

  const fmtMin = (m) => (m >= 60 ? `${Math.floor(m / 60)}시간${m % 60 ? ` ${m % 60}분` : ''}` : `${m}분`);
  function renderTrip() {
    const c = data.course;
    const total = c.items.reduce((s, it) => s + it.min, 0);
    main.innerHTML = `${head('출장 준비', '')}
      <h2 class="g-h2">내 코스${c.items.length ? ` · ${fmtMin(total)}` : ''}</h2>
      ${c.items.length ? `<ol class="g-course">${c.items.map((it, i) => {
        const p = placeById[it.place];
        if (!p) return '';
        return `<li><span class="g-num">${i + 1}</span>
          <div class="row"><a class="nm" href="${placeHref(p)}" style="color:inherit;text-decoration:none">${esc(p.title)}</a><span>·</span><button class="min" type="button" data-min="${i}">${it.min}분</button>
            <span class="tools"><button type="button" data-up="${i}" aria-label="위로"${i ? '' : ' disabled'}>↑</button><button type="button" data-down="${i}" aria-label="아래로"${i < c.items.length - 1 ? '' : ' disabled'}>↓</button><button type="button" data-rm="${i}" aria-label="빼기">×</button></span></div>
          ${i < c.items.length - 1 ? `<textarea class="g-bubble" rows="1" data-link="${i}" placeholder="다음 장소로 이어 할 말">${esc(it.link || '')}</textarea>` : ''}</li>`;
      }).join('')}</ol>
      <div class="g-cut"><b>⌛ 20분 줄면:</b><input data-cut value="${esc(c.cut)}" placeholder="뺄 곳·줄일 이야기를 적어 두기"></div>`
        : '<p class="g-empty">아직 담은 장소가 없습니다. 방문할 곳을 순서대로 담고, 장소 사이에 이어 할 말을 적어 보세요.</p>'}
      <button class="g-add" type="button">+ 장소 담기</button>
      ${departCheck(c)}
      <h2 class="g-h2">실무 노트</h2>
      ${[...new Set(D.notes.map((n) => n.doc))].map((doc) => { const ns = D.notes.filter((n) => n.doc === doc);
        return `<h3 class="g-h3">${esc(ns[0].dt || '')}</h3><ul class="g-links">${ns.map((n) => `<li><a href="${url(`${n.doc}/#${n.id}`)}">${esc(n.t)}${/휴무/.test(n.t) ? '<span class="g-chip">방문일 확인</span>' : ''}</a></li>`).join('')}</ul>`; }).join('')}`;
    const redraw = () => { save(); renderTrip(); };
    // 장소 담기: 관광지 화면처럼 지역 탭과 이름 검색으로 찾는다. 이미 담은 곳은 '담음'.
    $('.g-add', main).addEventListener('click', () => sheet(`<h2>장소 담기</h2><p>누른 곳이 코스 끝에 붙습니다.</p>
      <label class="g-search">${SEARCH_SVG}<input type="search" placeholder="장소 이름 검색" aria-label="장소 이름 검색"></label>
      <div class="g-seg" role="group" aria-label="지역">${AREAS.map((a) => `<button type="button" data-a="${esc(a)}">${esc(a)}</button>`).join('')}</div>
      <div class="opts"></div>`,
      (el, close) => {
        let a = AREAS.includes(area) ? area : AREAS[0], q = '';
        const inCourse = new Set(c.items.map((it) => it.place));
        const draw = () => {
          const list = D.places.filter((p) => (q ? nameHit(p, q) : p.area === a));
          $('.opts', el).innerHTML = list.length ? list.map((p) => `<button class="opt row" type="button" data-p="${p.id}"><span>${esc(p.title)}${q ? ` <small style="color:var(--g-muted);font-weight:400">${esc(p.area)}</small>` : ''}</span>${inCourse.has(p.id) ? '<span class="g-chip">담음</span>' : ''}</button>`).join('')
            : '<p class="g-empty">찾는 장소가 없습니다.</p>';
          $$('.g-seg button', el).forEach((b) => b.setAttribute('aria-pressed', String(!q && b.dataset.a === a)));
          $$('.opt', el).forEach((b) => b.addEventListener('click', () => { c.items.push({ place: b.dataset.p, min: 60, link: '' }); close(); redraw(); }));
        };
        $$('.g-seg button', el).forEach((b) => b.addEventListener('click', () => { a = b.dataset.a; q = ''; $('input', el).value = ''; draw(); }));
        $('input', el).addEventListener('input', (e) => { q = e.target.value.trim().toLowerCase(); draw(); });
        draw();
      }));
    $$('[data-min]', main).forEach((b) => b.addEventListener('click', () => {
      const i = +b.dataset.min;
      sheet(`<h2>머무는 시간</h2><div class="opts">${[20, 30, 40, 60, 90, 120, 150, 180].map((m) => `<button class="opt" type="button" data-m="${m}">${fmtMin(m)}</button>`).join('')}</div>`,
        (el, close) => $$('.opt', el).forEach((o) => o.addEventListener('click', () => { c.items[i].min = +o.dataset.m; close(); redraw(); })));
    }));
    const move = (i, d) => { const [x] = c.items.splice(i, 1); c.items.splice(i + d, 0, x); redraw(); };
    $$('[data-up]', main).forEach((b) => b.addEventListener('click', () => move(+b.dataset.up, -1)));
    $$('[data-down]', main).forEach((b) => b.addEventListener('click', () => move(+b.dataset.down, 1)));
    $$('[data-rm]', main).forEach((b) => b.addEventListener('click', () => { c.items.splice(+b.dataset.rm, 1); redraw(); }));
    $$('[data-link]', main).forEach((t) => t.addEventListener('input', () => { c.items[+t.dataset.link].link = t.value; save(); }));
    $('[data-cut]', main)?.addEventListener('input', (e) => { c.cut = e.target.value; save(); });
  }

  // 복습: 회상 질문 / 외울 것 / 영어 카드 / 짝 비교
  let mode = sessionStorage.getItem('g:mode') || 'terms';
  let only = '';
  let rarea = '', rq = ''; // 복습 범위: 전체가 기본, 지역으로 좁히거나 장소 이름으로 찾아 한 곳만
  let pos = 0, flipped = false;
  const inScope = (p) => (only ? p.id === only : !rarea || p.area === rarea);
  function deck() {
    const cards = [];
    for (const p of D.places) {
      if (!inScope(p)) continue;
      if (mode === 'recall') p.recall.forEach((r, i) => cards.push({ id: `r:${p.id}:${i}`, p, k: `${p.title} · 회상 질문 ${i + 1}`, front: r.q, back: r.a, size: '' }));
      if (mode === 'remember') p.remember.forEach((r, i) => cards.push({ id: `m:${p.id}:${i}`, p, k: `${p.title} · 외울 것 ${i + 1}`, front: r.short.replace(/\d{3,4}(?=년)/g, '____'), back: `${r.short} ${r.rest}`, size: '' }));
      if (mode === 'terms') p.terms.forEach((t, i) => cards.push({ id: `t:${p.id}:${i}`, p, k: `${p.title} · ${t.g || '영어 용어'}`, front: t.ko, back: t.en, size: t.ko.length <= 6 ? 'big' : t.ko.length <= 12 ? 'mid' : '', en: true }));
    }
    if (mode === 'pairs') D.pairs.forEach((pr, i) => {
      const a = placeById[pr.a], b = placeById[pr.b];
      if (!inScope(a) && !inScope(b)) return;
      cards.push({ id: `p:${i}`, p: a, k: `짝 비교 · ${a.title}${gwa(a.title)} ${b.title}`, front: pr.q, pair: [a, b], size: '' });
    });
    // 아직 모르는 카드가 앞에 온다.
    return cards.filter((c) => !data.known[c.id]).concat(cards.filter((c) => data.known[c.id]));
  }
  function renderReview() {
    const modes = [['recall', '회상 질문'], ['remember', '외울 것'], ['terms', '영어 카드'], ['pairs', '짝 비교']];
    const cards = deck();
    if (pos >= cards.length) pos = 0;
    const c = cards[pos];
    const known = cards.filter((x) => data.known[x.id]).length;
    const withItems = D.places.filter((p) => (mode === 'recall' ? p.recall.length : mode === 'remember' ? p.remember.length : mode === 'terms' ? p.terms.length : D.pairs.some((x) => x.a === p.id || x.b === p.id)));
    const pairTeaser = D.pairs[0] && mode !== 'pairs' ? D.pairs[0] : null;
    const areasW = AREAS.filter((a) => withItems.some((p) => p.area === a));
    const placeChips = () => {
      const q = rq.trim().toLowerCase();
      if (!rarea && !q) return '';
      const ps = withItems.filter((p) => (!rarea || p.area === rarea) && (!q || nameHit(p, q)));
      return ps.length ? ps.map((p) => `<button type="button" aria-pressed="${p.id === only}" data-only="${p.id}">${esc(p.title)}</button>`).join('') : '<span class="g-sub">찾는 장소가 없습니다.</span>';
    };
    main.innerHTML = `${head('복습')}
      <div class="g-seg" role="group" aria-label="복습 갈래">${modes.map(([k, l]) => `<button type="button" aria-pressed="${k === mode}" data-mode="${k}">${l}</button>`).join('')}</div>
      <div class="g-filter" role="group" aria-label="지역">${[['', '전체'], ...areasW.map((a) => [a, a])].map(([a, t]) => `<button type="button" aria-pressed="${a === rarea && (!!a || !only)}" data-rarea="${esc(a)}">${esc(t)}</button>`).join('')}</div>
      <label class="g-search sm">${SEARCH_SVG}<input type="search" value="${esc(rq)}" placeholder="장소 이름으로 좁히기" aria-label="장소 이름으로 좁히기"></label>
      <div class="g-filter" data-places>${placeChips()}</div>
      ${c ? `<div class="g-card g-flash" role="button" tabindex="0" aria-label="눌러서 뒤집기">
          <div class="k">${RIBBON}${esc(c.k)}</div>
          ${!flipped ? `<div class="f ${c.size}">${esc(c.front)}</div>`
            : c.pair ? `<div class="f back"><span>먼저 소리 내어 답한 뒤, 두 장을 펼쳐 비교해 보세요.<br><br>${c.pair.map((p) => `<a href="${placeHref(p)}">${esc(p.title)} 펼치기 ›</a>`).join('<br>')}</span></div>`
            : `<div class="f back">${c.en ? `<span><span class="en">${esc(c.back)}</span>${esc(c.front)}</span>` : `<span>${esc(c.back)}</span>`}</div>`}
          <div class="hint">${flipped ? '다시 누르면 앞면' : '눌러서 뒤집기'}</div>
        </div>
        <div class="g-count">${pos + 1} / ${cards.length}</div>
        <div class="g-two"><button class="g-btn line" type="button" data-again>다시 볼래요</button><button class="g-btn" type="button" data-know>알아요</button></div>
        <p class="g-sub" style="text-align:center;margin-top:10px">외운 카드 ${known}장${known ? ' · <button class="g-who" type="button" data-reset>처음부터</button>' : ''}</p>`
        : '<p class="g-empty">이 갈래에는 아직 카드가 없습니다. 9절로 정리된 자료부터 회상 질문·외울 것이 생깁니다.</p>'}
      ${pairTeaser ? `<button class="g-card g-pair" type="button" data-mode="pairs" style="width:100%;text-align:left;cursor:pointer"><div class="k">${RIBBON}짝 비교</div><div class="q">${esc(pairTeaser.q)}</div></button>` : ''}`;
    $$('[data-mode]', main).forEach((b) => b.addEventListener('click', () => { mode = b.dataset.mode; sessionStorage.setItem('g:mode', mode); only = ''; pos = 0; flipped = false; renderReview(); }));
    $$('[data-rarea]', main).forEach((b) => b.addEventListener('click', () => { rarea = b.dataset.rarea; only = ''; pos = 0; flipped = false; renderReview(); }));
    const bindChips = () => $$('[data-only]', main).forEach((b) => b.addEventListener('click', () => { only = only === b.dataset.only ? '' : b.dataset.only; pos = 0; flipped = false; renderReview(); }));
    bindChips();
    $('.g-search input', main).addEventListener('input', (e) => { rq = e.target.value; $('[data-places]', main).innerHTML = placeChips(); bindChips(); });
    const flip = () => { flipped = !flipped; renderReview(); };
    const card = $('.g-flash', main);
    card?.addEventListener('click', (e) => { if (!e.target.closest('a')) flip(); });
    card?.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flip(); } });
    $('[data-know]', main)?.addEventListener('click', () => { data.known[c.id] = 1; save(); flipped = false; renderReview(); });
    $('[data-again]', main)?.addEventListener('click', () => { delete data.known[c.id]; save(); pos = (pos + 1) % Math.max(cards.length, 1); flipped = false; renderReview(); });
    $('[data-reset]', main)?.addEventListener('click', () => { for (const x of cards) delete data.known[x.id]; save(); pos = 0; flipped = false; renderReview(); });
  }

  // ---------- 자료 페이지: 읽은 절·이어 읽기·책갈피 ----------
  // 표의 '확인일' 열이 STALE_DAYS일 넘게 지난 줄에 '다시 확인 필요'를 붙인다(식사 노트 규칙 3번).
  const STALE_DAYS = 30;
  function markStale(now = Date.now()) {
    let n = 0;
    for (const t of document.querySelectorAll('table')) {
      const ci = [...t.querySelectorAll('thead th')].findIndex((th) => th.textContent.trim() === '확인일');
      if (ci < 0) continue;
      for (const tr of t.querySelectorAll('tbody tr')) {
        const td = tr.children[ci];
        const m = td && td.textContent.match(/(\d{4})-(\d{2})-(\d{2})/);
        if (!m || td.querySelector('.g-stale')) continue;
        if ((now - new Date(+m[1], m[2] - 1, +m[3])) / 864e5 > STALE_DAYS) { td.insertAdjacentHTML('beforeend', ' <span class="g-chip g-stale">다시 확인 필요</span>'); n++; }
      }
    }
    return n;
  }
  window.gMarkStale = markStale;

  function initDoc() {
    const slug = document.querySelector('meta[name="g-doc"]')?.content;
    const mine = D.places.filter((p) => p.doc === slug);
    markStale();
    if (!mine.length) return;
    // 장소 페이지 끝: 근처 식당·응급실(확인된 묶음) 또는 지역 식사 노트로 가는 링크
    for (const p of mine) {
      const f = foodOf(p), endEl = document.getElementById(p.end);
      if (!f || !endEl) continue;
      endEl.insertAdjacentHTML('beforeend', `<div class="g-card g-food"><div class="k">${f.near ? '근처 식당·응급실' : '식당·응급실'}</div><a href="${f.href}">${esc(f.t)} ›</a><p>${f.near ? '채식·할랄 식당, 식당이 없을 때 편의점 대안, 가까운 응급실' : '이 장소 가까이로 확인된 묶음은 아직 없습니다. 지역 노트에서 동선에 맞는 곳을 찾아보세요.'}</p></div>`);
    }
    // 절 시작 요소 목록(문서 순서)
    const secs = [];
    for (const p of mine) p.secs.forEach((s, i) => { const el = document.getElementById(s.id); if (el) secs.push({ p, s, el, i, last: i === p.secs.length - 1 }); });
    const endOf = (x) => document.getElementById(x.p.end) || x.el;
    const paint = () => {
      for (const p of mine) {
        const r = readOf(p);
        $$(`[data-g-sec]`).forEach((a) => a.classList.toggle('done', r.includes(a.dataset.gSec)));
        const n = $('[data-g-read]'); if (n && p.nine) n.textContent = r.length;
        const bar = $('[data-g-readbar]'); if (bar && p.nine) bar.style.width = `${(r.length / p.secs.length) * 100}%`;
      }
    };
    let ticking = false, lastTitle = '';
    const check = () => {
      ticking = false;
      if (!user) return;
      const vh = innerHeight;
      let cur = null, changed = false;
      // 화면에 펼쳐진 절만 본다(서울 자료는 한 번에 한 장만 보이고 나머지는 숨겨져 있다).
      const vis = secs.filter((x) => x.el.getClientRects().length);
      vis.forEach((x, k) => {
        const top = x.el.getBoundingClientRect().top;
        if (top < vh * 0.35) cur = x;
        const next = vis[k + 1];
        const done = x.last ? endOf(x).getBoundingClientRect().bottom < vh - 40 : next && next.p === x.p && next.el.getBoundingClientRect().top < vh * 0.5;
        if (done) {
          const pr = (data.prog[x.p.id] ||= { read: [] });
          if (!pr.read.includes(x.s.id)) { pr.read.push(x.s.id); pr.t = Date.now(); changed = true; }
        }
      });
      if (cur && (data.last?.sec !== cur.s.id)) {
        data.last = { place: cur.p.id, sec: cur.s.id };
        (data.prog[cur.p.id] ||= { read: [] }).t = Date.now(); // 공부방 진도를 최근에 읽은 순으로
        changed = true;
      }
      const title = cur ? cur.p.title : mine[0].title;
      if (mine.length > 1 && title !== lastTitle) { const t = $('#g-top-title'); if (t) t.textContent = title; lastTitle = title; }
      if (changed) { save(); paint(); }
    };
    addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(check); } }, { passive: true });
    setTimeout(check, 400);
    paint();

    // 책갈피: 절 안 소제목(h3)과 절 제목 옆
    const placeOf = (el) => { let hit = null; for (const x of secs) if (x.el.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING || x.el === el || x.el.contains(el)) hit = x; return hit; };
    const MARK = '<svg viewBox="0 0 18 23"><path d="M1 1h16v21l-8-5-8 5z"/></svg>';
    for (const h of $$('h3[id], section[id^="s"] > h2')) {
      const x = placeOf(h);
      if (!x || h.closest('.g-cover, .toc')) continue;
      const hid = h.id || h.parentElement.id;
      h.classList.add('g-markable');
      const b = Object.assign(document.createElement('button'), { type: 'button', className: 'g-mark', innerHTML: MARK });
      b.setAttribute('aria-label', '다시 볼 대목으로 표시');
      const sync = () => b.setAttribute('aria-pressed', String(data.marks.some((m) => m.hid === hid)));
      sync();
      b.addEventListener('click', () => {
        if (!user) return pickUser(false);
        if (data.marks.some((m) => m.hid === hid)) { data.marks = data.marks.filter((m) => m.hid !== hid); save(); sync(); toast('표시를 지웠습니다'); return; }
        const t = h.textContent.trim();
        const title = h.tagName === 'H2' ? `${x.i + 1} ${x.s.t}` : `${x.i + 1} ${t}`;
        sheet(`<h2>다시 볼 대목</h2><p>${esc(x.p.title)} · ${esc(title)}</p><textarea placeholder="왜 다시 볼까요? (비워도 됩니다) 예: 중건 연도가 헷갈림"></textarea><div class="acts"><button class="g-btn line" type="button" data-cancel>취소</button><button class="g-btn" type="button" data-ok>표시</button></div>`,
          (el, close) => {
            $('[data-cancel]', el).addEventListener('click', close);
            $('[data-ok]', el).addEventListener('click', () => { data.marks.push({ place: x.p.id, hid, title, memo: $('textarea', el).value.trim() }); save(); sync(); close(); toast('공부방에 모았습니다'); });
          });
      });
      h.append(b);
    }
  }

  function render() {
    if (screen === 'home') renderHome();
    else if (screen === 'places') renderPlaces();
    else if (screen === 'trip') renderTrip();
    else if (screen === 'review') renderReview();
  }

  render();
  if (document.documentElement.classList.contains('g-doc')) initDoc();
  if (!user) pickUser(false);
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register(url('sw.js')).catch(() => {});
})();
