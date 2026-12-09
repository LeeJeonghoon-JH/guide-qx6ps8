// 교육자료 홈페이지 build.
// materials.json에 적힌 자료(HTML 한 장 + 그 옆의 사진)를 docs/<slug>/ 로 옮기고 목록 페이지 docs/index.html을 만든다.
// 원본 파일은 읽기만 한다. docs/ 는 매번 지우고 새로 만든다.
//
// 실행: node build.mjs   (이 폴더에서)
import { readFileSync, writeFileSync, rmSync, mkdirSync, copyFileSync, existsSync, statSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const out = join(root, 'docs');
const site = JSON.parse(readFileSync(join(root, 'materials.json'), 'utf8'));

const CHARSET = '<meta charset="utf-8">';
const VIEWPORT = '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">';
const ROBOTS = '<meta name="robots" content="noindex, nofollow">';
const HOME = `<style>.site-home{max-width:52rem;margin:0 auto;padding:14px 16px 0;font-size:.875rem}.site-home a{color:var(--accent,#1b3fa8);text-decoration:none}@media print{.site-home{display:none}}</style>
<div class="site-home"><a href="../">← 교육자료 목록</a></div>
`;

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// 자료 한 장을 혼자 열리는 웹페이지로 바꾼다.
function toPage(html, m) {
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
  add.push(ROBOTS);
  // <head> 만 찾는다(<header> 는 아님).
  const HEAD = /<head(?:\s[^>]*)?>/i;
  const anchor = hasCharset ? /<meta\s+charset=[^>]*>/i : (HEAD.test(h) ? HEAD : /<html[^>]*>/i);
  h = h.replace(anchor, (tag) => `${tag}\n${add.join('\n')}`);

  if (/<body[^>]*>/i.test(h)) h = h.replace(/<body[^>]*>/i, (tag) => `${tag}\n${HOME}`);
  else if (h.includes('</style>')) h = h.replace('</style>', `</style>\n${HOME}`);
  else throw new Error(`${m.slug}: 목록으로 가는 link를 넣을 자리를 못 찾음(<body>도 </style>도 없음)`);

  return { html: h, did };
}

// 페이지가 가리키는 같은 폴더 안의 파일(사진 등).
function localRefs(html) {
  const refs = new Set();
  // 태그 속성(src="…")과, script 안의 사진 목록("src": "…") 둘 다 본다.
  for (const [, v] of html.matchAll(/(?:\b(?:src|href|poster)=|"src":\s*)"([^"]+)"/g)) {
    if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|#|\.\.\/)/i.test(v)) continue;
    const clean = decodeURI(v.split(/[?#]/)[0]);
    if (clean) refs.add(clean);
  }
  return [...refs];
}

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
writeFileSync(join(out, '.nojekyll'), '');

const rows = [];
let failed = false;

for (const m of site.materials) {
  const src = resolve(root, m.source);
  if (!existsSync(src)) { console.error(`없음: ${m.slug} ← ${m.source}`); failed = true; continue; }
  const srcDir = dirname(src);
  const dstDir = join(out, m.slug);
  mkdirSync(dstDir, { recursive: true });

  const { html, did } = toPage(readFileSync(src, 'utf8'), m);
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

  m.updated = ymd(statSync(src).mtime);
  rows.push({
    slug: m.slug,
    'HTML(KB)': Math.round(Buffer.byteLength(html) / 1024),
    사진: copied,
    '사진(MB)': +(bytes / 1048576).toFixed(1),
    '없는 파일': missing.length ? missing.join(', ') : '-',
    'claude.ai link': html.split('claude.ai/artifact').length - 1,
    원본수정일: m.updated,
    처리: did.join(', ') || '-',
  });
}

// 목록 페이지
const areas = [...new Set(site.materials.map((m) => m.area))];
const sections = areas.map((area) => `
<section>
  <h2>${esc(area)}</h2>
  <ul class="list">${site.materials.filter((m) => m.area === area && m.updated).map((m) => `
    <li><a href="${esc(m.slug)}/">
      <span class="t">${esc(m.title)}</span>
      <span class="s">${esc(m.summary)}</span>
      <span class="d">${esc(m.updated)} 고침</span>
    </a></li>`).join('')}
  </ul>
</section>`).join('\n');

writeFileSync(join(out, 'index.html'), `<!doctype html>
<html lang="ko">
<head>
${CHARSET}
${VIEWPORT}
${ROBOTS}
<title>${esc(site.title)}</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Gothic+A1:wght@600;700;800&family=Noto+Sans+KR:wght@400;500;700&display=swap">
<style>
/* 배치: DDP 자료와 같은 은빛 바탕·흰 종이 한 장. 지역별로 묶은 자료 목록, 한 줄이 통째로 눌린다. */
:root {
  --bg: #eceef2; --paper: #ffffff; --ink: #171a24; --muted: #596070; --line: #d2d6de; --accent: #1b3fa8;
  --font-head: "Gothic A1", "Noto Sans KR", "Malgun Gothic", "Apple SD Gothic Neo", sans-serif;
  --font-body: "Noto Sans KR", "Malgun Gothic", "Apple SD Gothic Neo", sans-serif;
}
@media (prefers-color-scheme: dark) {
  :root { --bg: #111319; --paper: #191c25; --ink: #e7e9ef; --muted: #9aa1b2; --line: #2f3442; --accent: #93aaff; color-scheme: dark; }
}
body { margin: 0; background: var(--bg); color: var(--ink); font-family: var(--font-body); font-size: 1.0625rem; line-height: 1.7; word-break: keep-all; overflow-wrap: anywhere; }
.page { max-width: 44rem; margin-inline: auto; padding-block: 2.5rem 4rem; padding-left: max(16px, env(safe-area-inset-left, 0px)); padding-right: max(16px, env(safe-area-inset-right, 0px)); }
.sheet { background: var(--paper); border: 1px solid var(--line); padding: clamp(1.25rem, 4vw, 3rem); display: flex; flex-direction: column; gap: 2.5rem; }
header { display: flex; flex-direction: column; gap: 0.75rem; }
.eyebrow { font-family: var(--font-head); font-weight: 700; font-size: 0.8125rem; letter-spacing: 0.12em; color: var(--accent); margin: 0; }
h1 { font-family: var(--font-head); font-weight: 800; font-size: clamp(2rem, 6vw, 2.75rem); line-height: 1.15; letter-spacing: -0.02em; margin: 0; }
.lede { color: var(--muted); margin: 0; }
h2 { font-family: var(--font-head); font-weight: 800; font-size: 1.25rem; margin: 0; border-top: 3px solid var(--ink); padding-top: 0.9rem; }
.list { list-style: none; margin: 0; padding: 0; }
.list li { border-bottom: 1px solid var(--line); }
.list a { display: block; padding: 1.1rem 0; color: inherit; text-decoration: none; }
.list span { display: block; }
.list .t { font-family: var(--font-head); font-weight: 800; font-size: 1.25rem; line-height: 1.35; }
.list a:hover .t { color: var(--accent); }
.list a:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.list .s { color: var(--muted); font-size: 0.9688rem; margin-top: 0.3rem; }
.list .d { color: var(--muted); font-size: 0.8125rem; font-variant-numeric: tabular-nums; margin-top: 0.4rem; }
</style>
</head>
<body>
<div class="page">
<div class="sheet">
<header>
  <p class="eyebrow">자료 ${rows.length}건</p>
  <h1>${esc(site.title)}</h1>
  <p class="lede">${esc(site.lede)}</p>
</header>
${sections}
</div>
</div>
</body>
</html>
`);

console.table(rows);
if (failed) { console.error('실패: 없는 원본 또는 없는 파일이 있음'); process.exit(1); }
console.log(`완료: docs/ 에 목록 1장 + 자료 ${rows.length}건`);
