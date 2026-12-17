// 교육자료 홈페이지 build.
// materials.json에 적힌 자료(HTML 한 장 + 그 옆의 사진)를 docs/<slug>/ 로 옮기고,
// 앱 화면 4개(공부방·관광지·출장 준비·복습)와 그 화면이 읽는 docs/app/data.js 를 만든다.
// 화면 디자인 기준: design/mockup/codex/01~05 (2026-12-10 사용자가 고른 시안).
// 원본 파일은 읽기만 한다. docs/ 는 매번 지우고 새로 만든다.
//
// 실행: node build.mjs         (이 폴더에서) 전체판 → docs/
//       node build.mjs seoul   서울판 → site-seoul/ (서울 관광지 자료 + 서울 일정에 함께 도는 경기권 몇 곳. 공부방·복습·출장 준비·실무 노트·진도·책갈피 없음. 화면은 관광지 하나)
import { readFileSync, writeFileSync, rmSync, mkdirSync, copyFileSync, existsSync, statSync, readdirSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
// 판(variant): 인자가 없으면 전체판. 판 이름을 주면 그 지역 자료만 따로 굽는다.
// extra: 지역이 달라도 판에 넣을 자료(서울 일정에 함께 도는 경기권 — 2026-12-13 협회 일정표의 DMZ·오두산·수원화성).
const VARIANTS = { seoul: { out: 'site-seoul', area: '서울', extra: ['dmz', 'odusan', 'suwon-hwaseong'] } };
const vname = process.argv[2] || '';
if (vname && !VARIANTS[vname]) { console.error(`모르는 판: ${vname} (쓸 수 있는 것: ${Object.keys(VARIANTS).join(', ')})`); process.exit(1); }
const V = VARIANTS[vname] || null;
const out = join(root, V ? V.out : 'docs');
const appSrc = join(root, 'app');
const site = JSON.parse(readFileSync(join(root, 'materials.json'), 'utf8'));
// 판에 넣을 자료: 그 지역 자료만. 다른 지역 장이 섞인 묶음(areas 에 다른 지역이 있는 것)은 뺀다.
const materials = V ? site.materials.filter((m) => V.extra.includes(m.slug) || (m.area === V.area && Object.values(m.areas ?? {}).every((a) => a === V.area))) : site.materials;
const pairs = JSON.parse(readFileSync(join(appSrc, 'pairs.json'), 'utf8'));
// 가이드 한자(https://hanja-guide.pages.dev, 별도 사이트·로그인)에 있는 관광지만 「이 곳 한자」 링크를 건다. 목록이 없으면 링크 없이 굽는다.
const HANJA_URL = 'https://hanja-guide.pages.dev/';
const hanjaList = join(root, '..', '..', 'HanjaGuide', 'public', 'data', 'places.json');
const hanjaSlugs = existsSync(hanjaList) ? new Set(JSON.parse(readFileSync(hanjaList, 'utf8')).map((x) => x.slug)) : (console.warn('가이드 한자 목록 없음: 「이 곳 한자」 링크 없이 굽는다'), new Set());

const CHARSET = '<meta charset="utf-8">';
const VIEWPORT = '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">';
const ROBOTS = '<meta name="robots" content="noindex, nofollow">';
const VER = Date.now().toString(36); // css·js 캐시 무효화용

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const strip = (s) => String(s).replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const firstSentence = (t) => (t.match(/^(.+?[.?!])(?:\s|$)/) || [, t])[1];

// ---------- 하단 4탭 ----------
const ICON = {
  home: '<svg viewBox="0 0 24 24"><path d="M3 5.5c3-1.2 6-1.2 9 .8v13c-3-2-6-2-9-.8z"/><path d="M21 5.5c-3-1.2-6-1.2-9 .8v13c3-2 6-2 9-.8z"/></svg>',
  places: '<svg viewBox="0 0 24 24"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle class="hole" cx="12" cy="9.5" r="2.6"/></svg>',
  trip: '<svg viewBox="0 0 24 24"><rect x="3" y="7" width="18" height="13" rx="2.5"/><path d="M8.5 7V5.2A1.7 1.7 0 0 1 10.2 3.5h3.6a1.7 1.7 0 0 1 1.7 1.7V7"/></svg>',
  review: '<svg viewBox="0 0 24 24"><path d="M12 3 3 8l9 5 9-5z"/><path d="m3 12 9 5 9-5"/><path d="m3 16 9 5 9-5"/></svg>',
};
const TABS = [['home', '공부방', './'], ['places', '관광지', 'places/'], ['trip', '출장 준비', 'trip/'], ['review', '복습', 'review/']];
// 판은 화면이 관광지 하나라 하단 탭을 두지 않는다.
const tabbar = (rel, cur) => (V ? '' : `<nav class="g-tabs" aria-label="메뉴">${TABS.map(([k, label, href]) =>
  `<a href="${rel}${href}"${k === cur ? ' aria-current="page"' : ''}>${ICON[k]}<span>${label}</span></a>`).join('')}</nav>`);
const headTags = (rel) => `<meta name="g-root" content="${rel}">
<link rel="stylesheet" href="${rel}app/app.css?v=${VER}">
<script src="${rel}app/data.js?v=${VER}" defer></script>
<script src="${rel}app/app.js?v=${VER}" defer></script>`;

// ---------- 자료에서 공부 데이터 뽑기 ----------
// 영어 용어 표: 칸이 2개 이상인 줄의 앞 두 칸. 머리줄(th)은 건너뛴다. 묶음 이름은 바로 앞 h3.
function termsFrom(html) {
  const terms = [];
  let group = '';
  for (const m of html.matchAll(/<h3[^>]*>([\s\S]*?)<\/h3>|<tr[^>]*>([\s\S]*?)<\/tr>/g)) {
    if (m[1] !== undefined) { group = strip(m[1]); continue; }
    if (/<th/i.test(m[2])) continue;
    const cells = [...m[2].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((c) => strip(c[1]));
    if (cells.length >= 2 && cells[0] && cells[1]) terms.push({ ko: cells[0], en: cells[1], g: /영어/.test(group) ? '' : group });
  }
  return terms;
}

// 9절 틀 자료(교육자료/_틀/관광지-9절-틀.md).
// 원고마다 1절 모양이 조금씩 다르다:
//  - 여는 질문: DDP는 note 상자(h4 '여는 질문' + 질문과 안내 한 단락), 다른 자료는 terms-box 상자 안 따옴표 질문
//  - 외울 것: h3·h4 '…외울 것…' 아래 ol·ul (note 상자 안일 수도 있다)
//  - '먼저 볼 곳' 단락이 1절 첫 단락이면 첫 장의 안내문으로 옮긴다
const SECTION = (id) => new RegExp(`<section\\b[^>]*\\bid="${id}"[^>]*>([\\s\\S]*?)</section>`);
function parseNine(html) {
  const secs = [...html.matchAll(/<section\b[^>]*\bid="(s[1-9])"[^>]*>\s*<h2[^>]*>(?:<span class="num">\d<\/span>)?([\s\S]*?)<\/h2>/g)].map((m) => ({ id: m[1], t: strip(m[2]) }));
  const sec = (id) => (html.match(SECTION(id)) || [, ''])[1];
  const s1 = sec('s1');
  let q = '', lede = '';
  const blocks = { note: '', remember: '', lede: '' };

  const note = s1.match(/<div class="note[^"]*">\s*<h4>여는 질문<\/h4>\s*<p>([\s\S]*?)<\/p>\s*<\/div>/);
  if (note) {
    const t = strip(note[1]);
    const qm = t.match(/^(.+?\?)\s*(.*)$/);
    q = qm ? qm[1] : t; lede = qm ? qm[2] : '';
    // 질문 뒤 문장은 1절 본문 단락으로 남긴다(첫 장에는 질문만 둔다, 시안 12).
    blocks.note = lede ? [note[0], `<p class="col">${note[1].replace(/^[\s\S]*?\?\s*/, '')}</p>`] : note[0];
  } else {
    const box = s1.match(/<div class="terms-box[^"]*">([\s\S]*?)<\/div>/);
    if (box) {
      const ps = [...box[1].matchAll(/<p(?![^>]*class="en")[^>]*>([\s\S]*?)<\/p>/g)].map((m) => strip(m[1]));
      q = (ps.find((t) => /[?？]["”']?$/.test(t)) || ps[ps.length - 1] || '').replace(/^[“"]|[”"]$/g, '');
    }
    const qp = !q && s1.match(/<p class="q\b[^"]*">([\s\S]*?)<\/p>/); // 질문 한 단락(<p class="q">)
    if (qp) q = strip(qp[1]).replace(/^[“"]|[”"]$/g, '');
  }
  // '먼저 볼 곳'(머리 사진에서 볼 지점)은 1절 첫 단락 그대로 둔다. 첫 장은 질문 → 1분 핵심 → 바로가기 → 차례(시안 12).
  const p1 = s1.match(/<p class="col">([\s\S]*?)<\/p>/);
  if (p1 && /먼저 볼 곳/.test(p1[1])) lede = strip(p1[1]).replace(/^먼저 볼 곳[.:]\s*/, '');
  // 현장 바로가기 '3분 해설': 5절 안 '…3분 해설' 소제목(없으면 5절 머리)
  const talk = (sec('s5').match(/<h3 id="([^"]+)"[^>]*>[^<]*3분/) || [, 's5'])[1];

  const rem = s1.match(/<div class="note[^"]*">\s*<h4>[^<]*외울 것[^<]*<\/h4>\s*<(ol|ul)[^>]*>([\s\S]*?)<\/\1>\s*<\/div>/)
    || s1.match(/<h[34][^>]*>[^<]*외울 것[^<]*<\/h[34]>\s*<(ol|ul)[^>]*>([\s\S]*?)<\/\1>/);
  const remember = rem ? [...rem[2].matchAll(/<li>([\s\S]*?)<\/li>/g)].map((m) => {
    const full = strip(m[1].replace(/<span class="tag">([\s\S]*?)<\/span>/g, '[$1] ')).replace(/^\d+\.\s*/, '');
    const short = firstSentence(full);
    return { short, rest: full.slice(short.length).trim() };
  }) : [];
  if (rem) blocks.remember = rem[0];

  const recall = [...sec('s8').matchAll(/<details[^>]*>\s*<summary>([\s\S]*?)<\/summary>([\s\S]*?)<\/details>/g)]
    .map((m) => ({ q: strip(m[1]).replace(/^\d+\.\s*/, ''), a: strip(m[2]) }));
  const hero = (html.match(/<header class="masthead">[\s\S]*?<img src="([^"]+)"/) || [, ''])[1];
  return { nine: true, secs, end: 's9', talk, q, lede, remember, recall, terms: termsFrom(sec('s7')), hero, cover: hero, blocks };
}

// 부산 자료 틀(section id="sN" + h2 번호, 9절 이전 구성).
function parseSections(html) {
  const secs = [...html.matchAll(/<section id="(s\d+)">\s*<h2[^>]*>(?:<span class="num">\d+<\/span>)?([\s\S]*?)<\/h2>/g)].map((m) => ({ id: m[1], t: strip(m[2]) }));
  const termSec = secs.find((s) => /영어/.test(s.t));
  const termHtml = termSec ? (html.match(new RegExp(`<section id="${termSec.id}">([\\s\\S]*?)</section>`)) || [, ''])[1] : '';
  const cover = (html.match(/<header class="masthead">[\s\S]*?<img src="([^"]+)"/) || html.match(/<img src="([^"]+)"/) || [, ''])[1];
  const tag = strip((html.match(/<h1[^>]*>[\s\S]*?<small>([\s\S]*?)<\/small>/) || [, ''])[1]);
  return { nine: false, secs, end: secs.length ? secs[secs.length - 1].id : '', terms: termsFrom(termHtml), cover, tag, recall: [], remember: [] };
}

// 서울 자료(한 HTML 안에 article 여러 개, 절은 h3).
function parseArticles(html) {
  const photos = {};
  for (const m of html.matchAll(/"([\w-]+)":\s*\{\s*"src":\s*"([^"]+)"/g)) photos[m[1]] = m[2];
  return [...html.matchAll(/<article id="([^"]+)">([\s\S]*?)<\/article>/g)].map(([, id, body]) => {
    const secs = [...body.matchAll(/<h3 id="([^"]+)"[^>]*>([\s\S]*?)<\/h3>/g)].map((m) => ({ id: m[1], t: strip(m[2]) }));
    const ti = secs.findIndex((s) => /영어/.test(s.t));
    let termHtml = '';
    if (ti >= 0) {
      const from = body.indexOf(`id="${secs[ti].id}"`);
      const to = ti + 1 < secs.length ? body.indexOf(`id="${secs[ti + 1].id}"`) : body.length;
      termHtml = body.slice(from, to).replace(/^[^>]*>[\s\S]*?<\/h3>/, '');
    }
    // 대표 사진: 이 장의 사진 이름 앞머리(gbg- 등)로 사진 목록에서 처음 나오는 것(원고가 처음 고른 사진).
    const slotKeys = [...body.matchAll(/data-photo="([^"]+)"/g)].map((k) => k[1]);
    const prefix = (slotKeys[0] || '').split('-')[0] + '-';
    const key = Object.keys(photos).find((k) => k.startsWith(prefix)) || slotKeys.find((k) => photos[k]) || '';
    return {
      anchor: id, title: strip((body.match(/<h2[^>]*>([\s\S]*?)<\/h2>/) || [, id])[1]),
      tag: strip((body.match(/<p class="tag">([\s\S]*?)<\/p>/) || [, ''])[1]),
      nine: false, secs, end: id, terms: termsFrom(termHtml), cover: photos[key] || '', recall: [], remember: [],
    };
  });
}

// 제목에 id 붙이기: 서울 article 안 h3 → <article>-<n>, section 안 h3 → <section>-<n>, id 없는 h2 → h2-<n>.
function addIds(h) {
  let box = 'x', n = 0, h2n = 0;
  return h.replace(/<(article|section)\b([^>]*)\bid="([^"]+)"([^>]*)>|<h3(?![^>]*\bid=)([^>]*)>|<h2(?![^>]*\bid=)([^>]*)>/g, (all, tag, a, id, b, h3attr, h2attr) => {
    if (tag) { box = id; n = 0; return all; }
    if (h3attr !== undefined) return `<h3 id="${box}-${++n}"${h3attr}>`;
    return `<h2 id="h2-${++h2n}"${h2attr}>`;
  });
}

// ---------- 자료 한 장을 앱 안의 페이지로 ----------
function toPage(html, m, kind, place) {
  let h = html.replace(/^﻿/, '');
  const did = [];

  for (const [from, to] of Object.entries(m.links ?? {})) {
    const n = h.split(from).length - 1;
    if (n) { h = h.split(from).join(to); did.push(`link ${n}곳 바꿈`); }
  }
  if (!/<!doctype/i.test(h)) { h = `<!doctype html>\n<html lang="ko">\n${h}`; did.push('문서 뼈대 추가'); }

  const hasCharset = /<meta\s+charset=/i.test(h);
  const add = [];
  if (!hasCharset) add.push(CHARSET);
  if (!/<meta\s+name="viewport"/i.test(h)) add.push(VIEWPORT);
  add.push(ROBOTS, `<meta name="g-doc" content="${m.slug}">`, '<script>document.documentElement.classList.add("g-doc")</script>', headTags('../'));
  const HEAD = /<head(?:\s[^>]*)?>/i; // <header> 는 아님
  const anchor = hasCharset ? /<meta\s+charset=[^>]*>/i : (HEAD.test(h) ? HEAD : /<html[^>]*>/i);
  h = h.replace(anchor, (tag) => `${tag}\n${add.join('\n')}`);

  h = addIds(h);

  // 위 막대: 돌아갈 곳 · 제목 · 글자 크기
  const back = kind === 'notes' ? ['../trip/', '출장 준비'] : [V ? '../' : '../places/', '관광지'];
  const top = `<header class="g-top"><a class="back" href="${back[0]}">${back[1]}</a><div class="t" id="g-top-title">${esc(m.title)}</div><button class="g-fsbtn" type="button" aria-label="글자 크기">가<small>가</small></button></header>\n`;

  // 9절 자료: 시안 12(Codex, 2026-12-11 사용자가 고름)의 첫 장 — 큰 사진 · 여는 질문 · 1분 핵심 ·
  // 현장 바로가기 3개 · 읽음 · 9절 차례(두 칸)를 원고 머리 대신 놓는다. 1분 핵심 줄을 누르면 외울 것 전문이 펼쳐진다.
  let cover = '';
  if (kind === 'nine') {
    const p = place;
    const jumps = [['s4', '걸을 길'], [p.talk, '3분 해설'], ['s7', '영어 용어']];
    cover = `<div class="g-cover" data-place="${p.id}">
  <div class="g-hero"><img src="${esc(p.hero)}" alt=""></div>
  <h1 class="g-q">${esc(p.q)}</h1>
  <div class="g-card g-remember"><div class="k">1분 핵심</div>
    <ul>${p.remember.map((r) => `<li><details><summary>${esc(r.short)}</summary>${r.rest ? `<p>${esc(r.rest)}</p>` : ''}</details></li>`).join('')}</ul>
  </div>
  <nav class="g-jump" aria-label="현장 바로가기">${jumps.map(([id, t]) => `<a href="#${id}">${t}</a>`).join('')}</nav>${V ? '' : `
  <div class="g-readline"><span>읽음 <b data-g-read>0</b> / ${p.secs.length}</span><span class="g-bar"><i data-g-readbar style="width:0"></i></span>${hanjaSlugs.has(m.slug) ? `<a class="g-hanjalink" href="${esc(HANJA_URL + '?place=' + encodeURIComponent(m.slug))}" target="_blank" rel="noopener">이 곳 한자 ›</a>` : ''}</div>`}
  <ol class="g-secs">${p.secs.map((s, i) => `<li><a href="#${s.id}" data-g-sec="${s.id}"><span class="g-num">${i + 1}</span><span class="st">${esc(s.t.replace(/:.*$/, ''))}</span></a></li>`).join('')}</ol>
</div>\n`;
    h = h.replace('<header class="masthead">', '<header class="masthead g-hidden">').replace('<nav class="toc"', '<nav class="toc g-hidden"');
    for (const b of Object.values(p.blocks)) if (b) h = Array.isArray(b) ? h.replace(b[0], b[1]) : h.replace(b, '');
    did.push('9절 첫 장');
  }

  if (/<body[^>]*>/i.test(h)) h = h.replace(/<body[^>]*>/i, (tag) => `${tag}\n${top}`);
  else if (h.includes('</style>')) h = h.replace('</style>', `</style>\n${top}`);
  else throw new Error(`${m.slug}: 위 막대를 넣을 자리를 못 찾음(<body>도 </style>도 없음)`);
  if (cover) {
    if (h.includes('<header class="masthead g-hidden">')) h = h.replace('<header class="masthead g-hidden">', `${cover}<header class="masthead g-hidden">`);
    else throw new Error(`${m.slug}: 첫 장을 넣을 자리(masthead)를 못 찾음`);
  }

  const tabs = tabbar('../', kind === 'notes' ? 'trip' : 'places');
  h = /<\/body>/i.test(h) ? h.replace(/<\/body>/i, `${tabs}\n</body>`) : `${h}\n${tabs}\n`;
  return { html: h, did };
}

// 페이지가 가리키는 같은 폴더 안의 파일(사진 등).
function localRefs(html) {
  const refs = new Set();
  for (const [, v] of html.matchAll(/(?:\b(?:src|href|poster)=|"src":\s*)"([^"]+)"/g)) {
    if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|#|\.\.\/)/i.test(v)) continue;
    const clean = decodeURI(v.split(/[?#]/)[0]);
    if (clean) refs.add(clean);
  }
  return [...refs];
}

// 자료 갈래: 서울 묶음(article) · 9절 틀 · 부산 틀(section) · 실무 노트(그 밖)
const kindOf = (raw) => (/<article id=/.test(raw) ? 'seoul'
  : /<section\b[^>]*\bid="s9"/.test(raw) && /<section\b[^>]*\bid="s1"[^>]*>\s*<h2[^>]*>(?:<span class="num">1<\/span>)?사진으로 여는 질문/.test(raw) ? 'nine'
    : /<section id="s1">/.test(raw) ? 'sections' : 'notes');

// ---------- 시작 ----------
rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, 'app'), { recursive: true });
writeFileSync(join(out, '.nojekyll'), '');
for (const f of readdirSync(appSrc)) if (/\.(css|js)$/.test(f) && f !== 'sw.js') copyFileSync(join(appSrc, f), join(out, 'app', f));
writeFileSync(join(out, 'sw.js'), readFileSync(join(appSrc, 'sw.js'), 'utf8').replace('__VER__', VER));

const rows = [];
const places = [];
const notes = [];
const foodGroups = {}; // '식사 노트 slug#묶음 id' → { t: 묶음 제목, r: [{ n: 식당, d: 확인일, k: 할랄|채식 }], er: [응급실] }
let failed = false;

for (const m of materials) {
  const src = resolve(root, m.source);
  if (!existsSync(src)) { console.error(`없음: ${m.slug} ← ${m.source}`); failed = true; continue; }
  const srcDir = dirname(src);
  const dstDir = join(out, m.slug);
  const raw = addIds(readFileSync(src, 'utf8').replace(/^﻿/, ''));
  const areaOf = (id) => m.areas?.[id] ?? m.area;
  const at = (p) => (p ? `${m.slug}/${p}` : '');

  const kind = kindOf(raw);
  if (V && kind === 'notes') continue; // 판에는 관광지 자료만: 실무 노트(출장 준비 화면에서 여는 것)는 넣지 않는다
  let mine = [];
  const pre = [];
  if (kind === 'seoul') {
    // 9절로 옮겨 따로 페이지(같은 slug의 자료)가 생긴 장은 묶음에서 뺀다(틀 문서 '전체 9절 통일').
    const own = new Set(site.materials.map((x) => x.slug));
    const all = parseArticles(raw);
    mine = all.filter((a) => !own.has(a.anchor)).map((a) => ({ ...a, id: a.anchor, doc: m.slug, area: areaOf(a.anchor), cover: at(a.cover) }));
    if (mine.length < all.length) pre.push(`따로 페이지가 있는 장 ${all.length - mine.length}곳 뺌`);
  } else if (kind === 'nine') {
    const p = parseNine(raw);
    mine = [{ ...p, id: m.slug, doc: m.slug, title: m.title, area: m.area, tag: m.summary, cover: at(p.cover), heroRel: p.hero }];
  } else if (kind === 'sections') {
    const p = parseSections(raw);
    mine = [{ ...p, id: m.slug, doc: m.slug, title: m.title, area: m.area, tag: p.tag || m.summary, cover: at(p.cover) }];
  } else {
    for (const n of raw.matchAll(/<h2 id="([^"]+)"[^>]*>([\s\S]*?)<\/h2>/g)) notes.push({ id: n[1], t: strip(n[2]), doc: m.slug, dt: m.title });
    // 식사 노트: 묶음(h2)마다 식당(이름·확인일 열이 있는 표)과 응급실('응급' 소제목 아래 병원 열)을 뽑아
    // 출장 준비 '출발 전 확인'에 쓴다. 해당 표가 없는 노트는 아무것도 안 생긴다.
    for (const g of raw.split(/(?=<h2 id=")/)) {
      const h = g.match(/^<h2 id="([^"]+)"[^>]*>([\s\S]*?)<\/h2>/);
      if (!h) continue;
      const r = [], er = [];
      for (const part of g.split(/(?=<h3\b)/)) {
        const h3 = strip(part.match(/^<h3\b[^>]*>([\s\S]*?)<\/h3>/)?.[1] || '');
        for (const tb of part.matchAll(/<table\b[^>]*>([\s\S]*?)<\/table>/g)) {
          const heads = [...(tb[1].match(/<thead>([\s\S]*?)<\/thead>/)?.[1] || '').matchAll(/<th\b[^>]*>([\s\S]*?)<\/th>/g)].map((x) => strip(x[1]));
          const ni = heads.indexOf('이름'), di = heads.indexOf('확인일'), hi = heads.indexOf('병원'), ki = heads.indexOf('종류');
          for (const tr of (tb[1].match(/<tbody>([\s\S]*?)<\/tbody>/)?.[1] || '').matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/g)) {
            const td = [...tr[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/g)].map((x) => strip(x[1]));
            // k: 종류 열에서 할랄/채식을 가른다(하루 한 장 '채식 2 · 할랄 2' 집계용).
            const kd = ki >= 0 ? td[ki] || '' : '';
            if (ni >= 0 && di >= 0 && td[ni]) r.push({ n: td[ni], d: (td[di]?.match(/\d{4}-\d{2}-\d{2}/) || [''])[0], k: /할랄|무슬림/.test(kd) ? '할랄' : /채식|비건|베지/i.test(kd) ? '채식' : '' });
            else if (hi >= 0 && /응급/.test(h3) && td[hi]) er.push(td[hi]);
          }
        }
      }
      if (r.length || er.length) foodGroups[`${m.slug}#${h[1]}`] = { t: strip(h[2]), r, er };
    }
  }

  const place = mine[0] && kind === 'nine' ? { ...mine[0], hero: mine[0].heroRel } : null;
  const { html, did } = toPage(raw, m, kind, place);
  mkdirSync(dstDir, { recursive: true });
  writeFileSync(join(dstDir, 'index.html'), html);

  const missing = [];
  let copied = 0, bytes = 0;
  for (const ref of localRefs(html)) {
    const from = resolve(srcDir, ref);
    if (!from.startsWith(srcDir + sep)) { missing.push(`${ref} (자료 폴더 밖)`); continue; }
    if (!existsSync(from) || !statSync(from).isFile()) { missing.push(ref); continue; }
    const to = join(dstDir, ref);
    mkdirSync(dirname(to), { recursive: true });
    copyFileSync(from, to);
    copied++; bytes += statSync(from).size;
  }
  if (missing.length) failed = true;

  for (const p of mine) {
    delete p.blocks; delete p.heroRel; delete p.hero;
    if (!p.cover) { missing.push(`${p.id}: 대표 사진 없음`); }
    places.push(p);
  }
  rows.push({
    slug: m.slug, 갈래: kind, 장소: mine.length || '-',
    절: mine.map((p) => p.secs.length).join('/') || notes.filter((n) => n.doc === m.slug).length,
    용어: mine.reduce((s, p) => s + p.terms.length, 0), 회상: mine.reduce((s, p) => s + p.recall.length, 0),
    사진: copied, '사진(MB)': +(bytes / 1048576).toFixed(1),
    '없는 파일': missing.length ? missing.join(', ') : '-',
    'claude.ai link': html.split('claude.ai/artifact').length - 1,
    원본수정일: ymd(statSync(src).mtime), 처리: [...pre, ...did].join(', ') || '-',
  });
}

// 판에서는 두 장소가 다 들어 있는 짝·묶음만 남긴다(전체판은 없는 장소가 있으면 실패).
const hasPlace = (id) => places.some((p) => p.id === id);
if (!V) for (const pr of pairs) for (const k of ['a', 'b']) if (!hasPlace(pr[k])) { console.error(`짝 비교: 없는 장소 ${pr[k]}`); failed = true; }
const pairsOut = V ? pairs.filter((pr) => hasPlace(pr.a) && hasPlace(pr.b)) : pairs;
const built = new Set(rows.map((r) => r.slug));

// 장소 ↔ 식사 노트(food-links.json): near = 묶음 제목에 이름이 있는 곳, region = 그 밖의 장소가 갈 지역 노트.
const fl = existsSync(join(root, 'food-links.json')) ? JSON.parse(readFileSync(join(root, 'food-links.json'), 'utf8')) : { region: {}, near: {} };
const food = { groups: foodGroups, near: {}, region: V ? Object.fromEntries(Object.entries(fl.region || {}).filter(([, doc]) => built.has(doc))) : fl.region || {}, docs: {} };
for (const doc of Object.values(food.region)) {
  const mm = site.materials.find((x) => x.slug === doc);
  if (mm) food.docs[doc] = mm.title; else { console.error(`식사 노트 없음: ${doc}`); failed = true; }
}
for (const [g, ids] of Object.entries(fl.near || {})) {
  if (!foodGroups[g]) { if (!V) { console.error(`식사 노트 묶음 없음: ${g}`); failed = true; } continue; }
  for (const id of ids) {
    if (hasPlace(id)) food.near[id] = g;
    else if (!V) { console.error(`식사 노트 짝: 없는 장소 ${id}`); failed = true; }
  }
}

writeFileSync(join(out, 'app', 'data.js'), `window.GUIDE=${JSON.stringify({ title: site.title, built: ymd(new Date()), places, notes, pairs: pairsOut, food, ...(V ? { lite: true } : {}) })};\n`);

// ---------- 앱 화면 4개(판은 관광지 하나) ----------
const SCREENS = V ? [
  ['places', '', '관광지'],
] : [
  ['home', '', '공부방'],
  ['places', 'places/', '관광지'],
  ['trip', 'trip/', '출장 준비'],
  ['review', 'review/', '복습'],
];
for (const [key, dir, label] of SCREENS) {
  const rel = dir ? '../' : '';
  mkdirSync(join(out, dir), { recursive: true });
  writeFileSync(join(out, dir, 'index.html'), `<!doctype html>
<html lang="ko" class="g-app">
<head>
${CHARSET}
${VIEWPORT}
${ROBOTS}
<meta name="theme-color" content="#faf6f0">
<title>${esc(label)} · ${esc(site.title)}</title>
${headTags(rel)}
</head>
<body>
<main class="g-wrap" id="g-main" data-screen="${key}"><noscript>이 화면은 JavaScript가 켜져 있어야 보입니다.</noscript></main>
${tabbar(rel, key)}
</body>
</html>
`);
}

console.table(rows);
console.log(`장소 ${places.length}곳(9절 ${places.filter((p) => p.nine).length}) · 실무 노트 ${notes.length}개 · 영어 용어 ${places.reduce((s, p) => s + p.terms.length, 0)}개 · 짝 비교 ${pairsOut.length}개`);
if (failed) { console.error('실패: 없는 원본 또는 없는 파일이 있음'); process.exit(1); }
console.log(`완료: ${V ? V.out : 'docs'}/ 에 앱 화면 ${SCREENS.length}개 + 자료 ${rows.length}건`);
