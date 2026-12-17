// 교육자료 홈페이지 화면 동작. 서버 없이 휴대폰(브라우저) 안에 이름별로 저장한다.
// 저장 열쇠: g:users(이름 목록) · g:user(지금 이름) · g:fs(글자 크기) · g:d:<이름>(진도·다시 볼 대목·복습·코스).
(() => {
  'use strict';
  const D = window.GUIDE || { places: [], notes: [], pairs: [] };
  // 서울판처럼 관광지 자료만 보는 판(build.mjs 의 판): 이름 고르기·진도·책갈피가 없다.
  const LITE = !!D.lite;
  const ROOT = document.querySelector('meta[name="g-root"]')?.content ?? '';
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const url = (p) => ROOT + p;
  const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);
  const placeById = Object.fromEntries(D.places.map((p) => [p.id, p]));
  const placeHref = (p, sec) => url(`${p.doc}/${sec ? `#${sec}` : (p.anchor ? `#${p.anchor}` : '')}`);
  // 지역 탭: 정한 순서대로, 자료가 있는 지역만(새 지역은 뒤에 붙는다).
  const AREA_ORDER = ['서울', '경기·강원', '충청', '부산', '경남·울산', '경북·대구', '호남', '제주'];
  // 탭 칸 나누기(12칸 격자): 관광지·장소 담기는 늘 3칸씩 줄을 늘리고, 작은 복습 탭만 7개는 4+3, 8개는 4+4.
  const gridK = (n) => (n === 7 ? ' k43' : n === 8 ? ' k44' : '');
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
  // 코스는 여러 개(기본 코스·비 올 때 …)를 courses에 두고 ci번째를 지금 코스로 쓴다. 예전 한 개짜리 course는 '기본 코스'가 된다.
  const newCourse = (name = '기본 코스') => ({ name, start: '', where: '', date: '', items: [], cut: '' });
  const blank = () => ({ prog: {}, last: null, marks: [], known: {}, again: {}, courses: [newCourse()], ci: 0 });
  const withCourses = (raw) => {
    const d = { ...blank(), ...raw };
    if (!Array.isArray(raw.courses) || !raw.courses.length) d.courses = [{ ...newCourse(), ...(isObj(raw.course) ? raw.course : {}) }];
    delete d.course;
    if (!(d.ci >= 0 && d.ci < d.courses.length)) d.ci = 0;
    return d;
  };
  const loadData = (n) => withCourses(ls.get(`g:d:${n}`, {}) || {});
  let data = user ? loadData(user) : blank();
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
        data = loadData(n);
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
  // 네 화면 제목은 한 모양: 먹색 굵은 글자 + 왼쪽 청록 세로줄(시안 11·14·16·17)
  const head = (title) => `<div class="g-head"><h1 class="g-title bar">${title}</h1><span>${user && !LITE ? `<button class="g-who" type="button">${esc(user)} · 바꾸기</button>` : ''}<button class="g-fsbtn" type="button" aria-label="글자 크기">가<small>가</small></button></span></div>`;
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
    main.innerHTML = `${head('공부방')}
      <a class="g-card g-resume" href="${placeHref(lp, lsec?.id)}" style="text-decoration:none;color:inherit">
        <img src="${url(lp.cover)}" alt="">
        <div><div class="k">${last ? '이어 읽기' : '처음 읽기'}</div><div class="t">${esc(lp.title)}</div>
          <div class="s"><span class="g-num">${li}</span><span>${esc((lsec || lp.secs[0])?.t || '')}</span></div>
          <span class="g-btn">${last ? '이어서 읽기' : '읽기 시작'}</span></div>
      </a>
      <a class="g-card g-hanja" href="https://hanja-guide.pages.dev/?tab=today" target="_blank" rel="noopener"><span class="k">오늘의 한자</span><span class="t">절·관광 현판 한자 10자</span><span class="go" aria-hidden="true">›</span></a>
      <h2 class="g-h2">관광지별 진도</h2>
      ${going.length ? progList(going) : `<p class="g-empty">${done.length ? '읽던 곳을 모두 다 읽었습니다.' : '아직 읽은 곳이 없습니다. 관광지에서 골라 읽기 시작하면 여기에 쌓입니다.'}</p>`}
      ${done.length ? `<details class="g-done"><summary>다 읽은 곳 ${done.length}</summary>${progList(done)}</details>` : ''}
      <p class="g-sub" style="margin-top:8px"><a href="${url('places/')}">관광지 전체 보기 ›</a></p>
      <h2 class="g-h2">다시 볼 대목 ${marks.length}</h2>
      <div class="g-marks">${marks.length ? marks.map((m) => {
        const p = placeById[m.place];
        if (!p) return '';
        return `<div class="g-card g-markcard" style="display:flex"><a class="g-markrow" href="${url(`${p.doc}/#${m.hid}`)}">${RIBBON}<span><span class="t" style="display:block">${esc(p.title)} · ${esc(m.title)}</span>${m.memo ? `<span class="m" style="display:block">— ${esc(m.memo)}</span>` : ''}</span></a><button class="x" type="button" data-del="${esc(m.hid)}" aria-label="표시 지우기">×</button></div>`;
      }).join('') : '<p class="g-empty">자료를 읽다가 소제목 오른쪽 책갈피를 누르면 여기에 모입니다.</p>'}</div>
      <details class="g-backupbox"><summary class="g-h2">백업 · 기록 옮기기</summary>
      <p class="g-sub">휴대폰을 바꾸기 전에 내 기록(진도·책갈피·메모·코스·복습)을 파일로 저장해 두세요. 파일은 이 휴대폰에만 저장되고 홈페이지에는 올라가지 않습니다.</p>
      <div class="g-two g-backup"><button class="g-btn line" type="button" data-export>내보내기</button><button class="g-btn line" type="button" data-import>불러오기</button></div></details>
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
  const tally = (d) => `읽은 절 ${Object.values(d.prog || {}).reduce((s, x) => s + (x?.read?.length || 0), 0)} · 책갈피 ${d.marks?.length || 0} · 코스 ${Array.isArray(d.courses) ? d.courses.length : d.course ? 1 : 0}개 · 외운 카드 ${Object.keys(d.known || {}).length}`;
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
  const okShape = (d) => isObj(d) && (d.prog == null || isObj(d.prog)) && (d.marks == null || Array.isArray(d.marks))
    && (d.known == null || isObj(d.known)) && (d.again == null || isObj(d.again)) && (d.course == null || (isObj(d.course) && Array.isArray(d.course.items)))
    && (d.courses == null || (Array.isArray(d.courses) && d.courses.every((c) => isObj(c) && Array.isArray(c.items))));
  function importData(file) {
    const r = new FileReader();
    r.onload = () => {
      let f = null;
      try { f = JSON.parse(r.result); } catch { /* 아래에서 거른다 */ }
      if (!isObj(f) || f.app !== BACKUP_APP || !okShape(f.data)) { toast('이 홈페이지의 백업 파일이 아닙니다'); return; }
      const incoming = withCourses(f.data);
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
          user = n; ls.set('g:user', n); data = incoming;
          close(); render(); toast('불러왔습니다');
        }));
      });
    };
    r.readAsText(file);
  }

  // 지역 탭 묶음(시안 08·09): 3칸씩 줄을 바꿔 놓고, 관광지 화면에서는 장소 수를 붙인다.
  const areaCount = (a) => D.places.filter((p) => p.area === a).length;
  const areaTabs = (counts) => (AREAS.length < 2 ? '' : `<div class="g-areas" role="group" aria-label="지역">${AREAS.map((a) => `<button type="button" data-a="${esc(a)}"><span class="a">${esc(a)}</span>${counts ? ` <span class="n">${areaCount(a)}</span>` : ''}</button>`).join('')}</div>`);
  let area = sessionStorage.getItem('g:area') || '서울';
  if (!AREAS.includes(area)) area = AREAS[0]; // 지역 이름이 바뀌기 전에 저장한 값
  let query = '';
  // 접는 지역 고르기(시안 18·19): 고른 지역만 한 줄로 보이고, 누르면 지역 버튼이 펼쳐진다.
  const CHEV = '<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
  const pickBtn = (label, open) => `<button class="g-pick-btn" type="button" aria-expanded="${open}" data-pick><span class="v">${label}</span>${CHEV}</button>`;
  let areaOpen = false;
  function renderPlaces() {
    main.innerHTML = `${head('관광지')}
      <label class="g-search">${SEARCH_SVG}<input type="search" placeholder="장소·용어 검색" value="${esc(query)}" aria-label="장소·용어 검색"></label>
      ${AREAS.length < 2 ? '' : LITE ? `<div class="g-pick" data-open="${areaOpen}"><div class="row"><span class="l">지역</span><span class="bar"></span>${pickBtn('', areaOpen)}</div>${areaTabs(true)}</div>`
        : areaTabs(true).replace('class="g-areas"', 'class="g-areas g-chiprow"')}
      <div class="g-places${LITE ? '' : ' g-grid'}"></div>`;
    const list = $('.g-places', main);
    const draw = () => {
      const q = query.trim().toLowerCase();
      const hit = D.places.filter((p) => q
        ? [p.title, p.q, p.tag, ...p.terms.flatMap((t) => [t.ko, t.en])].some((s) => String(s || '').toLowerCase().includes(q))
        : p.area === area);
      list.innerHTML = hit.length ? hit.map((p) => `<a class="g-card g-place" href="${placeHref(p)}">
          <img src="${url(p.cover)}" alt="" loading="lazy">
          <span class="b"><span class="t">${esc(p.title)}</span><span class="q">${esc(p.q || p.tag)}</span>
          ${LITE ? '' : p.nine ? `<span class="p"><span class="g-bar"><i style="width:${(readOf(p).length / p.secs.length) * 100}%"></i></span>${progOf(p)}</span>`
            : `<span class="p old">${progOf(p)} · 9절 정리 전</span>`}</span></a>`).join('')
        : '<p class="g-empty">찾는 장소가 없습니다.</p>';
      $$('.g-areas button', main).forEach((b) => b.setAttribute('aria-pressed', String(!q && b.dataset.a === area)));
      const pb = $('[data-pick]', main);
      if (pb) $('.v', pb).textContent = q ? `검색 ${hit.length}` : `${area} ${areaCount(area)}`;
    };
    const setOpen = (o) => { areaOpen = o; const box = $('.g-pick', main); if (!box) return; box.dataset.open = String(o); $('[data-pick]', box).setAttribute('aria-expanded', String(o)); };
    $('[data-pick]', main)?.addEventListener('click', () => setOpen(!areaOpen));
    $$('.g-areas button', main).forEach((b) => b.addEventListener('click', () => {
      area = b.dataset.a; sessionStorage.setItem('g:area', area); query = ''; $('input', main).value = ''; setOpen(false); draw();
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
  // 시각 계산: 출발 시각에서 머무는 시간과 이동시간을 차례로 더한다. 이동시간이 빈 구간 뒤로는 시각을 모른다.
  const toMin = (s) => { const m = /^(\d{1,2}):(\d{2})/.exec(s || ''); return m ? +m[1] * 60 + +m[2] : null; };
  const hhmm = (m) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  const MOVES = { walk: '도보', bus: '버스', subway: '지하철', car: '차·택시' };
  const ico = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const MOVE_SVG = {
    walk: ico('<circle cx="13" cy="4.5" r="2"/><path d="M13 8l-2 6 3 3 1 4M11 14l-3 7M11 9l-3 2v3M13 9l3 3h2"/>'),
    bus: ico('<rect x="5" y="3" width="14" height="15" rx="3"/><path d="M5 11h14M8 18v2.5M16 18v2.5M8.5 14.5h.01M15.5 14.5h.01"/>'),
    subway: ico('<rect x="6" y="3" width="12" height="14" rx="4"/><path d="M6 10h12M9 17l-2 4M15 17l2 4"/>'),
    car: ico('<path d="M4 17v-5l2-5h12l2 5v5zM4 17v2.5M20 17v2.5M4 12h16M8 14.5h.01M16 14.5h.01"/>'),
  };
  const PLUS = ico('<path d="M12 5v14M5 12h14"/>');
  const FORK = ico('<path d="M6 3v7a2 2 0 0 0 4 0V3M8 12v9M17 3c-2 1-3 4-3 8h3v10"/>');
  const WARN = ico('<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17h.01"/>');
  const CLOCK = ico('<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9.5 3h5"/>');
  const HOURGLASS = ico('<path d="M6 3h12M6 21h12M7 3v2c0 3 3 5 5 7-2 2-5 4-5 7v2M17 3v2c0 3-3 5-5 7 2 2 5 4 5 7v2"/>');
  // 빠진 이동시간 모아 넣기(시안 14, Gemini): 비어 있는 구간마다 수단 칩 · 분 칸 · 넣기
  function gapCard(c) {
    const gaps = c.items.slice(0, -1).map((it, i) => ({ it, i })).filter(({ it, i }) => !it.mv?.min && placeById[it.place] && placeById[c.items[i + 1].place]);
    if (!gaps.length) return '';
    return `<div class="g-gaps"><div class="h">${CLOCK}이동시간 ${gaps.length}곳이 비어 있어요</div>
      ${gaps.map(({ it, i }) => `<div class="gap" data-gap="${i}"><div class="w">${esc(placeById[it.place].title)} → ${esc(placeById[c.items[i + 1].place].title)}</div>
        <div class="f"><span class="hs" role="group" aria-label="이동 수단">${Object.entries(MOVES).map(([k, l]) => `<button type="button" data-gh="${k}" aria-pressed="${k === 'walk'}">${l.replace('·택시', '')}</button>`).join('')}</span>
        <label class="mn"><input type="number" inputmode="numeric" min="1" max="300" placeholder="__" aria-label="몇 분">분</label><button class="g-btn square" type="button" data-gput>${PLUS}넣기</button></div></div>`).join('')}</div>`;
  }
  const CHECK = '<svg class="ck" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="m7.5 12.5 3 3 6-6.5"/></svg>';
  function plan(c) {
    let t = toMin(c.start), move = 0, lunch = -1;
    const n = c.items.length;
    const rows = c.items.map((it, i) => {
      const s = t, e = s == null ? null : s + it.min;
      if (i < n - 1) { const mv = it.mv?.min || 0; move += mv; t = e == null || !mv ? null : e + mv; }
      return { s, e };
    });
    // 점심: 12시를 처음 넘겨 끝나는 장소의 끝 시각(14시 전에 시작한 곳만)
    rows.forEach((r, i) => { if (lunch < 0 && r.e != null && r.e >= 720 && r.s < 840) lunch = i; });
    return { rows, end: n ? rows[n - 1].e : null, move, stay: c.items.reduce((s, it) => s + it.min, 0), gaps: c.items.slice(0, -1).filter((it) => !it.mv?.min).length, lunch };
  }
  const summaryOf = (c, pl) => [c.start ? `${c.start} 출발` : '', pl.end != null ? `${hhmm(pl.end)} 끝` : c.start ? '' : `머무는 시간 ${fmtMin(pl.stay)}`,
    `이동 ${fmtMin(pl.move)}`, pl.gaps ? `${pl.gaps}구간 미입력` : ''].filter(Boolean).join(' · ');
  const areasOf = (c) => [...new Set(c.items.map((it) => placeById[it.place]?.area).filter(Boolean))].join('·');
  const curCourse = () => data.courses[data.ci] || data.courses[0];

  // ---------- 미리 저장: 코스 장소의 자료·사진·식사 노트를 휴대폰 저장소(guide-saved)에 담는다 ----------
  // sw.js는 인터넷이 끊기면 이 저장소에서도 찾아 보여 준다(새 판이 올라와도 지우지 않는다).
  const OFF = 'guide-saved';
  const canSave = 'caches' in window;
  const swOn = 'serviceWorker' in navigator && location.protocol === 'https:';
  const abs = (u) => new URL(u, location.href).href.split('#')[0];
  const coursePages = (c) => {
    const ids = [...new Set(c.items.map((it) => it.place))].filter((id) => placeById[id]);
    const pages = new Set([abs(url('trip/')), abs(url(''))]);
    for (const id of ids) {
      const p = placeById[id], f = foodOf(p);
      pages.add(abs(url(`${p.doc}/`)));
      if (f) pages.add(abs(f.href));
    }
    return { ids, pages: [...pages] };
  };
  async function saveOffline(c, btn) {
    const { ids, pages } = coursePages(c);
    const cache = await caches.open(OFF);
    navigator.storage?.persist?.().catch(() => {});
    const seen = new Set(pages), queue = [...pages];
    let bytes = 0, done = 0, fail = 0;
    const put = async (u) => {
      try {
        const res = await fetch(u, { cache: 'no-cache' });
        if (!res.ok) throw new Error(String(res.status));
        const blob = await res.clone().blob();
        bytes += blob.size;
        await cache.put(u, res);
        if (/text\/html/.test(res.headers.get('content-type') || '')) {
          const doc = new DOMParser().parseFromString(await blob.text(), 'text/html');
          for (const el of doc.querySelectorAll('img[src], script[src], link[rel="stylesheet"][href], link[rel="icon"][href]')) {
            const v = new URL(el.getAttribute('src') || el.getAttribute('href'), u);
            v.hash = '';
            if (v.origin === location.origin && !seen.has(v.href)) { seen.add(v.href); queue.push(v.href); }
          }
        }
      } catch { fail++; }
      done++;
      btn.textContent = `저장 중 ${done}/${seen.size}`;
    };
    btn.disabled = true;
    while (queue.length) {
      const batch = queue.splice(0);
      let k = 0;
      await Promise.all(Array.from({ length: 4 }, async () => { while (k < batch.length) await put(batch[k++]); }));
    }
    c.saved = { at: Date.now(), bytes, ids, n: done - fail, fail };
    save(); renderTrip();
    toast(fail ? `${fail}개 파일은 담지 못했습니다` : '미리 저장했습니다');
  }
  const mb = (b) => (b >= 1048576 ? `${Math.round(b / 1048576)}MB` : `${Math.max(1, Math.round(b / 1024))}KB`);
  const md = (d) => `${d.getMonth() + 1}월 ${d.getDate()}일`;
  function offText(c) {
    if (!canSave) return '이 브라우저는 미리 저장을 지원하지 않습니다.';
    if (!c.items.length) return '장소를 담으면 자료와 사진을 휴대폰에 저장해 둘 수 있습니다.';
    if (!c.saved) return '장소 자료·사진·식사 노트를 휴대폰에 담아 두면 인터넷이 없어도 열립니다.';
    const changed = coursePages(c).ids.some((id) => !c.saved.ids.includes(id));
    return `저장됨 · 사진 포함 ${mb(c.saved.bytes)} · ${md(new Date(c.saved.at))}${changed ? ' · 코스에 새 장소가 있어 다시 저장해야 합니다' : ''}`;
  }
  async function checkOffline(c, el) {
    if (!el || !canSave || !c.saved) return;
    const cache = await caches.open(OFF);
    const { ids } = coursePages(c);
    let have = 0;
    for (const id of ids) if (await cache.match(abs(url(`${placeById[id].doc}/`)))) have++;
    el.hidden = false;
    el.innerHTML = have === ids.length
      ? `${CHECK}${ids.length}곳 자료가 휴대폰에 있어요${swOn ? ' · 비행기 모드에서도 열립니다' : ''}`
      : `${ids.length}곳 가운데 ${have}곳만 휴대폰에 있습니다. 다시 저장하세요.`;
    el.classList.toggle('bad', have !== ids.length);
  }

  let tripSeg = sessionStorage.getItem('g:seg') || 'course';
  function renderTrip() {
    document.body.classList.remove('g-day');
    const c = curCourse();
    const pl = plan(c);
    const n = c.items.length;
    main.innerHTML = `<div class="g-trip">${head('출장 준비')}
      <div class="g-ctabs" role="group" aria-label="코스">${data.courses.map((x, k) => `<button type="button" aria-pressed="${k === data.ci}" data-ci="${k}">${esc(x.name)}</button>`).join('')}<button type="button" data-dup>+ 복제</button></div>
      <div class="g-seg" role="tablist">${[['course', '내 코스'], ['notes', '실무 체크·노트']].map(([k, t]) => `<button type="button" role="tab" data-seg="${k}" aria-selected="${tripSeg === k}">${t}</button>`).join('')}</div>
      <div class="g-pane" data-pane="course"${tripSeg === 'course' ? '' : ' hidden'}>
      <h2 class="g-h2">내 코스 · <button class="g-where${c.where ? '' : ' empty'}" type="button" data-where>${esc(c.where || areasOf(c) || '어디로?')}</button></h2>
      ${n ? `<p class="g-csub">${esc(summaryOf(c, pl))}</p>` : ''}
      <label class="g-start"><b>출발</b><input type="time" data-start value="${esc(c.start)}" aria-label="출발 시각"></label>
      ${!c.start && n ? '<p class="g-sub" style="margin:-8px 0 12px">출발 시각을 넣으면 장소마다 도착 시각과 점심 시각이 나옵니다.</p>' : ''}
      ${gapCard(c)}
      ${n ? `<ol class="g-course">${c.items.map((it, i) => {
        const p = placeById[it.place];
        if (!p) return '';
        const r = pl.rows[i], last = i === n - 1;
        // 시각: 계산되면 '09:30–11:00', 앞 구간 이동시간이 비어 계산이 끊기면 '계산할 수 없음'(시안 14)
        const tm = r.s != null ? `<span class="tm">${hhmm(r.s)}–${hhmm(r.e)}</span>` : c.start ? '<span class="tm no">계산할 수 없음</span>' : '';
        const lunch = pl.lunch === i ? `<span class="g-lunch">${FORK}점심 ${hhmm(r.e)}</span>` : '';
        const mv = last ? '' : it.mv?.min
          ? `<button class="g-move" type="button" data-mv="${i}">${MOVE_SVG[it.mv.how] || ''}${MOVES[it.mv.how] || '이동'} ${it.mv.min}분</button>`
          : `<button class="g-move empty" type="button" data-mv="${i}">${WARN}이동시간 미입력</button>`;
        return `<li><button class="g-num" type="button" data-edit="${i}" aria-label="${i + 1}번 ${esc(p.title)}: 자료 열기·순서 바꾸기">${i + 1}</button>
          <div class="row"><button class="nm" type="button" data-edit="${i}">${esc(p.title)}</button><span>·</span><button class="min" type="button" data-min="${i}">${it.min}분</button>${lunch}${tm}</div>
          ${!last && it.link?.trim() ? `<button class="g-bubble" type="button" data-link="${i}">${esc(it.link.trim())}</button>` : ''}${mv}</li>`;
      }).join('')}</ol>
      <div class="g-cut">${HOURGLASS}<b>20분 줄면:</b><input data-cut value="${esc(c.cut)}" placeholder="뺄 곳·줄일 이야기를 적어 두기"></div>`
        : '<p class="g-empty">아직 담은 장소가 없습니다. 방문할 곳을 순서대로 담고, 장소 사이에 이어 할 말을 적어 보세요.</p>'}
      <button class="g-add" type="button">+ 장소 담기</button>
      <div class="g-card g-off"><div class="top"><h3>현장에서 열기</h3>${canSave && n ? `<button class="g-btn square" type="button" data-save>${c.saved ? '다시 저장' : '이 코스 미리 저장'}</button>` : ''}</div>
        <p>${esc(offText(c))}</p><p class="ok" data-offok hidden></p></div>
      ${n ? '<a class="g-btn square g-dayopen" href="#day">하루 한 장 보기 ›</a>' : ''}
      </div><div class="g-pane" data-pane="notes"${tripSeg === 'notes' ? '' : ' hidden'}>
      ${departCheck(c)}
      <h2 class="g-h2">실무 노트</h2>
      ${[...new Set(D.notes.map((x) => x.doc))].map((doc) => { const ns = D.notes.filter((x) => x.doc === doc);
        return `<details class="g-notegrp"><summary class="g-h3">${esc(ns[0].dt || '')} <span class="c">${ns.length}</span></summary><ul class="g-links">${ns.map((x) => `<li><a href="${url(`${x.doc}/#${x.id}`)}">${esc(x.t)}${/휴무/.test(x.t) ? '<span class="g-chip">방문일 확인</span>' : ''}</a></li>`).join('')}</ul></details>`; }).join('')}</div></div>`;
    const redraw = () => { save(); renderTrip(); };
    $$('[data-seg]', main).forEach((b) => b.addEventListener('click', () => {
      tripSeg = b.dataset.seg; sessionStorage.setItem('g:seg', tripSeg);
      $$('[data-seg]', main).forEach((x) => x.setAttribute('aria-selected', String(x === b)));
      $$('[data-pane]', main).forEach((x) => { x.hidden = x.dataset.pane !== tripSeg; });
    }));
    checkOffline(c, $('[data-offok]', main));

    // 코스 탭: 다른 코스로 바꾸기, 지금 코스를 한 번 더 누르면 이름 바꾸기·지우기
    $$('[data-ci]', main).forEach((b) => b.addEventListener('click', () => {
      const k = +b.dataset.ci;
      if (k !== data.ci) { data.ci = k; redraw(); return; }
      sheet(`<h2>코스 이름</h2><p>탭에 보이는 이름입니다. 예: 기본 코스, 비 올 때</p>
        <form class="new"><input name="n" maxlength="12" value="${esc(c.name)}" autocomplete="off"><button class="g-btn square" type="submit">바꾸기</button></form>
        ${data.courses.length > 1 ? '<div class="acts"><button class="g-btn line" type="button" data-del>이 코스 지우기</button></div>' : ''}`,
      (el, close) => {
        $('form', el).addEventListener('submit', (e) => { e.preventDefault(); const v = e.target.n.value.trim(); if (v) c.name = v; close(); redraw(); });
        $('[data-del]', el)?.addEventListener('click', (e) => {
          const b2 = e.currentTarget;
          if (!b2.dataset.sure) { b2.dataset.sure = '1'; b2.textContent = '한 번 더 누르면 지워집니다'; return; }
          data.courses.splice(data.ci, 1); data.ci = Math.max(0, data.ci - 1); close(); redraw(); toast('코스를 지웠습니다');
        });
      });
    }));
    // 복제: 지금 코스를 통째로 복사해 비 올 때·늦어질 때 쓸 대안 코스를 만든다.
    $('[data-dup]', main).addEventListener('click', () => sheet(`<h2>코스 복제</h2><p>‘${esc(c.name)}’를 그대로 복사해 새 코스를 만듭니다. 복사한 뒤 장소와 순서를 바꿔 두세요.</p>
      <div class="opts">${['비 올 때', '늦어질 때', '짧게'].filter((x) => !data.courses.some((y) => y.name === x)).map((x) => `<button class="opt" type="button" data-n="${x}">${x}</button>`).join('')}</div>
      <form class="new"><input name="n" maxlength="12" placeholder="다른 이름" autocomplete="off"><button class="g-btn square" type="submit">만들기</button></form>`,
    (el, close) => {
      const mk = (v) => {
        v = v.trim(); if (!v) return;
        const copy = JSON.parse(JSON.stringify(c));
        copy.name = v; delete copy.saved;
        data.courses.push(copy); data.ci = data.courses.length - 1;
        close(); redraw(); toast(`‘${v}’ 코스를 만들었습니다`);
      };
      $$('[data-n]', el).forEach((b) => b.addEventListener('click', () => mk(b.dataset.n)));
      $('form', el).addEventListener('submit', (e) => { e.preventDefault(); mk(e.target.n.value); });
    }));
    $('[data-where]', main).addEventListener('click', () => sheet(`<h2>어디로 가나요?</h2><p>코스 제목과 하루 한 장 맨 위에 씁니다. 예: 부산 원도심</p>
      <form class="new"><input name="n" maxlength="20" value="${esc(c.where)}" placeholder="${esc(areasOf(c) || '부산 원도심')}" autocomplete="off"><button class="g-btn square" type="submit">저장</button></form>`,
    (el, close) => $('form', el).addEventListener('submit', (e) => { e.preventDefault(); c.where = e.target.n.value.trim(); close(); redraw(); })));
    $('[data-start]', main).addEventListener('change', (e) => { c.start = e.target.value; redraw(); });

    // 장소 담기: 관광지 화면처럼 지역 탭과 이름 검색으로 찾는다. 이미 담은 곳은 '담음'.
    $('.g-add', main).addEventListener('click', () => sheet(`<h2>장소 담기</h2><p>누른 곳이 코스 끝에 붙습니다.</p>
      <label class="g-search">${SEARCH_SVG}<input type="search" placeholder="장소 이름 검색" aria-label="장소 이름 검색"></label>
      ${areaTabs(false)}
      <div class="opts"></div>`,
      (el, close) => {
        let a = AREAS.includes(area) ? area : AREAS[0], q = '';
        const inCourse = new Set(c.items.map((it) => it.place));
        const draw = () => {
          const list = D.places.filter((p) => (q ? nameHit(p, q) : p.area === a));
          $('.opts', el).innerHTML = list.length ? list.map((p) => `<button class="opt row" type="button" data-p="${p.id}"><span>${esc(p.title)}${q ? ` <small style="color:var(--g-muted);font-weight:400">${esc(p.area)}</small>` : ''}</span>${inCourse.has(p.id) ? '<span class="g-chip">담음</span>' : ''}</button>`).join('')
            : '<p class="g-empty">찾는 장소가 없습니다.</p>';
          $$('.g-areas button', el).forEach((b) => b.setAttribute('aria-pressed', String(!q && b.dataset.a === a)));
          $$('.opt', el).forEach((b) => b.addEventListener('click', () => { c.items.push({ place: b.dataset.p, min: 60, link: '' }); close(); redraw(); }));
        };
        $$('.g-areas button', el).forEach((b) => b.addEventListener('click', () => { a = b.dataset.a; q = ''; $('input', el).value = ''; draw(); }));
        $('input', el).addEventListener('input', (e) => { q = e.target.value.trim().toLowerCase(); draw(); });
        draw();
      }));
    $$('[data-min]', main).forEach((b) => b.addEventListener('click', () => {
      const i = +b.dataset.min;
      sheet(`<h2>머무는 시간</h2><div class="opts grid">${[20, 30, 40, 60, 90, 120, 150, 180].map((m) => `<button class="opt" type="button" data-m="${m}">${fmtMin(m)}</button>`).join('')}</div>`,
        (el, close) => $$('.opt', el).forEach((o) => o.addEventListener('click', () => { c.items[i].min = +o.dataset.m; close(); redraw(); })));
    }));
    // 장소 번호·이름: 자료 열기, 순서 바꾸기, 빼기
    $$('[data-edit]', main).forEach((b) => b.addEventListener('click', () => {
      const i = +b.dataset.edit, p = placeById[c.items[i].place];
      sheet(`<h2>${i + 1}. ${esc(p.title)}</h2><div class="opts">
        <a class="opt row" href="${placeHref(p)}">자료 열기 <span style="margin-left:auto">›</span></a>
        ${i < n - 1 ? `<button class="opt" type="button" data-a="link">${c.items[i].link?.trim() ? '이어 할 말 고치기' : '이어 할 말 쓰기'}</button>` : ''}
        <button class="opt" type="button" data-a="-1"${i ? '' : ' disabled'}>앞으로 옮기기 ↑</button>
        <button class="opt" type="button" data-a="1"${i < n - 1 ? '' : ' disabled'}>뒤로 옮기기 ↓</button>
        <button class="opt" type="button" data-a="rm">코스에서 빼기</button></div>`,
      (el, close) => $$('[data-a]', el).forEach((o) => o.addEventListener('click', () => {
        if (o.dataset.a === 'link') { close(); linkSheet(i); return; }
        if (o.dataset.a === 'rm') c.items.splice(i, 1);
        else { const [x] = c.items.splice(i, 1); c.items.splice(i + +o.dataset.a, 0, x); }
        close(); redraw();
      })));
    }));
    // 이동시간: 다음 장소까지 어떻게·몇 분
    $$('[data-mv]', main).forEach((b) => b.addEventListener('click', () => {
      const i = +b.dataset.mv, it = c.items[i];
      let how = it.mv?.how || 'walk';
      sheet(`<h2>${esc(placeById[it.place].title)} → ${esc(placeById[c.items[i + 1].place].title)}</h2><p>어떻게 가고, 몇 분 걸리나요?</p>
        <div class="g-seg" role="group" aria-label="이동 수단">${Object.entries(MOVES).map(([k, l]) => `<button type="button" data-h="${k}" aria-pressed="${k === how}">${l}</button>`).join('')}</div>
        <div class="opts grid">${[5, 10, 15, 20, 25, 30, 40, 50, 60].map((m) => `<button class="opt" type="button" data-m="${m}"${it.mv?.min === m ? ' aria-pressed="true"' : ''}>${m}분</button>`).join('')}</div>
        ${it.mv?.min ? '<div class="acts"><button class="g-btn line" type="button" data-clear>이동시간 지우기</button></div>' : ''}`,
      (el, close) => {
        $$('[data-h]', el).forEach((h) => h.addEventListener('click', () => {
          how = h.dataset.h;
          $$('[data-h]', el).forEach((x) => x.setAttribute('aria-pressed', String(x === h)));
          if (it.mv?.min) { it.mv.how = how; save(); renderTrip(); }
        }));
        $$('[data-m]', el).forEach((o) => o.addEventListener('click', () => { it.mv = { how, min: +o.dataset.m }; close(); redraw(); }));
        $('[data-clear]', el)?.addEventListener('click', () => { delete it.mv; close(); redraw(); });
      });
    }));
    $$('[data-gap]', main).forEach((g) => {
      const hs = $$('[data-gh]', g);
      hs.forEach((h) => h.addEventListener('click', () => hs.forEach((x) => x.setAttribute('aria-pressed', String(x === h)))));
      const put = () => {
        const m = Math.round(+$('input', g).value);
        if (!(m >= 1 && m <= 300)) { toast('몇 분인지 넣어 주세요'); $('input', g).focus(); return; }
        c.items[+g.dataset.gap].mv = { how: hs.find((x) => x.getAttribute('aria-pressed') === 'true')?.dataset.gh || 'walk', min: m };
        redraw();
      };
      $('[data-gput]', g).addEventListener('click', put);
      $('input', g).addEventListener('keydown', (e) => { if (e.key === 'Enter') put(); });
    });
    // 이어 할 말(시안 14): 적힌 것만 말풍선으로 보이고, 누르면 고친다. 빈 곳은 장소 이름을 눌러 '이어 할 말 쓰기'.
    function linkSheet(i) {
      const it = c.items[i];
      sheet(`<h2>${esc(placeById[it.place].title)} → ${esc(placeById[c.items[i + 1].place].title)}</h2><p>다음 장소로 넘어가며 할 말입니다. 하루 한 장에도 나옵니다.</p>
        <form class="new col"><textarea name="t" rows="3" maxlength="140" placeholder="예: 산복도로 버스로 내려가며 피란민 이야기를 잇는다">${esc(it.link || '')}</textarea><button class="g-btn square" type="submit">저장</button></form>`,
      (el, close) => $('form', el).addEventListener('submit', (e) => { e.preventDefault(); it.link = e.target.t.value.trim(); close(); redraw(); }));
    }
    $$('[data-link]', main).forEach((b) => b.addEventListener('click', () => linkSheet(+b.dataset.link)));
    $('[data-cut]', main)?.addEventListener('input', (e) => { c.cut = e.target.value; save(); });
    $('[data-save]', main)?.addEventListener('click', (e) => saveOffline(c, e.currentTarget));
  }

  // ---------- 하루 한 장: 투어 당일 보거나 종이로 뽑는 한 장 ----------
  const WD = '일월화수목금토';
  function renderDay() {
    document.body.classList.add('g-day');
    const c = curCourse(), pl = plan(c), n = c.items.length;
    const dt = /^\d{4}-\d{2}-\d{2}$/.test(c.date || '') ? new Date(`${c.date}T00:00`) : null;
    const rows = c.items.map((it, i) => {
      const p = placeById[it.place];
      if (!p) return '';
      const r = pl.rows[i], last = i === n - 1;
      const chips = (pl.lunch === i ? `<span class="g-chip">${FORK}점심 ${hhmm(r.e)}</span>` : '')
        + (r.s == null && c.start && i && !c.items[i - 1].mv?.min ? '<span class="g-chip">이동시간 미입력</span>' : '');
      // 장소마다 현장 바로가기(시안 15, Gemini): 9절 자료는 3분 해설·걸을 길, 그 밖의 자료는 자료 열기
      const go = p.nine ? [[p.talk || 's5', '3분 해설'], ['s4', '걸을 길']].map(([s, t]) => `<a href="${placeHref(p, s)}">${t} ›</a>`).join('') : `<a href="${placeHref(p)}">자료 열기 ›</a>`;
      // 시안 15: 이름 옆에 점심·미입력 표, 아랫줄에 바로가기와 오른쪽 끝 이동(→ 그림 수단 분)
      const mv = !last && it.mv?.min ? `<small class="mv">→ ${MOVE_SVG[it.mv.how] || ''}${(MOVES[it.mv.how] || '이동').replace('·택시', '')} ${it.mv.min}분</small>` : '';
      return `<tr><td class="t">${r.s != null ? hhmm(r.s) : '–'}</td><td class="n"><div class="nm"><b>${esc(p.title)}</b>${chips}<span class="m">${it.min}분</span></div><div class="go">${go}${mv}</div></td></tr>`;
    }).join('');
    const links = c.items.slice(0, -1).map((it, i) => (it.link?.trim() ? `<li><span class="k">${i + 1}→${i + 2}</span><span class="b">${esc(it.link.trim())}</span></li>` : '')).join('');
    const groups = new Map(), regional = [];
    for (const p of [...new Set(c.items.map((it) => placeById[it.place]).filter(Boolean))]) {
      const f = foodOf(p);
      if (f?.near) { if (!groups.has(f.g)) groups.set(f.g, []); groups.get(f.g).push(p); } else if (f) regional.push(p);
    }
    const food = [...groups.keys()].map((g) => {
      const G = F.groups[g];
      const veg = G.r.filter((x) => x.k === '채식').length, hal = G.r.filter((x) => x.k === '할랄').length, etc = G.r.length - veg - hal;
      const parts = [veg ? `채식 ${veg}` : '', hal ? `할랄 ${hal}` : '', etc ? `기타 ${etc}` : '', G.er.length ? `응급실 ${G.er.length}(${G.er.join(', ')})` : ''].filter(Boolean).join(' · ');
      return `<li><b>${esc(G.t.split(' — ')[0])}</b> — ${esc(parts || '식당 정보 없음')}</li>`;
    }).join('') + (regional.length ? `<li><b>${esc(regional.map((p) => p.title).join(', '))}</b> — 가까운 묶음 없음, 지역 식사 노트 참고</li>` : '');
    const stale = [...groups.keys()].flatMap((g) => F.groups[g].r.filter((x) => daysSince(x.d) > STALE_DAYS))
      .map((x) => `<p class="st"><span class="g-chip g-stale">다시 확인 필요</span>${esc(x.n)} · 확인일 ${x.d ? `${+x.d.slice(5, 7)}월 ${+x.d.slice(8)}일` : '없음'}</p>`).join('');
    const pill = [c.name, c.start ? `${c.start} 출발` : '출발 시각 미정', pl.end != null ? `${hhmm(pl.end)} 끝` : ''].filter(Boolean).join(' · ');
    main.innerHTML = `<div class="g-daybar"><a href="#"><span class="ch" aria-hidden="true">‹</span>출장 준비</a><h1>하루 한 장</h1><button class="pr" type="button" data-print>인쇄</button></div>
      <article class="g-paper">
        <h2 class="when"><button type="button" data-date class="${dt ? '' : 'nodate'}">${dt ? `${md(dt)}(${WD[dt.getDay()]})` : '날짜 정하기'}</button> · ${esc(c.where || areasOf(c) || '코스')}</h2>
        <p class="pill">${esc(pill)}</p>
        ${n ? `<table class="g-tt"><tbody>${rows}</tbody></table>` : '<p class="g-empty">코스에 담은 장소가 없습니다.</p>'}
        ${links ? `<h3>이어 할 말</h3><ul class="g-say">${links}</ul>` : ''}
        ${food ? `<h3>식당·응급실</h3><ul class="g-dfood">${food}</ul>${stale}` : ''}
        ${c.cut?.trim() ? `<div class="g-cut">${HOURGLASS}<b>20분 줄면:</b><span>${esc(c.cut.trim())}</span></div>` : ''}
        <p class="foot">이 한 장은 휴대폰 안에서 만들었습니다</p>
      </article>`;
    $('[data-print]', main).addEventListener('click', () => print());
    $('[data-date]', main).addEventListener('click', () => sheet(`<h2>투어 날짜</h2><p>하루 한 장 맨 위에 씁니다.</p>
      <form class="new"><input name="d" type="date" value="${esc(c.date || '')}"><button class="g-btn square" type="submit">저장</button></form>`,
    (el, close) => $('form', el).addEventListener('submit', (e) => { e.preventDefault(); c.date = e.target.d.value; save(); close(); renderDay(); })));
  }

  // 복습: 회상 질문 / 외울 것 / 영어 카드 / 짝 비교
  let mode = sessionStorage.getItem('g:mode') || 'terms';
  let only = '';
  let rarea = '', rq = ''; // 복습 범위: 전체가 기본, 지역으로 좁히거나 장소 이름으로 찾아 한 곳만
  let pos = 0, flipped = false;
  let rOpen = false, ragain = false; // 지역 펼침, 다시 볼 카드만 보기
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
    if (ragain) return cards.filter((c) => data.again[c.id]);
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
    const ask = { recall: '소리 내어 답해 볼까요?', remember: '빈칸을 채워 볼까요?', terms: '영어로 뭐라고 할까요?', pairs: '두 곳이 어떻게 다른가요?' }[mode];
    const againN = (ragain ? cards : deck()).filter((x) => data.again[x.id]).length;
    const inAgain = c && !!data.again[c.id];
    const pickLabel = only ? placeById[only].title : rarea || '전체';
    main.innerHTML = `${head('복습')}
      <div class="g-seg" role="group" aria-label="복습 갈래">${modes.map(([k, l]) => `<button type="button" aria-pressed="${k === mode}" data-mode="${k}">${l}</button>`).join('')}</div>
      <div class="g-pick rv" data-open="${rOpen}">${pickBtn(esc(pickLabel), rOpen)}
      <div class="g-areas rv${gridK(areasW.length + 1)}" role="group" aria-label="지역">${[['', '전체'], ...areasW.map((a) => [a, a])].map(([a, t]) => `<button type="button" aria-pressed="${a === rarea && (!!a || !only)}" data-rarea="${esc(a)}">${esc(t).replace('·', '·<wbr>')}</button>`).join('')}</div></div>
      <label class="g-search sm">${SEARCH_SVG}<input type="search" value="${esc(rq)}" placeholder="장소 이름으로 좁히기" aria-label="장소 이름으로 좁히기"></label>
      <div class="g-filter" data-places>${placeChips()}</div>
      ${ragain ? `<p class="g-again on">다시 볼 카드 ${cards.length}장만 보는 중 · <button type="button" data-again-off>모든 카드로</button></p>`
        : againN ? `<p class="g-again"><button type="button" data-again-on>다시 볼 카드 ${againN}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></button></p>` : ''}
      ${c ? `<div class="g-card g-flash${flipped ? ' is-back' : ''}">
          <div class="k">${RIBBON}${esc(c.k)}</div>
          ${!flipped ? `<div class="f ${c.size}">${esc(c.front)}</div><p class="ask">${ask}</p>
              <button class="g-btn square" type="button" data-show>정답 보기</button>`
            : c.pair ? `<div class="f back"><span>먼저 소리 내어 답한 뒤, 두 장을 펼쳐 비교해 보세요.<br><br>${c.pair.map((p) => `<a href="${placeHref(p)}">${esc(p.title)} 펼치기 ›</a>`).join('<br>')}</span></div>`
            : `<div class="f back">${c.en ? `<span><span class="en">${esc(c.back)}</span>${esc(c.front)}</span>` : `<span>${esc(c.back)}</span>`}</div>`}
        </div>
        ${flipped ? `<div class="g-two"><button class="g-btn line" type="button" data-again>다시 볼 카드로</button><button class="g-btn" type="button" data-know>알아요</button></div>
        <p class="g-sub g-again-n">${inAgain ? `다시 볼 카드 ${againN}장에 들어 있음` : `다시 볼 카드 ${againN} → ${againN + 1}`}</p>` : ''}
        <div class="g-count">${pos + 1} / ${cards.length}</div>
        ${flipped ? `<p class="g-sub g-known">외운 카드 ${known}장${known ? ' · <button class="g-who" type="button" data-reset>처음부터</button>' : ''}</p>` : ''}`
        : ragain ? '<p class="g-empty">다시 볼 카드가 없습니다.</p>'
        : '<p class="g-empty">이 갈래에는 아직 카드가 없습니다. 9절로 정리된 자료부터 회상 질문·외울 것이 생깁니다.</p>'}
      ${pairTeaser ? `<button class="g-card g-pair" type="button" data-mode="pairs" style="width:100%;text-align:left;cursor:pointer"><div class="k">${RIBBON}짝 비교</div><div class="q">${esc(pairTeaser.q)}</div></button>` : ''}`;
    $$('[data-mode]', main).forEach((b) => b.addEventListener('click', () => { mode = b.dataset.mode; sessionStorage.setItem('g:mode', mode); only = ''; pos = 0; flipped = false; renderReview(); }));
    $$('[data-rarea]', main).forEach((b) => b.addEventListener('click', () => { rarea = b.dataset.rarea; rOpen = false; only = ''; pos = 0; flipped = false; renderReview(); }));
    const bindChips = () => $$('[data-only]', main).forEach((b) => b.addEventListener('click', () => { only = only === b.dataset.only ? '' : b.dataset.only; pos = 0; flipped = false; renderReview(); }));
    bindChips();
    $('.g-search input', main).addEventListener('input', (e) => { rq = e.target.value; $('[data-places]', main).innerHTML = placeChips(); bindChips(); });
    $('[data-pick]', main).addEventListener('click', () => { rOpen = !rOpen; renderReview(); });
    $('[data-show]', main)?.addEventListener('click', () => { flipped = true; renderReview(); });
    $('[data-again-on]', main)?.addEventListener('click', () => { ragain = true; pos = 0; flipped = false; renderReview(); });
    $('[data-again-off]', main)?.addEventListener('click', () => { ragain = false; pos = 0; flipped = false; renderReview(); });
    // 알아요: 외운 카드로 옮기고 다시 볼 카드에서 뺀다. 다시 볼 카드로: 모음에 넣고 다음 카드로.
    $('[data-know]', main)?.addEventListener('click', () => { data.known[c.id] = 1; delete data.again[c.id]; save(); flipped = false; renderReview(); });
    $('[data-again]', main)?.addEventListener('click', () => { data.again[c.id] = 1; delete data.known[c.id]; save(); pos = (pos + 1) % Math.max(cards.length, 1); flipped = false; renderReview(); });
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
    if (LITE) return; // 공부 기능이 없는 판: 읽은 절 기록·책갈피를 붙이지 않는다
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
    let ticking = false, lastTitle = '', PG = false;
    const check = () => {
      ticking = false;
      if (PG) return;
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
      // 소제목(h3)은 글자 붙은 알약, 절 제목(h2)은 네모 단추(시안 13)
      const b = Object.assign(document.createElement('button'), { type: 'button', className: 'g-mark', innerHTML: `<span class="pill">${MARK}${h.tagName === 'H3' ? '<span class="w">책갈피</span>' : ''}</span>` });
      b.setAttribute('aria-label', '다시 볼 대목으로 표시');
      const sync = () => {
        const on = data.marks.some((m) => m.hid === hid);
        b.setAttribute('aria-pressed', String(on));
        const w = $('.w', b); if (w) w.textContent = on ? '저장됨' : '책갈피';
      };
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

    // ---------- 한 화면 넘김(2026-12-17 사용자 "스크롤보다 화면에 딱 맞게", Codex 시안 C·D) ----------
    // 첫 장은 사진·질문·9절 타일만. 절을 고르면 위 절 칩 · 가운데 카드 · 아래 넘김 막대로 바뀌고,
    // 절 본문은 화면 높이에 맞춰 카드로 잘라 좌우로 넘긴다(소제목마다 새 카드, 넘치면 '이어서' 카드).
    PG = pagerInit(mine[0]);
  }

  function pagerInit(p) {
    const sh = $('.sheet'), cover = sh && $('.g-cover', sh);
    if (!sh || !cover) return false;
    const orig = $$(':scope > section[id^="s"]', sh);
    if (!orig.length) return false;
    const root = document.documentElement;
    root.classList.add('g-pg');
    const groups = orig.map((s) => ({ id: s.id, nodes: [...s.children] }));
    const foot = $(':scope > footer', sh);
    if (foot) groups[groups.length - 1].nodes.push(foot);
    orig.forEach((s) => s.remove());
    const secInfo = Object.fromEntries(p.secs.map((s, i) => [s.id, { i, t: s.t.replace(/:.*$/, '') }]));
    const findNode = (id) => groups.find((g) => g.id === id || g.nodes.some((n) => n.id === id || n.querySelector?.('#' + CSS.escape(id))));

    // 첫 장: 1분 핵심은 단추로(누르면 아래에서 올라오는 판), 9절 차례는 3x3 타일
    const rem = $('.g-remember', cover);
    const jump = $('.g-jump', cover);
    if (rem && jump) {
      rem.hidden = true;
      jump.insertAdjacentHTML('afterbegin', '<a href="#" data-rem>1분 핵심</a>');
      $('[data-rem]', jump).addEventListener('click', (e) => {
        e.preventDefault();
        const items = $$('li', rem).map((li) => { const s = $('summary', li)?.textContent || li.textContent; const r = $('details > p', li)?.textContent || ''; return '<li><b>' + esc(s) + '</b>' + (r ? '<br>' + esc(r) : '') + '</li>'; }).join('');
        sheet('<h2>1분 핵심</h2><ul class="g-remlist">' + items + '</ul><div class="acts"><button class="g-btn" type="button" data-x>닫기</button></div>', (el, close) => $('[data-x]', el).addEventListener('click', close));
      });
    }

    const chips = document.createElement('nav');
    chips.className = 'g-pg-chips';
    chips.setAttribute('aria-label', '절');
    chips.innerHTML = '<a href="#" data-toc>차례</a>' + groups.map((g) => '<a href="#' + g.id + '" data-c="' + g.id + '"><b>' + ((secInfo[g.id]?.i ?? 0) + 1) + '</b>' + esc(secInfo[g.id]?.t || '') + '</a>').join('');
    const bar = document.createElement('div');
    bar.className = 'g-pg-bar';
    bar.innerHTML = '<button type="button" data-prev aria-label="앞 장">‹</button><span class="dots"></span><span class="n"></span><button type="button" data-next aria-label="다음 장">›</button>';
    sh.before(chips);
    sh.after(bar);

    let cards = [], cur = 0, dirty = true;
    const reading = () => root.classList.contains('g-pg-read');
    const size = () => {
      const tabs = $('.g-tabs');
      const h = innerHeight - sh.getBoundingClientRect().top - bar.offsetHeight - (tabs ? tabs.offsetHeight : 0);
      sh.style.setProperty('--pg-h', Math.max(240, Math.floor(h)) + 'px');
    };
    const plain = (h) => { const c = h.cloneNode(true); c.querySelectorAll('button').forEach((b) => b.remove()); return c.textContent.trim(); };
    const isHead = (n) => n && (/^H[2-4]$/.test(n.tagName) || n.classList?.contains('g-pg-cont'));
    function build() {
      const keep = cards[cur]?.first;
      cards.forEach((c) => c.el.remove());
      cards = [];
      size();
      const H = sh.clientHeight;
      for (const g of groups) {
        let card = null, label = '';
        const open = (cont) => {
          const el = document.createElement('section');
          el.className = 'g-pg-card';
          el.dataset.sec = g.id;
          if (!cards.some((c) => c.sec === g.id)) el.id = g.id;
          if (cont && label) el.insertAdjacentHTML('beforeend', '<p class="g-pg-cont">' + esc(label) + ' · 이어서</p>');
          sh.append(el);
          card = { el, sec: g.id, first: null, n: 0 };
          cards.push(card);
        };
        const queue = [...g.nodes];
        let forceNew = false;
        const over = () => card.el.scrollHeight > H + 1;
        while (queue.length) {
          const node = queue.shift();
          if (!card || forceNew) { open(forceNew); forceNew = false; }
          else if (node.tagName === 'H3' && card.n && !(card.n === 1 && isHead(card.el.lastElementChild))) open(false);
          card.el.append(node);
          card.n++;
          if (!card.first) card.first = node;
          if (/^H[23]$/.test(node.tagName)) label = plain(node);
          if (!over()) continue;
          if (card.n > 1) {
            // 넘치면 새 카드로. 바로 앞이 제목뿐이면 제목도 같이 넘긴다.
            const carry = [node];
            let prev = node.previousElementSibling;
            while (prev && isHead(prev) && !prev.classList.contains('g-pg-cont') && carry.length < card.n) { carry.unshift(prev); prev = prev.previousElementSibling; }
            if (carry.length < card.n) {
              carry.forEach((x) => x.remove());
              card.n -= carry.length;
              open(true);
              carry.forEach((x) => { card.el.append(x); card.n++; if (!card.first) card.first = x; });
              if (!over()) continue;
            }
          }
          // 한 덩이가 화면보다 길면(긴 목록·사진 두 장·용어 상자) 안의 항목을 나눠 다음 카드로 넘긴다.
          if (!/^(UL|OL|DIV|BLOCKQUOTE|DL)$/.test(node.tagName) || node.children.length < 2) continue;
          const rest = node.cloneNode(false);
          rest.removeAttribute('id');
          while (over() && node.children.length > 1) rest.prepend(node.lastElementChild);
          if (node.tagName === 'OL') rest.start = (node.start || 1) + node.children.length;
          if (rest.children.length) { queue.unshift(rest); forceNew = true; }
        }
      }
      dirty = false;
      const k = keep ? cards.findIndex((c) => c.el.contains(keep)) : -1;
      cur = -1;
      go(k < 0 ? 0 : k, false);
    }
    const go = (i, smooth = true) => {
      i = Math.max(0, Math.min(cards.length - 1, i));
      sh.scrollTo({ left: i * sh.clientWidth, behavior: smooth ? 'smooth' : 'instant' });
      if (!smooth) setCur(i);
    };
    function setCur(i) {
      if (i === cur || !cards[i]) return;
      cur = i;
      const c = cards[i], same = cards.filter((x) => x.sec === c.sec), k = same.indexOf(c);
      $$('[data-c]', chips).forEach((a) => {
        const on = a.dataset.c === c.sec;
        a.setAttribute('aria-current', String(on));
        if (on) chips.scrollTo({ left: a.offsetLeft - chips.clientWidth / 2 + a.offsetWidth / 2, behavior: 'smooth' });
      });
      $('.dots', bar).innerHTML = same.length > 1 && same.length <= 12 ? same.map((_, j) => '<i' + (j === k ? ' class="on"' : '') + '></i>').join('') : '';
      $('.n', bar).textContent = (secInfo[c.sec] ? secInfo[c.sec].i + 1 + '절 ' : '') + (k + 1) + '/' + same.length;
      $('[data-prev]', bar).disabled = i === 0;
      $('[data-next]', bar).disabled = i === cards.length - 1;
      if (location.hash.slice(1) !== c.sec && reading()) history.replaceState(null, '', '#' + c.sec);
      if (user && !LITE) {
        let changed = false;
        if (data.last?.sec !== c.sec) { data.last = { place: p.id, sec: c.sec }; changed = true; }
        const pr = (data.prog[p.id] ||= { read: [] });
        if (k === same.length - 1 && !pr.read.includes(c.sec)) { pr.read.push(c.sec); changed = true; }
        if (changed) { pr.t = Date.now(); save(); paintRead(); }
      }
    }
    const paintRead = () => {
      const r = readOf(p);
      $$('[data-g-sec], [data-c]', document).forEach((a) => a.classList.toggle('done', r.includes(a.dataset.gSec || a.dataset.c)));
      const n = $('[data-g-read]'); if (n) n.textContent = r.length;
      const b = $('[data-g-readbar]'); if (b) b.style.width = (r.length / p.secs.length) * 100 + '%';
    };
    let tick = false;
    sh.addEventListener('scroll', () => {
      if (tick) return;
      tick = true;
      requestAnimationFrame(() => { tick = false; setCur(Math.round(sh.scrollLeft / sh.clientWidth)); });
    }, { passive: true });
    $('[data-prev]', bar).addEventListener('click', () => go(cur - 1));
    $('[data-next]', bar).addEventListener('click', () => go(cur + 1));
    addEventListener('keydown', (e) => {
      if (!reading() || e.target.closest?.('input, textarea')) return;
      if (e.key === 'ArrowRight') go(cur + 1);
      if (e.key === 'ArrowLeft') go(cur - 1);
    });
    function show() {
      const id = decodeURIComponent(location.hash.slice(1));
      const g = id && findNode(id);
      if (!g) { root.classList.remove('g-pg-read'); scrollTo(0, 0); paintRead(); return; }
      root.classList.add('g-pg-read');
      scrollTo(0, 0);
      if (dirty) build(); else size();
      const el = document.getElementById(id);
      const k = cards.findIndex((c) => c.el === el || c.el.contains(el));
      go(k < 0 ? 0 : k, false);
    }
    addEventListener('hashchange', show);
    let rt = 0;
    const relayout = () => { clearTimeout(rt); rt = setTimeout(() => { if (reading()) build(); else dirty = true; }, 150); };
    addEventListener('resize', relayout);
    new MutationObserver(relayout).observe(root, { attributes: true, attributeFilter: ['data-fs'] });
    show();
    return true;
  }

  function render() {
    if (screen === 'home') renderHome();
    else if (screen === 'places') renderPlaces();
    else if (screen === 'trip') (location.hash === '#day' ? renderDay() : renderTrip());
    else if (screen === 'review') renderReview();
  }

  render();
  if (screen === 'trip') addEventListener('hashchange', () => { render(); scrollTo(0, 0); });
  if (document.documentElement.classList.contains('g-doc')) initDoc();
  if (!user && !LITE) pickUser(false); // 자료만 보는 판은 이름을 묻지 않는다
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register(url('sw.js')).catch(() => {});
})();
