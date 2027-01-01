/* 보카 데일리 · 정적 웹앱 (서버 없음, 기록은 이 기기의 브라우저에만 저장)
   학습 단위는 책과 같은 Day. 연속한 세 Day를 한 묶음으로 공부합니다: Day 1·2·3 → 2·3·4 → 3·4·5 … → 28·29·30.
   묶음 안의 Day를 모두 끝내면 다음 묶음으로 넘어가고, 28번째 묶음이 끝나면 다음 회독이 시작됩니다. */
(function () {
  "use strict";

  const D = window.VD_DATA;
  const KEY = "voca-daily-v1";
  const LVS = D.levels.map(l => l.id);
  const LVNAME = Object.fromEntries(D.levels.map(l => [l.id, l.name]));
  const W = [], BY_ID = {}, BY_DAY = {};
  LVS.forEach(lv => {
    BY_DAY[lv] = {};
    D.words[lv].forEach((list, di) => {
      const day = di + 1;
      BY_DAY[lv][day] = list.map(([en, ko], i) => {
        const w = { id: lv + day + "-" + (i + 1), lv, day, n: i + 1, en, ko };
        W.push(w); BY_ID[w.id] = w; return w;
      });
    });
  });
  const DAYS = Array.from({ length: 30 }, (_, i) => i + 1);
  const WIN = 3;                     // 한 묶음에 들어가는 Day 수
  const SETS = 30 - WIN + 1;         // 한 회독의 묶음 수 (28)
  const PASS = 80;                   // 테스트로 Day를 끝낼 때의 기준 (%)

  /* ---------- 저장 ---------- */
  function fresh() {
    return { v: 2, c: {}, wrong: {}, star: {}, log: {}, days: {}, tests: {}, roll: { r: 1, k: 1, done: [], fin: "" },
      set: { theme: "system", lvs: { b: true, e: true, n: true }, front: "en", rate: 0.9, auto: true, extra: true,
        hide: "none", dlv: "all", lastBackup: "", test: { src: "day", from: 1, to: 1, type: "mix", count: 20 } } };
  }
  // v1(단어 개수 단위) 기록도 받아 줍니다. 카드·오답·별표·설정은 그대로 두고, 묶음 진도는 1회독 Day 1부터 시작합니다.
  function upgrade(s) {
    if (!s || typeof s !== "object") return fresh();
    if (s.v === 1) {
      const c = {};
      Object.entries(s.c || {}).forEach(([id, x]) => { c[id] = { s: x.s || "", l: x.l || 0 }; });
      const os = s.set || {};
      s = { v: 2, c, wrong: s.wrong || {}, star: s.star || {}, log: s.log || {}, days: {}, tests: {},
        set: { theme: os.theme, lvs: os.lvs, front: os.front, rate: os.rate, auto: os.auto, extra: os.extra, hide: os.hide, lastBackup: os.lastBackup } };
    }
    if (s.v !== 2) return fresh();
    const f = fresh(), os = s.set || {};
    const set = Object.assign(f.set, Object.fromEntries(Object.entries(os).filter(([, v]) => v !== undefined)));
    set.lvs = Object.assign(fresh().set.lvs, os.lvs || {});
    set.test = Object.assign(fresh().set.test, os.test || {});
    const roll = Object.assign(fresh().roll, s.roll || {});
    roll.k = Math.min(Math.max(1, roll.k || 1), SETS);
    return Object.assign(f, s, { set, roll });
  }
  function load() {
    try { const s = JSON.parse(localStorage.getItem(KEY)); if (s) return upgrade(s); } catch (e) { /* 새로 시작 */ }
    return fresh();
  }
  let S = load();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { toast("기록을 저장하지 못했어요"); } }

  /* ---------- 도우미 ---------- */
  const $ = sel => document.querySelector(sel);
  const app = () => $("#app");
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const ds = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const today = () => ds(new Date());
  const addDays = (s, n) => { const d = new Date(s + "T00:00:00"); d.setDate(d.getDate() + n); return ds(d); };
  const daysBetween = (a, b) => Math.round((new Date(b + "T00:00:00") - new Date(a + "T00:00:00")) / 86400000);
  const md = s => { const [, m, d] = s.split("-"); return +m + "/" + +d; };
  const shuffle = arr => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
  const HANGUL = /[가-힣]/;
  function logT() { const t = today(); const l = (S.log[t] = S.log[t] || {}); l.w = l.w || 0; l.t = l.t || 0; l.ok = l.ok || 0; l.days = l.days || []; return l; }
  const act = l => l ? (l.w || 0) + (l.n || 0) + (l.r || 0) + (l.t || 0) : 0;
  function streak() {
    let d = today(), n = 0;
    if (!act(S.log[d])) d = addDays(d, -1);
    while (act(S.log[d])) { n++; d = addDays(d, -1); }
    return n;
  }

  /* ---------- Day 진도 ---------- */
  const onLvs = () => LVS.filter(l => S.set.lvs[l]);
  const dayWords = (d, lv) => (lv && lv !== "all" ? [lv] : onLvs()).flatMap(l => BY_DAY[l][d]);
  const dayN = d => (S.days[d] && S.days[d].n) || 0;
  // k번째 묶음 = Day k, k+1, k+2
  const setOf = k => DAYS.filter(d => d >= k && d < k + WIN);
  const curSet = () => setOf(S.roll.k);
  const inSetRole = d => {              // 이번 묶음에서 이 Day가 몇 번째로 나오는지 (1 = 새로)
    const k = S.roll.k; return curSet().includes(d) ? k - Math.max(1, d - WIN + 1) + 1 : 0;
  };
  const roleName = d => { const t = inSetRole(d); return t === 1 ? "새로" : t ? `복습 ${t}번째` : ""; };
  const doneToday = () => [...new Set((S.log[today()] || {}).days || [])];
  // Day 하나를 끝냈을 때 (카드 끝까지 또는 테스트 80% 이상)
  function completeDay(d) {
    const x = S.days[d] || { n: 0 };
    S.days[d] = Object.assign(x, { n: (x.n || 0) + 1, last: today() });
    const L = logT(); if (!L.days.includes(d)) L.days.push(d);
    const R = S.roll;
    if (!curSet().includes(d) || R.done.includes(d)) return `Day ${d} 한 번 더 끝!`;
    R.done.push(d);
    const left = curSet().filter(x => !R.done.includes(x));
    if (left.length) return `Day ${d} 완료! 이번 묶음에 ${left.map(x => "Day " + x).join(", ")}가 남았어요.`;
    R.fin = today(); R.done = [];
    if (R.k >= SETS) { R.k = 1; R.r++; return `${R.r - 1}회독 끝! 내일부터 ${R.r}회독 Day 1이에요.`; }
    R.k++;
    return `오늘 묶음 끝! 다음 묶음은 ${setOf(R.k).map(x => "Day " + x).join(" · ")}이에요.`;
  }
  const isLeech = id => S.c[id] && S.c[id].l >= 3;
  function markWrong(id) { const w = S.wrong[id] || { c: 0, k: 0 }; w.c++; w.k = 0; w.ts = Date.now(); S.wrong[id] = w; }
  function markRight(id) { const w = S.wrong[id]; if (w && ++w.k >= 2) delete S.wrong[id]; }

  /* ---------- 발음 ---------- */
  const canSpeak = "speechSynthesis" in window;
  let voice = null;
  function pickVoice() {
    if (!canSpeak) return;
    const vs = speechSynthesis.getVoices();
    voice = vs.find(v => /en[-_]US/i.test(v.lang) && /Google|Samantha|Aria|Jenny|Natural|Ava/i.test(v.name)) ||
      vs.find(v => /^en[-_]US/i.test(v.lang)) || vs.find(v => /^en/i.test(v.lang)) || null;
  }
  if (canSpeak) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
  function speak(text) {
    if (!canSpeak) { toast("이 브라우저는 발음 듣기를 지원하지 않아요"); return; }
    const t = String(text).replace(/\([^)]*\)/g, " ").replace(/[~=]/g, " ").replace(/\s+/g, " ").trim();
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(t);
    u.lang = "en-US"; u.rate = isFinite(S.set.rate) && S.set.rate > 0 ? S.set.rate : 0.9; if (voice) u.voice = voice;
    speechSynthesis.speak(u);
  }

  /* ---------- 선 아이콘 ---------- */
  const ic = {
    home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
    book: '<path d="M4 4h6a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H4z"/><path d="M20 4h-6a3 3 0 0 0-3 3v13a2 2 0 0 1 2-2h7z"/>',
    quiz: '<path d="M9 11l2 2 4-4"/><rect x="4" y="4" width="16" height="16" rx="3"/>',
    note: '<path d="M6 3h9l4 4v14H6z"/><path d="M9 12h7M9 16h7M9 8h3"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    back: '<path d="M15 5l-7 7 7 7"/>',
    next: '<path d="M9 5l7 7-7 7"/>',
    diag: '<circle cx="12" cy="12" r="3"/><circle cx="5" cy="5" r="2"/><circle cx="19" cy="5" r="2"/><circle cx="5" cy="19" r="2"/><circle cx="19" cy="19" r="2"/><path d="M9.8 9.8L6.4 6.4M14.2 9.8l3.4-3.4M9.8 14.2l-3.4 3.4M14.2 14.2l3.4 3.4"/>',
    sound: '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>',
    undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>'
  };
  const svg = (name, cls = "") => `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ic[name]}</svg>`;
  const sndBtn = id => `<button class="iconbtn" data-act="say" data-id="${id}" aria-label="발음 듣기">${svg("sound")}</button>`;
  const starBtn = id => `<button class="iconbtn star ${S.star[id] ? "on" : ""}" data-act="star" data-id="${id}" aria-label="별표">${svg("star")}</button>`;
  const lvTag = lv => `<i class="tag lv-${lv}">${LVNAME[lv]}</i>`;

  /* ---------- 손그림 일러스트 (잉크 선 + 앱 색 3가지) ---------- */
  const INK = "var(--edge)", PT = "var(--point)", PA = "var(--paper)";
  // 햄스터는 어두운 화면에서도 색이 그대로입니다
  const H = { ink: "var(--h-ink)", edge: "var(--h-edge)", pt: "var(--h-point)", pa: "var(--h-paper)", fur: "var(--h-fur)", fur2: "var(--h-fur2)" };
  function hamster(mood, cls) {
    // 둥근 몸, 얇은 윤곽, 배 위에 모은 두 손. 보카 데일리 보리와 토익 데일리 콩이는 색만 달라요
    const E = H.edge, EY = H.ink, PT = H.pt, PA = H.pa, FUR = H.fur, FUR2 = H.fur2;
    const ln = `stroke="${E}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"`;
    const eyes = {
      happy: `<ellipse cx="46" cy="64" rx="4.3" ry="5" fill="${EY}"/><ellipse cx="74" cy="64" rx="4.3" ry="5" fill="${EY}"/><circle cx="47.6" cy="62" r="1.6" fill="#fff"/><circle cx="75.6" cy="62" r="1.6" fill="#fff"/>`,
      cheer: `<path d="M41 65q5-7 10 0M69 65q5-7 10 0" stroke="${EY}" stroke-width="2.8" fill="none" stroke-linecap="round"/>`,
      sleep: `<path d="M41 63q5 5 10 0M69 63q5 5 10 0" stroke="${EY}" stroke-width="2.8" fill="none" stroke-linecap="round"/>`,
      sad: `<ellipse cx="46" cy="65" rx="4" ry="4.6" fill="${EY}"/><ellipse cx="74" cy="65" rx="4" ry="4.6" fill="${EY}"/><circle cx="47.4" cy="63.4" r="1.4" fill="#fff"/><circle cx="75.4" cy="63.4" r="1.4" fill="#fff"/><path d="M40 57.5l8-3M80 57.5l-8-3" ${ln}/>`
    }[mood];
    const mouth = {
      happy: `<path d="M54 75q3 4 6 0q3 4 6 0" ${ln} fill="none"/>`,
      cheer: `<path d="M54 74q6 10 12 0z" fill="${PT}" ${ln}/>`,
      sleep: `<ellipse cx="60" cy="77" rx="2.4" ry="2" fill="${E}"/>`,
      sad: `<path d="M55 79q5-4 10 0" ${ln} fill="none"/>`
    }[mood];
    const deco = mood === "cheer"
      ? `<path d="M10 20l3 6 6 3-6 3-3 6-3-6-6-3 6-3z" fill="${PT}"/><path d="M108 14l2 4 4 2-4 2-2 4-2-4-4-2 4-2z" fill="${PT}"/>`
      : mood === "sleep" ? `<text x="96" y="24" font-size="15" font-family="Jua, sans-serif" fill="${E}">z</text><text x="106" y="13" font-size="11" font-family="Jua, sans-serif" fill="${E}">z</text>`
      : mood === "sad" ? `<path d="M86 69q3 5 0 8.5q-3-3.5 0-8.5z" fill="#fff" ${ln} stroke-width="1.6"/>` : "";
    return `<svg class="${cls || "mascot"}" viewBox="0 0 120 120" aria-hidden="true">
      <ellipse cx="32" cy="36" rx="11" ry="10.5" fill="${FUR2}" ${ln}/><ellipse cx="32" cy="37" rx="5.5" ry="5" fill="${PT}" opacity=".45"/>
      <ellipse cx="88" cy="36" rx="11" ry="10.5" fill="${FUR2}" ${ln}/><ellipse cx="88" cy="37" rx="5.5" ry="5" fill="${PT}" opacity=".45"/>
      <ellipse cx="42" cy="110" rx="8.5" ry="5" fill="${FUR2}" ${ln}/><ellipse cx="78" cy="110" rx="8.5" ry="5" fill="${FUR2}" ${ln}/>
      <ellipse cx="60" cy="70" rx="44" ry="41" fill="${FUR}" ${ln}/>
      <path d="M60 60c19 0 32 11 32 26s-14 22-32 22-32-7-32-22 13-26 32-26z" fill="${PA}"/>
      <ellipse cx="32" cy="77" rx="7" ry="4.5" fill="${PT}" opacity=".35"/><ellipse cx="88" cy="77" rx="7" ry="4.5" fill="${PT}" opacity=".35"/>
      ${eyes}<ellipse cx="60" cy="71" rx="3" ry="2.2" fill="${PT}"/>${mouth}
      <ellipse cx="51" cy="94" rx="6" ry="5" fill="${FUR2}" ${ln}/><ellipse cx="69" cy="94" rx="6" ry="5" fill="${FUR2}" ${ln}/>
      ${deco}</svg>`;
  }
  // 작은 손그림: 해바라기씨(연속), 도장(완료 Day), 쪽지(오답), 달력(복습)
  const art = {
    seed: `<path d="M24 6c8 6 11 18 7 28-2 5-5 8-7 8s-5-3-7-8C13 24 16 12 24 6z" fill="${INK}" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/><path d="M24 12v25M19.5 17q-1.5 9 1 18M28.5 17q1.5 9-1 18" stroke="${PA}" stroke-width="2.2" fill="none" stroke-linecap="round"/><ellipse cx="21" cy="15" rx="1.6" ry="3" fill="${PT}" opacity=".9"/>`,
    stamp: `<circle cx="24" cy="24" r="17" fill="${PT}" stroke="${INK}" stroke-width="2.6"/><circle cx="24" cy="24" r="12" fill="none" stroke="${PA}" stroke-width="2" stroke-dasharray="3 3"/><path d="M17 24.5l5 5 9-10" stroke="${PA}" stroke-width="3.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`,
    memo: `<path d="M10 7h22l7 7v27H10z" fill="${PA}" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/><path d="M32 7v7h7" fill="none" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/><path d="M18 21l12 12M30 21L18 33" stroke="${PT}" stroke-width="3.4" stroke-linecap="round"/>`,
    cal: `<rect x="8" y="11" width="32" height="29" rx="4" fill="${PA}" stroke="${INK}" stroke-width="2.6"/><path d="M8 19h32" stroke="${INK}" stroke-width="2.6"/><path d="M16 7v8M32 7v8" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/><circle cx="24" cy="29" r="5" fill="${PT}"/>`
  };
  // 도표 썸네일: 접속사(두 문장을 잇기) · 전치사(상자 안 위치) · 숙어(두 조각 한 덩어리)
  const SO = `stroke="${INK}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"`;
  Object.assign(art, {
    conn: `<rect x="4" y="13" width="15" height="22" rx="5" fill="${PA}" ${SO}/><rect x="29" y="13" width="15" height="22" rx="5" fill="${PT}" ${SO}/><path d="M19 24h10" ${SO}/><circle cx="24" cy="24" r="3.4" fill="var(--soft)" ${SO}/>`,
    prep: `<rect x="7" y="15" width="34" height="26" rx="6" fill="${PA}" ${SO}/><circle cx="24" cy="29" r="6" fill="${PT}" ${SO}/><path d="M24 4v9M20 9.5l4 4 4-4" fill="none" ${SO}/>`,
    conf: `<circle cx="17" cy="26" r="11" fill="${PA}" ${SO}/><circle cx="31" cy="26" r="11" fill="${PT}" fill-opacity=".85" ${SO}/><path d="M21 8.5q3-4 6 0" fill="none" ${SO}/>`,
    idiom: `<path d="M6 12h15v7a3 3 0 1 0 0 6v11H6z" fill="${PT}" ${SO}/><path d="M24 12h18v24H24V25a3 3 0 1 1 0-6z" fill="${PA}" ${SO}/>`
  });
  const drawn = (name, cls = "art") => `<svg class="${cls}" viewBox="0 0 48 48" aria-hidden="true">${art[name]}</svg>`;
  // 픽셀 도장 (해바라기씨 모양 8×8)
  const PIX = ["...##...", "..#..#..", ".#.##.#.", ".#.##.#.", ".#.##.#.", ".#.##.#.", "..#..#..", "...##..."];
  const pixel = (cls = "pix") => `<svg class="${cls}" viewBox="0 0 8 8" shape-rendering="crispEdges" aria-hidden="true">${PIX.map((row, y) =>
    [...row].map((ch, x) => ch === "#" ? `<rect x="${x}" y="${y}" width="1" height="1"/>` : "").join("")).join("")}</svg>`;

  /* ---------- 파생어와 유의어 ---------- */
  const EXTRA = window.VD_EXTRA || {};
  const POSK = { n: "명", v: "동", a: "형", ad: "부", prep: "전" };
  function extraHtml(en) {
    if (!S.set.extra) return "";
    const x = EXTRA[String(en).toLowerCase()];
    if (!x) return "";
    const [d, s] = x;
    let h = "";
    if (d) h += `<div class="xrow"><b>파생</b><span>${d.split("; ").map(p => {
      const t = p.split(" ");
      return `<span class="dv">${esc(t[0])} <i class="pos">${POSK[t[1]] || esc(t[1])}</i> ${esc(t.slice(2).join(" "))}</span>`;
    }).join("")}</span></div>`;
    if (s) h += `<div class="xrow"><b>유의</b><span>${esc(s)}</span></div>`;
    return `<div class="extra">${h}</div>`;
  }

  /* ---------- 공통 UI ---------- */
  let toastTimer;
  function toast(msg) {
    const t = $("#toast"); t.textContent = msg; t.classList.add("show");
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("show"), 1900);
  }
  function sheet(html) {
    const sh = $("#sheet");
    sh.innerHTML = `<div class="scrim" data-act="close-sheet"></div><div class="panel" role="dialog" aria-modal="true"><div class="grab"></div>${html}</div>`;
    sh.classList.add("open");
  }
  function closeSheet() { const sh = $("#sheet"); sh.classList.remove("open"); sh.innerHTML = ""; }
  function nav(active) {
    const items = [["home", "홈", "home"], ["days", "Day", "book"], ["charts", "도표", "diag"], ["test", "테스트", "quiz"], ["notes", "노트", "note"], ["search", "검색", "search"]];
    const wc = Object.keys(S.wrong).length;
    return `<nav class="tabbar"><div class="rail-logo">${hamster("happy", "rail-ham")}</div>${items.map(([r, label, icon]) =>
      `<a href="#${r}" class="${active === r ? "on" : ""}">${svg(icon)}<span>${label}</span>${r === "notes" && wc ? `<b class="badge">${wc > 99 ? "99+" : wc}</b>` : ""}</a>`).join("")}
      <button class="rail-gear" data-act="settings" aria-label="설정">${svg("gear")}<span>설정</span></button></nav>`;
  }
  function page(active, inner, cls = "") { app().innerHTML = `<main class="page ${cls}">${inner}</main>${nav(active)}`; window.scrollTo(0, 0); }
  const bar = p => `<div class="bar"><i style="width:${p}%"></i></div>`;
  function applyTheme() {
    const t = S.set.theme;
    if (t === "system") document.documentElement.removeAttribute("data-theme");
    else document.documentElement.setAttribute("data-theme", t);
  }
  const seg = (act, cur, opts) => `<div class="seg">${opts.map(([v, l]) => `<button data-act="${act}" data-v="${v}" class="${String(cur) === String(v) ? "on" : ""}">${l}</button>`).join("")}</div>`;
  const lvCount = d => onLvs().map(l => `${LVNAME[l]} ${BY_DAY[l][d].length}`).join(" · ");

  /* ---------- 홈 ---------- */
  // Day 상태: 이번 회독에서 이미 지나간 Day = past, 이번 묶음 = cur / now(끝냄), 아직 = 빈칸
  function dayState(d) {
    const R = S.roll;
    if (curSet().includes(d)) return R.done.includes(d) ? "now" : "cur";
    return d < R.k ? "past" : "";
  }
  function stampBoard() {
    return `<div class="board">${DAYS.map(d => {
      const n = dayN(d), st = dayState(d), role = inSetRole(d);
      return `<a href="#day/${d}" class="cell ${st}" aria-label="Day ${d}${n ? `, ${n}번 공부` : ""}">
        <b>${d}</b>${st === "past" || st === "now" ? pixel("pix") : role ? `<em class="role">${role === 1 ? "새로" : role + "번째"}</em>` : ""}
        <span class="pips">${"<i></i>".repeat(Math.min(n, 6))}</span></a>`;
    }).join("")}</div>`;
  }
  const setLabel = k => setOf(k).map(d => d).join("·");
  function dayTile(d, done) {
    const t = inSetRole(d);
    return `<a class="today-day ${done ? "is-done" : ""}" href="#day/${d}"><span class="dnum">Day ${d}</span>
      <span class="dinfo"><b>${esc(D.topics[d - 1])}</b><small>${dayWords(d).length}단어${t ? ` · <i class="tag ${t === 1 ? "lv-n" : ""}">${roleName(d)}</i>` : ""}</small></span>
      ${done ? `<span class="tick">${svg("check")}</span>` : svg("next")}</a>`;
  }
  function viewHome() {
    const R = S.roll, set = curSet(), dt = doneToday(), wc = Object.keys(S.wrong).length, st = streak();
    const finishedToday = R.fin === today() && !R.done.length;
    const left = set.filter(d => !R.done.includes(d));
    let mood = "happy", msg = "보리랑 오늘 묶음 해볼까요?";
    if (finishedToday) { mood = "cheer"; msg = "오늘 묶음 끝! 최고예요"; }
    else if (R.done.length) msg = `좋아요, ${left.length}개 남았어요!`;
    else if (st) msg = `연속 ${st}일째! 오늘도 해요`;
    else if (Object.keys(S.days).length) { mood = "sleep"; msg = "보리를 깨워 주세요…"; }
    const week = [];
    for (let i = 6; i >= 0; i--) {
      const k = addDays(today(), -i), d = new Date(k + "T00:00:00"), l = S.log[k];
      week.push({ n: act(l), days: l && l.days ? l.days.length : 0, label: "일월화수목금토"[d.getDay()], today: i === 0 });
    }
    const mx = Math.max(10, ...week.map(x => x.n));
    const firstDay = Object.keys(S.log).sort()[0] || today();
    const needBackup = Object.keys(S.days).length >= 2 && daysBetween(S.set.lastBackup || firstDay, today()) >= 14;
    const prevK = R.k > 1 ? R.k - 1 : 0, nextK = R.k < SETS ? R.k + 1 : 0;
    page("home", `
      <header class="top"><h1>보카 데일리</h1><button class="iconbtn only-phone" data-act="settings" aria-label="설정">${svg("gear")}</button></header>
      <div class="home-grid">
        <div class="col">
          <section class="card hero">
            <div class="bubble">${msg}</div>
            <p class="eyebrow">${R.r}회독 · ${R.k}번째 묶음 (전체 ${SETS}묶음)</p>
            ${finishedToday ? `<p class="hero-done">다음 묶음: Day ${setLabel(R.k)}</p>` : ""}
            ${set.map(d => dayTile(d, R.done.includes(d))).join("")}
            ${finishedToday ? `<button class="btn block" data-act="go" data-v="#day/${set[0]}">다음 묶음 미리 하기</button>`
              : `<button class="btn block primary" data-act="go" data-v="#day/${left[0]}">Day ${left[0]} ${R.done.length ? "이어서" : "시작"}</button>`}
            ${hamster(mood, "mascot bob")}
          </section>
          <section class="card">
            <h2>${drawn("cal", "art inline")} 묶음 순서</h2>
            <div class="flow">
              ${prevK ? `<div class="fstep"><span class="tiny muted">지난 묶음</span><b>Day ${setLabel(prevK)}</b></div>` : ""}
              <div class="fstep on"><span class="tiny">지금</span><b>Day ${setLabel(R.k)}</b></div>
              ${nextK ? `<div class="fstep"><span class="tiny muted">다음 묶음</span><b>Day ${setLabel(nextK)}</b></div>` : `<div class="fstep"><span class="tiny muted">다음</span><b>${R.r + 1}회독 시작</b></div>`}
            </div>
            <p class="tiny muted">연속한 세 Day를 한 묶음으로 공부해요. 묶음의 Day를 모두 끝내면 다음 묶음으로 넘어가요. 각 Day는 카드를 끝까지 가거나 테스트 ${PASS}%를 넘기면 끝나요.</p>
          </section>
          <div class="stats">
            <div class="stat">${drawn("seed")}<b>${st}</b><span>연속 학습일</span></div>
            <div class="stat">${drawn("stamp")}<b>${R.k - 1}<small>/${SETS}</small></b><span>${R.r}회독 끝낸 묶음</span></div>
            <a class="stat" href="#notes">${drawn("memo")}<b>${wc}</b><span>오답 단어</span></a>
          </div>
          ${needBackup ? `<section class="card"><b>백업할 때가 됐어요</b><p class="small muted">기록은 이 기기에만 있어요. 2주에 한 번 파일로 저장해 두세요.</p><button class="btn block primary" data-act="export">백업 파일 저장</button></section>` : ""}
        </div>
        <div class="col">
          <section class="card">
            <div class="row-between"><h2>Day 도장판</h2><span class="small muted">${R.r}회독</span></div>
            ${stampBoard()}
            <p class="tiny muted legend"><span class="lg done"></span>지나간 Day <span class="lg cur"></span>이번 묶음 · 아래 점은 공부한 횟수</p>
          </section>
          <section class="card">
            <h2>최근 7일</h2>
            <div class="week">${week.map(x => `<div class="wk ${x.today ? "today" : ""}"><em>${x.days ? pixel("pix") : ""}</em><div class="wkbar"><i style="height:${pct(x.n, mx)}%"></i></div><span>${x.label}</span></div>`).join("")}</div>
            <p class="tiny muted" style="margin-top:8px">막대는 카드와 테스트를 합친 개수, 위의 도장은 Day를 끝낸 날이에요.</p>
          </section>
        </div>
      </div>`);
  }

  /* ---------- Day 목록 ---------- */
  function viewDays() {
    const R = S.roll;
    page("days", `
      <header class="top"><h1>Day 목록</h1><span class="small muted">${R.r}회독 · 지금 묶음 Day ${setLabel(R.k)}</span></header>
      <ul class="daygrid">${DAYS.map(d => {
        const n = dayN(d), t = S.tests["D" + d], st = dayState(d);
        return `<li><a href="#day/${d}" class="dcard ${st === "past" ? "done" : st}">
          <div class="row-between"><b class="dn">Day ${d}</b>${st === "past" || st === "now" ? pixel("pix") : ""}</div>
          <span class="dt">${esc(D.topics[d - 1])}</span>
          <span class="tiny muted">${dayWords(d).length}단어${n ? ` · ${n}번 공부` : ""}${t ? ` · 최고 ${t.best}%` : ""}</span>
          ${inSetRole(d) ? `<span class="tiny due ${st === "cur" ? "on" : ""}">이번 묶음 · ${roleName(d)}${st === "now" ? " · 끝" : ""}</span>` : ""}</a></li>`;
      }).join("")}</ul>`);
  }

  /* ---------- Day 상세 ---------- */
  function wordRow(w, showDay, extra) {
    const tags = (S.wrong[w.id] ? '<i class="tag bad">오답</i>' : "") + (isLeech(w.id) ? '<i class="tag warn">어려움</i>' : "");
    return `<li class="wrow"><span class="wnum">${w.n}</span>
      <div class="wbody" data-act="reveal"><span class="w-en">${esc(w.en)}${tags}</span><span class="w-ko">${esc(w.ko)}</span>
      ${showDay ? `<span class="w-meta">${LVNAME[w.lv]} · Day ${w.day} ${esc(D.topics[w.day - 1])}${extra ? " · " + extra : ""}</span>` : ""}</div>
      ${sndBtn(w.id)}${starBtn(w.id)}</li>`;
  }
  function viewDay(d) {
    if (!DAYS.includes(d)) { location.hash = "#days"; return; }
    const x = S.days[d], n = dayN(d), t = S.tests["D" + d], st = dayState(d), role = inSetRole(d);
    const lvSel = S.set.dlv === "all" || onLvs().includes(S.set.dlv) ? S.set.dlv : "all";
    const list = dayWords(d, lvSel);
    const groups = (lvSel === "all" ? onLvs() : [lvSel]).map(l => ({ l, ws: list.filter(w => w.lv === l) })).filter(g => g.ws.length);
    const head = role ? (st === "now" ? `<span class="done-badge">${drawn("stamp", "art tiny")}이번 묶음 끝</span>` : `<i class="tag ${role === 1 ? "lv-n" : ""}">${roleName(d)}</i>`) : "";
    page("days", `
      <header class="top"><a class="iconbtn" href="#days" aria-label="Day 목록">${svg("back")}</a><h1>Day ${d}</h1>
        <span class="daynav"><a class="iconbtn" href="#day/${d > 1 ? d - 1 : 30}" aria-label="이전 Day">${svg("back")}</a><a class="iconbtn" href="#day/${d < 30 ? d + 1 : 1}" aria-label="다음 Day">${svg("next")}</a></span></header>
      <p class="muted center">${esc(D.topics[d - 1])} · ${dayWords(d).length}단어 (${lvCount(d)})</p>
      <div class="day-grid">
        <aside class="col side">
          <section class="card">
            <div class="row-between"><h2>순서</h2>${head}</div>
            <ol class="steps">
              <li><b>1. 훑어보기</b><span class="small muted">목록에서 뜻을 가리고 한 번 읽어요.</span></li>
              <li><b>2. 카드로 외우기</b><span class="small muted">모르는 카드는 다시 나와요. 끝까지 가면 Day 끝.</span>
                <button class="btn block ${role === 1 || !role ? "primary" : ""}" data-act="day-cards" data-d="${d}">카드 시작</button></li>
              <li><b>3. 테스트</b><span class="small muted">${PASS}% 넘어도 Day 끝이에요.${role > 1 ? " 복습하는 Day는 테스트로 빠르게 확인해도 돼요." : ""}</span>
                <button class="btn block ${role > 1 ? "primary" : ""}" data-act="day-test" data-d="${d}">테스트 ${S.set.test.count === "all" ? "전체" : S.set.test.count + "문제"}</button></li>
            </ol>
          </section>
          <section class="card small">
            <div class="row-between"><span>이번 묶음에서</span><b>${role ? roleName(d) + (st === "now" ? " · 끝" : "") : "없음"}</b></div>
            <div class="row-between"><span>공부한 횟수</span><b>${n}번</b></div>
            <div class="row-between"><span>마지막으로 끝낸 날</span><b>${x && x.last ? md(x.last) : "-"}</b></div>
            <div class="row-between"><span>테스트 최고 / 최근</span><b>${t ? `${t.best}% / ${t.last}%` : "-"}</b></div>
          </section>
        </aside>
        <div class="col main">
          <div class="toolbar">
            ${seg("dlv", lvSel, [["all", "전체"], ...onLvs().map(l => [l, LVNAME[l]])])}
            ${seg("hide", S.set.hide, [["none", "모두 보기"], ["ko", "뜻 가리기"], ["en", "단어 가리기"]])}
          </div>
          <div id="wlist" class="${S.set.hide === "ko" ? "hide-ko" : S.set.hide === "en" ? "hide-en" : ""}">
            ${groups.map(g => `<section class="card"><h2>${lvTag(g.l)} <span class="small muted">${g.ws.length}단어</span></h2><ul class="wlist cols">${g.ws.map(w => wordRow(w)).join("")}</ul></section>`).join("")}
          </div>
          <p class="tiny muted center">가린 칸은 눌러서 확인하세요.</p>
        </div>
      </div>`);
  }

  // 결과 화면의 "다음" 버튼: 이번 묶음에 남은 Day로
  function nextBtn() {
    const R = S.roll, left = curSet().filter(d => !R.done.includes(d));
    if (R.fin === today() && !R.done.length) return "";
    return left.length ? `<button class="btn primary" data-act="go" data-v="#day/${left[0]}">다음: Day ${left[0]}</button>` : "";
  }
  /* ---------- 카드 학습 (알아요 / 몰라요) ---------- */
  let SESS = null;
  function startCards(ids, title, back, day) {
    if (!ids.length) { toast("학습할 단어가 없어요"); return; }
    SESS = { title, back: back || "#home", day: day || 0, queue: ids.slice(), total: ids.length, done: 0, miss: 0, flipped: false, undo: null, spoke: null };
    if (location.hash === "#study") viewStudy(); else location.hash = "#study";
  }
  function viewStudy() {
    if (!SESS) { location.hash = "#home"; return; }
    if (!SESS.queue.length) {
      const note = SESS.day ? completeDay(SESS.day) : ""; save();
      app().innerHTML = `<main class="page run">
        <header class="top"><h1>${esc(SESS.title)}</h1></header>
        <section class="card result pop">${hamster("cheer", "mascot bob")}<div class="big-score">${SESS.total}<span> 단어</span></div>
          <p>${note ? esc(note) : "다 했어요!"}</p>
          <p class="small muted">"몰라요"를 누른 횟수 ${SESS.miss}번</p></section>
        <div class="btn-row">
          ${SESS.day ? nextBtn() : ""}
          <button class="btn" data-act="go" data-v="${SESS.back}">돌아가기</button>
          <button class="btn" data-act="go" data-v="#home">홈으로</button></div></main>`;
      SESS = null; return;
    }
    const id = SESS.queue[0], w = BY_ID[id], fr = S.set.front;
    if (S.set.auto && fr === "en" && SESS.spoke !== id) { SESS.spoke = id; speak(w.en); }
    const isNew = !S.c[id];
    app().innerHTML = `<main class="page run study">
      <header class="top"><button class="iconbtn" data-act="go" data-v="${SESS.back}" aria-label="그만하기">${svg("x")}</button>
        <div class="prog">${bar(pct(SESS.done, SESS.total))}<span class="tiny muted">${SESS.done} / ${SESS.total}${SESS.queue.length > SESS.total - SESS.done ? "" : ""}</span></div>
        <button class="iconbtn" data-act="undo" aria-label="되돌리기" ${SESS.undo ? "" : "disabled"}>${svg("undo")}</button></header>
      <section class="card flash" data-act="flip">
        <div class="meta"><span>${lvTag(w.lv)} Day ${w.day} ${esc(D.topics[w.day - 1])}</span><span>${isNew ? '<i class="tag">처음</i>' : (isLeech(id) ? '<i class="tag warn">어려움</i>' : "")}</span></div>
        ${fr === "en" ? `<div class="face">${esc(w.en)}</div>` : `<div class="face ko">${esc(w.ko)}</div>`}
        ${SESS.flipped ? (fr === "en" ? `<div class="back">${esc(w.ko)}</div>` : `<div class="back en">${esc(w.en)}</div>`) + extraHtml(w.en)
          : `<div class="hint">눌러서 ${fr === "en" ? "뜻" : "단어"} 보기</div>`}
      </section>
      <div class="card-tools">${sndBtn(id)}${starBtn(id)}</div>
      ${SESS.flipped ? `<div class="rates"><button class="rate r0" data-act="rate" data-g="0">몰라요<small>조금 뒤 다시</small></button><button class="rate r1" data-act="rate" data-g="1">알아요<small>다음 카드</small></button></div>`
        : `<button class="btn block primary big" data-act="flip">${fr === "en" ? "뜻" : "단어"} 보기</button>`}
      <p class="tiny muted center keys">키보드: Space 뒤집기 · 1 몰라요 · 2 알아요 · Z 되돌리기</p>
    </main>`;
  }
  function rateCard(g) {
    if (!SESS || !SESS.flipped) return;
    const id = SESS.queue[0], L = logT();
    SESS.undo = { id, c: S.c[id] ? Object.assign({}, S.c[id]) : null, log: JSON.parse(JSON.stringify(L)), queue: SESS.queue.slice(), done: SESS.done, miss: SESS.miss };
    const c = S.c[id] || { s: today(), l: 0 };
    L.w++;
    SESS.queue.shift();
    if (g === 0) { c.l = (c.l || 0) + 1; SESS.miss++; SESS.queue.splice(Math.min(SESS.queue.length, 5), 0, id); }
    else SESS.done++;
    S.c[id] = c;
    SESS.flipped = false;
    save(); viewStudy();
  }
  function undoCard() {
    const u = SESS && SESS.undo; if (!u) return;
    if (u.c) S.c[u.id] = u.c; else delete S.c[u.id];
    S.log[today()] = u.log;
    Object.assign(SESS, { queue: u.queue, done: u.done, miss: u.miss, flipped: true, undo: null, spoke: u.id });
    save(); viewStudy();
  }

  /* ---------- 테스트 ---------- */
  let TEST = null;
  const TYPES = [["mix", "섞어서"], ["meaning", "뜻 고르기"], ["word", "단어 고르기"], ["spell", "철자 쓰기"], ["listen", "듣고 고르기"]];
  const norm = s => String(s).toLowerCase().replace(/\([^)]*\)/g, " ").replace(/[’`]/g, "'").replace(/[~.,!?;:]/g, " ").replace(/\s+/g, " ").trim();
  function distractors(w, key) {
    let pool = BY_DAY[w.lv][w.day].filter(x => x.id !== w.id && norm(x[key]) !== norm(w[key]));
    if (pool.length < 3) pool = W.filter(x => x.lv === w.lv && x.id !== w.id);
    const out = [], used = new Set([norm(w[key])]);
    for (const x of shuffle(pool)) { if (!used.has(norm(x[key]))) { used.add(norm(x[key])); out.push(x); } if (out.length === 3) break; }
    return out;
  }
  function buildTest(ids, type, count, title, opts = {}) {
    if (!ids.length) { toast("테스트할 단어가 없어요"); return; }
    const pick = shuffle(ids).slice(0, count || ids.length);
    const kinds = canSpeak ? ["meaning", "word", "spell", "listen"] : ["meaning", "word", "spell"];
    const items = pick.map(id => {
      const w = BY_ID[id];
      let t = type === "mix" ? kinds[Math.floor(Math.random() * kinds.length)] : type;
      if (t === "listen" && !canSpeak) t = "meaning";
      const k = t === "word" ? "en" : "ko";
      return { id, t, opts: t === "spell" ? null : shuffle([w, ...distractors(w, k)]).map(x => x.id), key: k };
    });
    TEST = { title, day: opts.day || 0, key: opts.key || null, back: opts.back || "#test", type, count, src: ids,
      items, i: 0, ans: null, ok: 0, wrong: [], spoke: -1, hint: false };
    if (location.hash === "#trun") viewTestRun(); else location.hash = "#trun";
  }
  function viewTestRun() {
    if (!TEST) { location.hash = "#test"; return; }
    if (TEST.i >= TEST.items.length) return viewTestResult();
    const it = TEST.items[TEST.i], w = BY_ID[it.id], a = TEST.ans;
    if ((it.t === "listen" || (it.t === "meaning" && S.set.auto)) && TEST.spoke !== TEST.i) { TEST.spoke = TEST.i; setTimeout(() => speak(w.en), 150); }
    let q = "";
    if (it.t === "meaning") q = `<div class="qtag">이 단어의 뜻은?</div><div class="prompt">${esc(w.en)}</div>`;
    else if (it.t === "word") q = `<div class="qtag">이 뜻의 단어는?</div><div class="prompt ko">${esc(w.ko)}</div>`;
    else if (it.t === "listen") q = `<div class="qtag">듣고 뜻을 고르세요</div><div class="center"><button class="btn" data-act="say" data-id="${w.id}">${svg("sound")} 다시 듣기</button></div>${a ? `<div class="prompt">${esc(w.en)}</div>` : ""}`;
    else {
      const ans = norm(w.en), hint = ans.split("").map((ch, i) => ch === " " ? "&nbsp;&nbsp;" : i === 0 ? esc(ch) : "_").join(" ");
      q = `<div class="qtag">영어로 쓰세요</div><div class="prompt ko">${esc(w.ko)}</div>
        <p class="center" style="letter-spacing:.05em">${TEST.hint || a ? hint : `<button class="btn small" data-act="hint">첫 글자 힌트</button>`}</p>
        <input class="typein ${a ? (a.ok ? "ok" : "no") : ""}" id="typein" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="정답 입력 후 Enter" ${a ? `value="${esc(a.typed)}" disabled` : ""}>
        ${a ? "" : `<button class="btn block primary" data-act="submit-spell">확인</button>`}`;
    }
    const opts = it.opts ? `<div class="opts">${it.opts.map((oid, k) => {
      const o = BY_ID[oid], cls = a ? (oid === it.id ? "correct" : oid === a.pick ? "wrong" : "") : "";
      return `<button class="opt ${cls}" data-act="pick" data-id="${oid}" ${a ? "disabled" : ""}><span class="lt">${k + 1}</span><span>${esc(o[it.key])}</span>${cls === "correct" ? svg("check", "mark") : cls === "wrong" ? svg("x", "mark") : ""}</button>`;
    }).join("")}</div>` : "";
    const verdict = a ? `<section class="card verdict pop ${a.ok ? "v-good" : "v-bad"}"><div class="vh">${a.ok ? svg("check") + " 정답" : svg("x") + " 아쉬워요"}</div>
      <div class="row-between"><div><b>${esc(w.en)}</b><div class="small">${esc(w.ko)}</div><div class="tiny muted">${LVNAME[w.lv]} · Day ${w.day}</div></div><div style="display:flex">${sndBtn(w.id)}${starBtn(w.id)}</div></div>${extraHtml(w.en)}</section>
      <button class="btn block primary" data-act="tnext">${TEST.i + 1 < TEST.items.length ? "다음 (Enter)" : "결과 보기"}</button>` : "";
    app().innerHTML = `<main class="page run test">
      <header class="top"><button class="iconbtn" data-act="go" data-v="${TEST.back}" aria-label="그만하기">${svg("x")}</button>
        <div class="prog">${bar(pct(TEST.i, TEST.items.length))}<span class="tiny muted">${TEST.i + 1} / ${TEST.items.length} · 맞힘 ${TEST.ok}</span></div><span style="width:44px"></span></header>
      <div class="test-grid"><section class="card qcard">${q}</section><div>${opts}${verdict}</div></div></main>`;
    const ti = $("#typein"); if (ti && !a) ti.focus();
  }
  function answer(ok, extra) {
    const it = TEST.items[TEST.i], L = logT();
    TEST.ans = Object.assign({ ok }, extra);
    L.t++;
    if (ok) { L.ok++; TEST.ok++; markRight(it.id); }
    else { TEST.wrong.push(it.id); markWrong(it.id); const c = S.c[it.id] || { s: today(), l: 0 }; c.l++; S.c[it.id] = c; }
    save(); viewTestRun();
  }
  function viewTestResult() {
    const n = TEST.items.length, p = pct(TEST.ok, n);
    let note = "";
    if (TEST.key) { const o = S.tests[TEST.key] || { best: 0 }; S.tests[TEST.key] = { best: Math.max(o.best, p), last: p, date: today() }; }
    if (TEST.day && p >= PASS) note = completeDay(TEST.day);
    else if (TEST.day) note = `${PASS}% 넘으면 Day ${TEST.day}가 끝나요.`;
    save();
    const wr = [...new Set(TEST.wrong)];
    app().innerHTML = `<main class="page run">
      <header class="top"><h1>${esc(TEST.title)}</h1></header>
      <section class="card result pop">${hamster(p >= 90 ? "cheer" : p >= 60 ? "happy" : "sad", "mascot bob")}<div class="big-score">${TEST.ok}<span> / ${n}</span></div>
        <p>정답률 ${p}%${note ? " · " + esc(note) : ""}</p>
        <p class="small muted">${p >= 90 ? "훌륭해요!" : p >= 70 ? "틀린 단어만 다시 보면 돼요." : "카드로 한 번 더 외우고 다시 풀어보세요."}</p></section>
      ${wr.length ? `<section class="card"><h2>틀린 단어 ${wr.length}개</h2><ul class="wlist cols">${wr.map(id => wordRow(BY_ID[id], true)).join("")}</ul>
        <p class="tiny muted">오답 노트에 저장됐어요. 두 번 연속 맞히면 빠져요.</p></section>` : ""}
      <div class="btn-row">
        ${TEST.day && p >= PASS ? nextBtn() : ""}
        ${wr.length ? `<button class="btn ${TEST.day && p >= PASS ? "" : "primary"}" data-act="cards-ids" data-ids="${wr.join(",")}">틀린 단어 카드</button>` : ""}
        <button class="btn" data-act="retest">다시 풀기</button>
        <button class="btn" data-act="go" data-v="${TEST.back}">돌아가기</button></div></main>`;
  }
  function testSource() {
    const t = S.set.test;
    if (t.src === "wrong") return { ids: Object.keys(S.wrong).filter(id => BY_ID[id]), title: "오답 단어 테스트" };
    if (t.src === "star") return { ids: Object.keys(S.star).filter(id => BY_ID[id]), title: "별표 단어 테스트" };
    if (t.src === "leech") return { ids: Object.keys(S.c).filter(id => BY_ID[id] && isLeech(id)), title: "어려운 단어 테스트" };
    const a = Math.min(t.from, t.to), b = Math.max(t.from, t.to), ids = [];
    for (let d = a; d <= b; d++) dayWords(d).forEach(w => ids.push(w.id));
    return { ids, title: `Day ${a}${a === b ? "" : "~" + b} 테스트`, day: a === b ? a : 0 };
  }
  function viewTest() {
    const t = S.set.test, src = testSource();
    const dayOpts = sel => DAYS.map(d => `<option value="${d}" ${d === sel ? "selected" : ""}>Day ${d} ${esc(D.topics[d - 1])}</option>`).join("");
    page("test", `
      <header class="top"><h1>테스트</h1></header>
      <div class="two">
        <section class="card">
          <div class="field">범위 <div class="chips">${[["day", "Day 선택"], ["wrong", `오답 (${Object.keys(S.wrong).length})`], ["star", `별표 (${Object.keys(S.star).length})`], ["leech", "어려운 단어"]]
            .map(([v, l]) => `<button class="chip ${t.src === v ? "on" : ""}" data-act="tset" data-k="src" data-v="${v}">${l}</button>`).join("")}</div></div>
          ${t.src === "day" ? `<div class="btns2"><label class="field">시작<select class="search" data-act="tday" data-k="from">${dayOpts(t.from)}</select></label>
            <label class="field">끝<select class="search" data-act="tday" data-k="to">${dayOpts(t.to)}</select></label></div>` : ""}
          <div class="field">문제 유형 <div class="chips">${TYPES.map(([v, l]) => `<button class="chip ${t.type === v ? "on" : ""}" data-act="tset" data-k="type" data-v="${v}">${l}</button>`).join("")}</div></div>
          <div class="field">문제 수 ${seg("tcount", t.count, [[20, 20], [30, 30], [50, 50], ["all", "전체"]])}</div>
          <p class="small muted">${src.title} · 단어 ${src.ids.length}개 중 ${t.count === "all" ? src.ids.length : Math.min(t.count, src.ids.length)}문제${src.day ? ` · ${PASS}% 넘으면 Day ${src.day} 완료` : ""}</p>
          <button class="btn block primary" data-act="start-test" ${src.ids.length ? "" : "disabled"}>시작</button>
        </section>
        <section class="card small muted">
          <b class="ink">문제 유형</b>
          <p>뜻 고르기: 영어 단어를 보고 뜻을 고릅니다. 단어 고르기: 뜻을 보고 영어를 고릅니다.</p>
          <p>철자 쓰기: 뜻을 보고 영어를 직접 씁니다. 괄호 안 내용과 대소문자는 채점하지 않아요.</p>
          <p>듣고 고르기: 발음을 듣고 뜻을 고릅니다. 키보드로는 1~4로 고르고 Enter로 넘어가요.</p>
          <p>문제 수는 Day 화면의 테스트에도 똑같이 쓰여요.</p>
        </section>
      </div>`);
  }

  /* ---------- 노트 ---------- */
  function viewNotes(tab) {
    tab = ["wrong", "star", "leech"].includes(tab) ? tab : "wrong";
    let ids;
    if (tab === "wrong") ids = Object.keys(S.wrong).filter(id => BY_ID[id]).sort((a, b) => S.wrong[b].c - S.wrong[a].c || S.wrong[b].ts - S.wrong[a].ts);
    else if (tab === "star") ids = Object.keys(S.star).filter(id => BY_ID[id]);
    else ids = Object.keys(S.c).filter(id => BY_ID[id] && isLeech(id)).sort((a, b) => S.c[b].l - S.c[a].l);
    const desc = { wrong: "테스트에서 틀린 단어예요. 두 번 연속 맞히면 빠져요.", star: "별표를 누른 단어예요.", leech: '"몰라요"와 틀린 횟수를 합쳐 세 번 이상인 단어예요.' }[tab];
    page("notes", `
      <header class="top"><h1>노트</h1></header>
      <div class="seg wide">${[["wrong", "오답"], ["star", "별표"], ["leech", "어려운 단어"]].map(([v, l]) => `<button data-act="go" data-v="#notes/${v}" class="${tab === v ? "on" : ""}">${l}</button>`).join("")}</div>
      <p class="small muted">${desc}</p>
      ${ids.length ? `<div class="btns2" style="margin-bottom:14px"><button class="btn primary" data-act="cards-ids" data-ids="${ids.join(",")}">카드 복습</button>
        <button class="btn" data-act="note-test" data-v="${tab}">테스트</button></div>
        <section class="card"><ul class="wlist cols">${ids.map(id => {
          const w = BY_ID[id];
          return wordRow(w, true, tab === "wrong" ? `틀린 횟수 ${S.wrong[id].c}` : tab === "leech" ? `${S.c[id].l}번` : "");
        }).join("")}</ul></section>
        ${tab === "wrong" ? `<button class="btn block danger" data-act="clear-wrong">오답 노트 비우기</button>` : ""}`
        : `<div class="empty">${hamster(tab === "wrong" ? "cheer" : "sleep")}아직 단어가 없어요.</div>`}`);
  }

  /* ---------- 검색 ---------- */
  function searchResults(q) {
    q = q.trim().toLowerCase();
    if (!q) return `<div class="empty">${hamster("happy")}영어 단어나 한국어 뜻으로 찾아보세요.</div>`;
    const ko = HANGUL.test(q);
    const hits = W.filter(w => ko ? w.ko.includes(q) : w.en.toLowerCase().includes(q));
    if (!ko) hits.sort((a, b) => (b.en.toLowerCase().startsWith(q) - a.en.toLowerCase().startsWith(q)) || a.en.length - b.en.length);
    if (!hits.length) return `<div class="empty">${hamster("sad")}찾는 단어가 없어요.</div>`;
    return `<p class="small muted">${hits.length}개${hits.length > 80 ? " 중 80개" : ""}</p><section class="card"><ul class="wlist cols">${hits.slice(0, 80).map(w => wordRow(w, true)).join("")}</ul></section>`;
  }
  let lastQ = "";
  function viewSearch() {
    page("search", `<header class="top"><h1>검색</h1></header>
      <input class="search" id="q" type="search" placeholder="예: apply, 지원" value="${esc(lastQ)}" autocomplete="off">
      <div id="sres">${searchResults(lastQ)}</div>`);
    const q = $("#q");
    q.addEventListener("input", () => { lastQ = q.value; $("#sres").innerHTML = searchResults(lastQ); });
    if (!lastQ) q.focus();
  }

  /* ---------- 도표: 뜻별로 묶어 보는 정리 (외우는 기능 없음) ---------- */
  const DG = window.VD_DIAG || [], DGI = Object.fromEntries(DG.map(d => [d.id, d]));
  const SECS = [["conn", "접속사 · 접속부사", "같은 뜻끼리, 품사만 다른 짝"], ["prep", "전치사", "뜻으로 고르는 전치사 어휘"], ["idiom", "숙어 · 짝 표현", "통째로 나오는 덩어리"], ["conf", "헷갈리는 단어 쌍", "모양이 비슷해 함정으로 나오는 것"]];
  const SECN = Object.fromEntries(SECS.map(x => [x[0], x[1]]));
  // 단어장에서 같은 표현 찾기: 그대로 → be 빼고 → 끝 전치사 빼고 (be eligible for → eligible)
  let WIDX = null;
  const wnorm = t => t.toLowerCase().replace(/\s*\((that|for)\)/g, "").replace(/\s+(do|-ing)$/, "").trim();
  function findWord(en) {
    if (!WIDX) { WIDX = {}; W.forEach(w => w.en.toLowerCase().split(/\s*[\/,]\s*/).forEach(v => { const k = wnorm(v); if (k && !WIDX[k]) WIDX[k] = w; })); }
    const k = wnorm(en), k2 = k.replace(/^be /, ""), k3 = k2.split(" ").length === 2 ? k2.split(" ")[0] : "";
    return WIDX[k] || WIDX[k2] || (k3 && k3.length > 3 ? WIDX[k3] : null);
  }
  const bold = t => esc(t).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");
  function viewCharts() {
    page("charts", `<header class="top"><h1>도표</h1></header>
      <p class="small muted" style="margin:0 4px 10px">토익에 자주 나오는 접속사 · 전치사 · 숙어를 뜻별로 묶었어요. 외우는 곳이 아니라 Day에서 외운 걸 한눈에 다시 보는 정리표예요. 단어장에 있는 표현에는 Day 표시가 붙어요.</p>
      ${SECS.map(([sec, name, sub]) => { const ds = DG.filter(d => d.sec === sec); return `<div class="dhead">${drawn(sec, "dth-s")}${esc(name)} <i>${esc(sub)}</i></div>
        <div class="dmap">${ds.map(d => { const n = d.rows.filter(r => findWord(r[0])).length; return `<a class="dtile" href="#chart/${d.id}"><b>${esc(d.t)}</b><span class="tiny muted">${esc(d.d)}</span><span class="dcount">${d.rows.length}개${n ? ` · 단어장 ${n}` : ""}</span></a>`; }).join("")}</div>`; }).join("")}`);
  }
  const dRow = ([en, pos, ko, ex]) => { const w = findWord(en); return `<div class="dl-row">
        <div class="dl-h"><div class="dl-main"><b class="dl-en">${esc(en)}</b>${pos ? `<i class="dpos">${esc(pos)}</i>` : ""}<span class="dl-ko">${esc(ko)}</span>
          ${w ? `<button class="dday" data-act="dword" data-id="${w.id}">${esc(LVNAME[w.lv])} Day ${w.day}</button>` : ""}</div>
          <button class="iconbtn sm" data-act="say-t" data-t="${esc(en.replace(/\(.*?\)/g, ""))}" aria-label="듣기">${svg("sound")}</button></div>
        <p class="dl-ex">${esc(ex)}</p></div>`; };
  function viewChart(id) {
    const d = DGI[id]; if (!d) { location.hash = "#charts"; return; }
    const k = DG.indexOf(d), prev = DG[(k + DG.length - 1) % DG.length], nxt = DG[(k + 1) % DG.length];
    page("charts", `
      <header class="top"><a class="iconbtn" href="#charts" aria-label="뒤로">${svg("back")}</a><h1>${esc(d.t)}</h1><span style="width:42px"></span></header>
      <p class="muted" style="text-align:center;margin:0 0 12px">${esc(SECN[d.sec])} · ${esc(d.d)}</p>
      <section class="card"><ul class="dlist ${d.pairs ? "pairs" : ""}">${(d.pairs ? d.rows.reduce((a, r, i) => (i % 2 ? a[a.length - 1].push(r) : a.push([r]), a), []) : d.rows.map(r => [r])).map(g => `<li>${g.map(dRow).join("")}</li>`).join("")}</ul></section>
      ${d.note ? `<div class="dnote"><span class="dlbl">꼭 기억할 것</span><ul>${d.note.map(x => `<li>${bold(x)}</li>`).join("")}</ul></div>` : ""}
      <div class="btns2"><a class="btn" href="#chart/${prev.id}">${svg("back")}${esc(prev.t)}</a><a class="btn" href="#chart/${nxt.id}">${esc(nxt.t)}${svg("next")}</a></div>`);
  }

  /* ---------- 설정 ---------- */
  let resetArm = false, fixR = 0, fixD = 0;
  function openSettings() {
    const s = S.set;
    if (!fixR) { fixR = S.roll.r; fixD = Math.min(S.roll.k, SETS); }
    sheet(`<h2>설정</h2>
      <div class="field">화면 ${seg("theme", s.theme, [["system", "시스템"], ["light", "밝게"], ["dark", "어둡게"]])}</div>
      <div class="field">Day에 넣을 단계 <div class="chips">${D.levels.map(l => `<button class="chip ${s.lvs[l.id] ? "on" : ""}" data-act="lvs" data-v="${l.id}">${l.name}</button>`).join("")}</div></div>
      <section class="card">
        <b>진도 맞추기</b><p class="small muted">책으로 먼저 공부했다면 오늘 묶음의 첫 Day를 골라 주세요. 그 Day부터 세 Day가 오늘 묶음이 됩니다.</p>
        <div class="btns2"><label class="field">회독<select class="search" id="fix-r">${[1, 2, 3, 4, 5].map(r => `<option value="${r}" ${r === fixR ? "selected" : ""}>${r}회독</option>`).join("")}</select></label>
          <label class="field">묶음 첫 Day<select class="search" id="fix-d">${DAYS.slice(0, SETS).map(d => `<option value="${d}" ${d === fixD ? "selected" : ""}>Day ${setLabel(d)}</option>`).join("")}</select></label></div>
        <button class="btn block" data-act="fix">이 위치로 맞추기</button>
      </section>
      <div class="field">카드 앞면 ${seg("front", s.front, [["en", "영어"], ["ko", "뜻"]])}
        <label class="switch"><input type="checkbox" data-act="extra" ${s.extra ? "checked" : ""}> 카드 뒷면에 파생어와 유의어 보기</label></div>
      <div class="field">발음 속도 ${seg("tts-rate", s.rate, [[0.7, "느리게"], [0.9, "보통"], [1.1, "빠르게"]])}
        <label class="switch"><input type="checkbox" data-act="auto" ${s.auto ? "checked" : ""}> 영어 단어가 나오면 자동으로 읽기</label></div>
      <section class="card">
        <b>백업</b><p class="small muted">기록은 이 기기의 브라우저에만 저장돼요. 기기를 바꾸거나 앱을 지우기 전에 파일로 저장하세요.${s.lastBackup ? ` 마지막 백업 ${s.lastBackup}.` : ""}</p>
        <div class="btns2"><button class="btn" data-act="export">파일로 저장</button><button class="btn" data-act="import">파일 불러오기</button></div>
      </section>
      <button class="btn block danger" data-act="reset">${resetArm ? "한 번 더 누르면 모든 기록이 지워져요" : "기록 초기화"}</button>
      <p class="tiny muted center" style="margin-top:12px">단어 ${W.length}개 · 기본 ${D.words.b.flat().length} · 800점 ${D.words.e.flat().length} · 900점 ${D.words.n.flat().length}</p>`);
  }
  function fixProgress(r, d) {
    S.roll = { r, k: d, done: [], fin: "" };
    save();
  }
  function exportData() {
    const name = "voca-daily-backup-" + today() + ".json";
    const blob = new Blob([JSON.stringify({ app: "voca-daily", v: 2, date: today(), data: S })], { type: "application/json" });
    const done = () => { S.set.lastBackup = today(); save(); toast("백업 파일을 만들었어요"); route(); };
    const file = typeof File === "function" ? new File([blob], name, { type: "application/json" }) : null;
    if (file && /Android|iPhone|iPad|Macintosh/i.test(navigator.userAgent) && "ontouchend" in document && navigator.canShare && navigator.canShare({ files: [file] })) {
      navigator.share({ files: [file], title: name }).then(done).catch(() => {});
      return;
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    done();
  }
  function importFile(f) {
    const r = new FileReader();
    r.onload = () => {
      try {
        const j = JSON.parse(r.result), d = j && j.data;
        if (!d || (d.v !== 1 && d.v !== 2) || typeof d.c !== "object") throw new Error("bad");
        if (!confirm(`${j.date || ""} 백업을 불러올까요? 지금 기록은 백업 내용으로 바뀌어요.`)) return;
        S = upgrade(d); save(); applyTheme(); closeSheet(); toast("백업을 불러왔어요"); route();
      } catch (e) { toast("보카 데일리 백업 파일이 아니에요"); }
    };
    r.readAsText(f);
  }

  /* ---------- 이벤트 ---------- */
  document.addEventListener("click", e => {
    const el = e.target.closest("[data-act]"); if (!el) return;
    const a = el.dataset.act, v = el.dataset.v;
    if (el.tagName === "SELECT" || (el.tagName === "INPUT" && el.type === "checkbox")) return;
    switch (a) {
      case "close-sheet": closeSheet(); break;
      case "go": closeSheet(); if (location.hash === v) route(); else location.hash = v; break;
      case "settings": resetArm = false; fixR = 0; openSettings(); break;
      case "theme": S.set.theme = v; applyTheme(); save(); openSettings(); break;
      case "lvs": S.set.lvs[v] = !S.set.lvs[v]; if (!LVS.some(l => S.set.lvs[l])) { S.set.lvs[v] = true; toast("한 단계는 켜 두어야 해요"); } save(); openSettings(); route(); break;
      case "fix": {
        const r = +$("#fix-r").value, d = +$("#fix-d").value;
        if (!confirm(`${r}회독, 오늘 묶음을 Day ${setLabel(d)}로 맞출까요?`)) break;
        fixProgress(r, d); fixR = 0; closeSheet(); toast(`오늘 묶음: Day ${setLabel(d)}`); route(); break;
      }
      case "front": S.set.front = v; save(); openSettings(); break;
      case "tts-rate": S.set.rate = +v; save(); openSettings(); speak("Welcome to the job fair"); break;
      case "export": exportData(); break;
      case "import": $("#file-in").click(); break;
      case "reset":
        if (!resetArm) { resetArm = true; openSettings(); break; }
        resetArm = false; S = fresh(); save(); applyTheme(); closeSheet(); toast("기록을 초기화했어요"); location.hash = "#home"; route(); break;
      case "say": speak(BY_ID[el.dataset.id].en); break;
      case "say-t": speak(el.dataset.t); break;
      case "dword": { const w = BY_ID[el.dataset.id]; if (w) sheet(`<h2>단어장에서</h2><ul class="wlist">${wordRow(w, true)}</ul><button class="btn block" data-act="go" data-v="#day/${w.day}">Day ${w.day} 보기</button>`); break; }
      case "star": {
        const id = el.dataset.id; if (S.star[id]) delete S.star[id]; else S.star[id] = Date.now();
        save(); el.classList.toggle("on", !!S.star[id]); break;
      }
      case "reveal": el.querySelectorAll(".w-en, .w-ko").forEach(x => x.classList.toggle("shown")); break;
      case "hide": S.set.hide = v; save(); { const l = $("#wlist"); l.className = v === "ko" ? "hide-ko" : v === "en" ? "hide-en" : ""; }
        el.parentNode.querySelectorAll("button").forEach(b => b.classList.toggle("on", b === el)); break;
      case "dlv": S.set.dlv = v; save(); route(); break;
      case "day-cards": { const d = +el.dataset.d; startCards(dayWords(d).map(w => w.id), `Day ${d} 카드`, `#day/${d}`, d); break; }
      case "day-test": {
        const d = +el.dataset.d, t = S.set.test;
        buildTest(dayWords(d).map(w => w.id), t.type, t.count === "all" ? 0 : t.count, `Day ${d} 테스트`, { day: d, key: "D" + d, back: `#day/${d}` }); break;
      }
      case "cards-ids": startCards(shuffle(el.dataset.ids.split(",").filter(id => BY_ID[id])), "복습 카드", location.hash.startsWith("#notes") ? location.hash : "#home"); break;
      case "flip": if (SESS && !SESS.flipped) { SESS.flipped = true; if (S.set.front === "ko" && S.set.auto) speak(BY_ID[SESS.queue[0]].en); viewStudy(); } break;
      case "rate": rateCard(+el.dataset.g); break;
      case "undo": undoCard(); break;
      case "tset": S.set.test[el.dataset.k] = v; save(); viewTest(); break;
      case "tcount": S.set.test.count = v === "all" ? "all" : +v; save(); viewTest(); break;
      case "start-test": {
        const s = testSource(), t = S.set.test;
        buildTest(s.ids, t.type, t.count === "all" ? 0 : t.count, s.title, { day: s.day, key: s.day ? "D" + s.day : null, back: "#test" }); break;
      }
      case "note-test": {
        S.set.test.src = v; save(); const s = testSource();
        buildTest(s.ids, S.set.test.type, 0, s.title, { back: "#notes/" + v }); break;
      }
      case "pick": if (TEST && !TEST.ans) { const it = TEST.items[TEST.i]; answer(el.dataset.id === it.id, { pick: el.dataset.id }); } break;
      case "hint": TEST.hint = true; viewTestRun(); break;
      case "submit-spell": submitSpell(); break;
      case "tnext": if (TEST && TEST.ans) { TEST.i++; TEST.ans = null; TEST.hint = false; viewTestRun(); } break;
      case "retest": { const t = TEST; buildTest([...new Set(t.src)], t.type, t.count, t.title, { day: t.day, key: t.key, back: t.back }); break; }
      case "clear-wrong": if (confirm("오답 노트를 모두 비울까요?")) { S.wrong = {}; save(); route(); } break;
    }
  });
  document.addEventListener("change", e => {
    const el = e.target;
    if (el.id === "file-in" && el.files[0]) { importFile(el.files[0]); el.value = ""; }
    else if (el.dataset.act === "tday") { S.set.test[el.dataset.k] = +el.value; save(); viewTest(); }
    else if (el.dataset.act === "auto") { S.set.auto = el.checked; save(); }
    else if (el.dataset.act === "extra") { S.set.extra = el.checked; save(); }
  });
  function submitSpell() {
    const ti = $("#typein"); if (!ti || !TEST || TEST.ans) return;
    const typed = ti.value; if (!typed.trim()) { ti.focus(); return; }
    const w = BY_ID[TEST.items[TEST.i].id];
    answer(norm(typed) === norm(w.en), { typed });
  }
  document.addEventListener("keydown", e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const h = location.hash, inInput = e.target.tagName === "INPUT" || e.target.tagName === "SELECT";
    if (h === "#study" && SESS && !inInput) {
      if ((e.key === " " || e.key === "Enter") && !SESS.flipped) { e.preventDefault(); const f = $("[data-act=flip]"); if (f) f.click(); }
      else if (SESS.flipped && (e.key === "1" || e.key === "ArrowLeft")) rateCard(0);
      else if (SESS.flipped && (e.key === "2" || e.key === "ArrowRight")) rateCard(1);
      else if (e.key === "z" || e.key === "u") undoCard();
    } else if (h === "#trun" && TEST && TEST.i < TEST.items.length) {
      const it = TEST.items[TEST.i];
      if (e.key === "Enter") {
        e.preventDefault();
        if (TEST.ans) $("[data-act=tnext]").click(); else if (it.t === "spell") submitSpell();
      } else if (!inInput && !TEST.ans && it.opts && "1234".includes(e.key) && e.key.length === 1) {
        const b = document.querySelectorAll(".opt")[+e.key - 1]; if (b) b.click();
      }
    }
  });

  /* ---------- 라우터 ---------- */
  function route() {
    const [r, a, b] = (location.hash.slice(1) || "home").split("/");
    switch (r) {
      case "days": viewDays(); break;
      case "day": viewDay(b ? +b : +a); break;   // 예전 주소 #day/b/3 도 받습니다
      case "study": viewStudy(); break;
      case "test": viewTest(); break;
      case "trun": viewTestRun(); break;
      case "notes": viewNotes(a); break;
      case "search": viewSearch(); break;
      case "charts": viewCharts(); break;
      case "chart": viewChart(a); break;
      default: viewHome();
    }
  }
  /* ---------- 뒤로가기 (안드로이드): 홈에서 두 번 연속 누르면 앱이 닫혀요 ----------
     기록마다 번호(i)를 붙여 앞으로 간 건지 뒤로 간 건지 구분합니다.
     홈 위에는 '가드' 기록(g)을 하나 얹어 두고, 뒤로가기로 가드가 빠지면 안내만 띄워요.
     2초 안에 한 번 더 누르면 남은 기록이 없어 앱이 닫히고, 2초가 지나면 가드를 다시 얹습니다.
     다른 화면에서 홈으로 갈 때는 가드까지 기록을 되감아서, 홈에서 뒤로가기 두 번이면 늘 닫히게 해요. */
  const isHome = () => ((location.hash.slice(1) || "home").split("/")[0] || "home") === "home";
  let lastI = null, guardAt = -1, homeAt = -1, jumpTo = -1, rearm = null;
  function guard() {
    if (!isHome() || (history.state && history.state.g)) return;
    const i = (history.state && history.state.i != null ? history.state.i : -1) + 1;
    history.pushState({ i, g: 1 }, ""); lastI = guardAt = i; homeAt = i - 1;
  }
  // 0: 할 일 없음, 1: 화면 그리기 + 가드, 2: 화면만 그리기
  function sync() {
    const s = history.state;
    if (!s || s.i == null) {                       // 앞으로 이동해서 새로 생긴 기록
      const i = lastI == null ? 0 : lastI + 1;
      history.replaceState({ i }, ""); lastI = i;
      if (guardAt >= i) guardAt = -1;
      if (homeAt >= i) homeAt = -1;
      const to = guardAt >= 0 ? guardAt : homeAt;
      if (isHome() && to >= 0) { jumpTo = to; history.go(to - i); return 2; }   // 홈까지 되감기
      return 1;
    }
    if (s.i === lastI) return 0;                   // 같은 이동을 두 번 받은 경우 (popstate + hashchange)
    const back = lastI != null && s.i < lastI; lastI = s.i;
    if (jumpTo >= 0 && s.i === jumpTo) { jumpTo = -1; return 1; }     // 되감기가 끝났어요
    if (s.g) { guardAt = s.i; return 1; }
    if (back && isHome()) {                        // 가드를 지나 홈 맨 아래로 왔어요
      guardAt = -1; closeSheet(); toast("한 번 더 누르면 앱이 닫혀요");
      clearTimeout(rearm); rearm = setTimeout(guard, 2000);
      return 2;
    }
    return 1;
  }
  function onNav() { const r = sync(); if (!r) return; closeSheet(); route(); if (r === 1) guard(); }
  window.addEventListener("popstate", onNav);
  window.addEventListener("hashchange", onNav);
  applyTheme();
  save();
  sync(); route(); guard();
  if ("serviceWorker" in navigator && location.protocol !== "file:") navigator.serviceWorker.register("sw.js").catch(() => {});
})();
