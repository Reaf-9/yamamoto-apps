/* ============================================================
   バナナスロット main.js
   数値はすべてこの CONFIG に集約してある。ここだけ触れば調整できる。

   【払い出し率について】
   この CONFIG（企画書どおりの数値）での実測は約156%。かなり甘い台で、
   長くまわすとバナナが増え続ける。企画書の「約114%」は、リスタイムの
   継続ぶんとダイヤモンドバナナを計算に入れていなかったための誤差。
   約114%に寄せたい場合は、下の2つの値を差し替える（実測114.5%前後）：
       odds.risu : 150 →  340
       pay.kuri  :  10 →    8
   デバッグ画面の「10万回まわす」で、変更後の実測値がすぐ確認できる。
   ============================================================ */
const CONFIG = {
  startBanana: 500,      // 最初に持っているバナナ
  bet: 3,                // 1回まわすのに使うバナナ

  odds: {                // 内部抽選（1/n）
    big: 200,            // ビッグバナナ（バナナ7揃い）
    risu: 150,           // リスタイム（リス揃い）
    kuri: 8              // 栗の小役
  },
  pay: {
    big: 300,            // ビッグバナナの配当
    risuRound: 100,      // リスタイム1回ごとの配当
    kuri: 10,            // 栗の小役の配当
    diamond: 1000        // ダイヤモンドバナナボーナス
  },
  risu: {
    keep: 0.50,          // リスタイム継続率
    stage2: 2,           // キノコの谷に到達する連チャン数
    stage3: 4            // ダイヤモンドの洞くつに到達する連チャン数
  },
  gase: {                // ハズレ時に予告を出すガセの確率
    weak: 0.18,
    mid: 0.05
  },
  tsukkomiEvery: 10,     // ハズレがこの回数続くごとにツッコミ
  reelSpeed: 17          // リールの速さ（コマ/秒）
};

/* ---- 絵柄（あとで画像に差し替えやすいよう art にまとめている） ---- */
const B7 = 'B7', RISU = 'RISU', KURI = 'KURI', KAWA = 'KAWA';
const SYMBOLS = {
  [B7]: { name: 'バナナ7', art:
    `<svg viewBox="0 0 64 64"><path d="M14 12h30l-13 40" stroke="#ffd93b" stroke-width="9"
      fill="none" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M44 12c6 14 2 30-13 40" stroke="#c98a00" stroke-width="3" fill="none"
      stroke-linecap="round"/><circle cx="14" cy="12" r="4.5" fill="#8a6a2a"/></svg>` },
  [RISU]: { name: 'リス', art: '🐿️' },
  [KURI]: { name: '栗', art: '🌰' },
  [KAWA]: { name: 'バナナの皮', art:
    `<svg viewBox="0 0 64 64"><path d="M32 52c-15 0-23-10-23-10s11 4 23 4 23-4 23-4-8 10-23 10z"
      fill="#e8c86a"/><path d="M32 45c-11 0-19-7-23-15 8 7 15 9 23 9s15-2 23-9c-4 8-12 15-23 15z"
      fill="#bd9c3e"/></svg>` }
};

/* ---- リール配列（各リールに全絵柄が入っていること） ---- */
const STRIPS = [
  [KAWA, KURI, RISU, KAWA, B7,   KURI, KAWA, RISU, KURI, KAWA, KURI, RISU],
  [KURI, KAWA, RISU, KURI, KAWA, B7,   KURI, RISU, KAWA, KURI, RISU, KAWA],
  [KAWA, RISU, KURI, KAWA, KURI, RISU, B7,   KAWA, KURI, KAWA, RISU, KURI]
];
const N = STRIPS[0].length;

const TSUKKOMI = [
  'むいてから出直してこい',
  'まだ皮の段階やな',
  '栗でも拾っとけ',
  'バナナは逃げへんから落ち着け',
  'そろそろ本気出すわ、たぶん',
  'おれの木の実、返して',
  '今のはリールが悪い'
];

/* ============================================================
   抽選・配当のロジック（画面とデバッグで同じものを使う）
   ============================================================ */
function draw(rnd) {
  const r = rnd || Math.random;
  if (r() < 1 / CONFIG.odds.big)  return B7;
  if (r() < 1 / CONFIG.odds.risu) return RISU;
  if (r() < 1 / CONFIG.odds.kuri) return KURI;
  return null;
}
/* リスタイム1回の全獲得本数と到達連チャン数を返す */
function playRisuTime(rnd) {
  const r = rnd || Math.random;
  let chain = 1, gain = 0;
  for (;;) {
    gain += CONFIG.pay.risuRound;
    if (chain >= CONFIG.risu.stage3) { gain += CONFIG.pay.diamond; break; }
    if (r() >= CONFIG.risu.keep) break;
    chain++;
  }
  return { gain, chain };
}

/* ============================================================
   シミュレーション（完成の条件：払い出し率の確認）
   ============================================================ */
function simulate(spins) {
  let inBanana = 0, out = 0, big = 0, risu = 0, kuri = 0, dia = 0, maxChain = 0;
  for (let i = 0; i < spins; i++) {
    inBanana += CONFIG.bet;
    const f = draw();
    if (f === B7) { out += CONFIG.pay.big; big++; }
    else if (f === RISU) {
      const rt = playRisuTime();
      out += rt.gain; risu++;
      if (rt.chain >= CONFIG.risu.stage3) dia++;
      if (rt.chain > maxChain) maxChain = rt.chain;
    }
    else if (f === KURI) { out += CONFIG.pay.kuri; kuri++; }
  }
  return {
    spins, inBanana, out,
    rtp: (out / inBanana * 100),
    big, risu, kuri, dia, maxChain,
    bigRate: big ? Math.round(spins / big) : 0,
    risuRate: risu ? Math.round(spins / risu) : 0,
    kuriRate: kuri ? Math.round(spins / kuri) : 0,
    diaRate: dia ? Math.round(spins / dia) : 0
  };
}

/* ============================================================
   以下、画面側
   ============================================================ */
const $ = id => document.getElementById(id);
const SAVE = 'banasuro.v1';

const G = {
  banana: CONFIG.startBanana,
  spinning: false,
  flag: null,
  lose: 0,
  reels: [{ pos: 0 }, { pos: 0 }, { pos: 0 }],
  target: [null, null, null],
  rt: null
};

/* ---- 保存 ---- */
function save() {
  try { localStorage.setItem(SAVE, JSON.stringify({ banana: G.banana })); } catch (e) {}
}
function load() {
  try {
    const d = JSON.parse(localStorage.getItem(SAVE) || 'null');
    if (d && typeof d.banana === 'number') G.banana = d.banana;
  } catch (e) {}
}

/* ---- 描画 ---- */
function buildStrips() {
  for (let r = 0; r < 3; r++) {
    let h = '';
    for (let k = 0; k < 3; k++)
      for (let i = 0; i < N; i++) h += `<div class="sym">${SYMBOLS[STRIPS[r][i]].art}</div>`;
    $('strip' + r).innerHTML = h;
  }
}
const mod = (a, b) => ((a % b) + b) % b;
function cellH() { return document.querySelector('.reel').clientHeight / 3; }
function render() {
  const ch = cellH();
  for (let r = 0; r < 3; r++)
    $('strip' + r).style.transform = `translateY(${-((G.reels[r].pos + N - 1) * ch)}px)`;
}
function ui() {
  $('banana').textContent = G.banana.toLocaleString('ja-JP');
  $('lever').disabled = G.spinning || G.banana < CONFIG.bet;
  for (let i = 0; i < 3; i++) {
    const b = $('stop' + i);
    const live = G.spinning && G.target[i] === null;
    b.disabled = !live;
    b.classList.toggle('live', live);
  }
  $('lever').textContent = `レバー（🍌${CONFIG.bet}本）`;
}
function msg(t, cls) { const e = $('result'); e.textContent = t; e.className = 'result ' + (cls || ''); }
function bubble(t) {
  const b = $('bubble');
  b.textContent = t; b.classList.add('show');
  clearTimeout(bubble.t); bubble.t = setTimeout(() => b.classList.remove('show'), 2600);
}

/* ---- 予告演出 ---- */
function yokoku(level) {
  const el = $('risu');
  el.className = 'risu';
  void el.offsetWidth;
  if (level === 1) el.classList.add('peek');
  else if (level === 2) el.classList.add('cross');
  else if (level === 3) el.classList.add('hot');
}
function decideYokoku(flag) {
  if (flag === B7) return 3;
  if (flag === RISU) return Math.random() < 0.6 ? 3 : 2;
  if (flag === KURI) return Math.random() < 0.25 ? 1 : 0;
  if (Math.random() < CONFIG.gase.mid) return 2;      // ガセ（中）
  if (Math.random() < CONFIG.gase.weak) return 1;     // ガセ（弱）
  return 0;
}

/* ---- バナナが降る ---- */
function rainBanana(n) {
  const box = $('rain');
  for (let i = 0; i < n; i++) {
    const s = document.createElement('span');
    s.textContent = '🍌';
    s.style.left = Math.random() * 96 + 'vw';
    s.style.animationDuration = (1.5 + Math.random() * 1.6) + 's';
    s.style.animationDelay = (Math.random() * 0.9) + 's';
    s.style.fontSize = (20 + Math.random() * 22) + 'px';
    box.appendChild(s);
    setTimeout(() => s.remove(), 4200);
  }
}

/* ---- ゲーム進行 ---- */
function lever() {
  if (G.spinning || G.banana < CONFIG.bet) return;
  G.banana -= CONFIG.bet; save();
  G.flag = draw();
  G.spinning = true;
  G.target = [null, null, null];
  $('reels').classList.remove('win');
  msg('回転中…');
  ui();
  yokoku(decideYokoku(G.flag));
}

/* 目押し不要の制御：抽選結果どおりの絵柄を中段に持ってくる */
function stopReel(r) {
  if (!G.spinning || G.target[r] !== null) return;
  const want = G.flag || pickLoseSymbol(r);
  const cur = Math.ceil(G.reels[r].pos);
  let p = null;
  for (let s = 0; s < N; s++) {
    const q = mod(cur + s, N);
    if (STRIPS[r][q] === want) { p = q; break; }
  }
  if (p === null) p = mod(cur, N);
  G.target[r] = p;
  ui();
  if (G.target.every(v => v !== null)) { /* 最終リールは loop 側で着地を待つ */ }
}
/* ハズレ用：3つ揃わない絵柄を選ぶ（皮が出やすく、たまに惜しい形になる） */
function pickLoseSymbol(r) {
  const pool = [KAWA, KAWA, KAWA, KURI, KURI, RISU, B7];
  const placed = G.target.map((p, i) => p === null ? null : STRIPS[i][p]).filter(Boolean);
  const isLast = G.target.filter(v => v === null).length === 1;
  const forbid = (isLast && placed.length === 2 && placed[0] === placed[1]) ? placed[0] : null;
  for (let i = 0; i < 40; i++) {
    const s = pool[Math.floor(Math.random() * pool.length)];
    if (s === forbid) continue;
    if (!STRIPS[r].includes(s)) continue;
    return s;
  }
  return forbid === KAWA ? KURI : KAWA;
}

function finish() {
  G.spinning = false;
  const line = [0, 1, 2].map(r => STRIPS[r][Math.round(G.reels[r].pos)]);
  const aligned = (line[0] === line[1] && line[1] === line[2]) ? line[0] : null;

  if (aligned === B7) {
    G.lose = 0;
    $('reels').classList.add('win');
    G.banana += CONFIG.pay.big; save();
    msg(`ビッグバナナ！ 🍌${CONFIG.pay.big}本 獲得`, 'big');
    setTimeout(() => rainBanana(36), 450);
  } else if (aligned === RISU) {
    G.lose = 0;
    $('reels').classList.add('win');
    msg('リスタイム突入！', 'big');
    setTimeout(startRisuTime, 900);
  } else if (aligned === KURI) {
    G.lose = 0;
    G.banana += CONFIG.pay.kuri; save();
    msg(`栗ゲット 🍌${CONFIG.pay.kuri}本`);
  } else {
    G.lose++;
    msg('ハズレ');
    if (G.lose % CONFIG.tsukkomiEvery === 0) {
      bubble(TSUKKOMI[Math.floor(Math.random() * TSUKKOMI.length)]);
      yokoku(1);
    }
  }
  ui();
  checkEmpty();
}
function checkEmpty() {
  if (G.banana < CONFIG.bet && !G.rt) $('emptyView').classList.add('show');
}

/* ---- リスタイム ---- */
function stageName(chain) {
  if (chain >= CONFIG.risu.stage3) return 'ダイヤモンドの洞くつ';
  if (chain >= CONFIG.risu.stage2) return 'キノコの谷';
  return '入口の森';
}
function startRisuTime() {
  G.rt = { chain: 1 };
  document.body.classList.add('risu-forest');
  $('risutimeView').classList.add('show');
  paintRisuTime('');
}
function paintRisuTime(got) {
  const c = G.rt.chain;
  $('rtStage').textContent = stageName(c);
  $('rtChain').textContent = c + '連チャン';
  $('rtGet').textContent = got;
  $('stagename').textContent = 'リスタイム';
  document.body.classList.toggle('cave', c >= CONFIG.risu.stage3);
}
function risuRound() {
  G.banana += CONFIG.pay.risuRound; save();
  $('banana').textContent = G.banana.toLocaleString('ja-JP');

  if (G.rt.chain >= CONFIG.risu.stage3) {           // 洞くつ到達 → ボーナス
    paintRisuTime(`🍌${CONFIG.pay.risuRound}本`);
    setTimeout(() => {
      $('risutimeView').classList.remove('show');
      $('diamondView').classList.add('show');
    }, 650);
    return;
  }
  if (Math.random() < CONFIG.risu.keep) {           // 継続
    G.rt.chain++;
    paintRisuTime(`🍌${CONFIG.pay.risuRound}本 ／ 継続！`);
  } else {                                          // 終了
    paintRisuTime(`🍌${CONFIG.pay.risuRound}本`);
    setTimeout(endRisuTime, 800);
  }
}
function endRisuTime() {
  const chain = G.rt ? G.rt.chain : 1;
  G.rt = null;
  document.body.classList.remove('risu-forest', 'cave');
  $('risutimeView').classList.remove('show');
  $('diamondView').classList.remove('show');
  $('stagename').textContent = '通常';
  msg(`リスタイム終了（${chain}連チャン）`);
  ui();
  checkEmpty();
}

/* ---- ループ ---- */
let last = performance.now();
function loop(now) {
  const dt = Math.min((now - last) / 1000, 0.05); last = now;
  let moving = false;
  for (let r = 0; r < 3; r++) {
    if (!G.spinning && G.target[r] === null) continue;
    const t = G.target[r];
    if (t === null) { G.reels[r].pos = mod(G.reels[r].pos + CONFIG.reelSpeed * dt, N); moving = true; }
    else {
      const d = mod(t - G.reels[r].pos, N);
      if (d > 0.001 && d < N - 0.15) {
        G.reels[r].pos = mod(G.reels[r].pos + Math.min(d, CONFIG.reelSpeed * dt * 0.55) + 0.02, N);
        moving = true;
      } else if (G.reels[r].pos !== t) { G.reels[r].pos = t; moving = true; }
    }
  }
  if (moving) render();
  if (G.spinning && G.target.every(v => v !== null) &&
      [0, 1, 2].every(r => G.reels[r].pos === G.target[r])) finish();
  requestAnimationFrame(loop);
}

/* ---- 配当表 ---- */
function buildPayTable() {
  const rows = [
    [B7, 'ビッグバナナ（3つ揃い）', `🍌${CONFIG.pay.big}本`],
    [RISU, 'リスタイム（3つ揃い）', `🍌${CONFIG.pay.risuRound}本／回＋継続`],
    [KURI, '栗の小役（3つ揃い）', `🍌${CONFIG.pay.kuri}本`],
    [KAWA, 'バナナの皮', 'ハズレ']
  ];
  $('payTable').innerHTML = rows.map(([s, n, p]) =>
    `<tr><td>${SYMBOLS[s].art}</td><td>${n}</td><td>${p}</td></tr>`).join('') +
    `<tr><td>💎</td><td>ダイヤモンドバナナ（${CONFIG.risu.stage3}連チャン到達）</td>` +
    `<td>🍌${CONFIG.pay.diamond.toLocaleString('ja-JP')}本</td></tr>`;
}

/* ---- 初期化 ---- */
load();
buildStrips();
buildPayTable();
G.reels.forEach(r => r.pos = Math.floor(Math.random() * N));
render(); ui();
requestAnimationFrame(loop);
checkEmpty();

$('lever').addEventListener('click', lever);
for (let i = 0; i < 3; i++) $('stop' + i).addEventListener('click', () => stopReel(i));
$('rtBtn').addEventListener('click', risuRound);
$('diaBtn').addEventListener('click', () => {
  G.banana += CONFIG.pay.diamond; save();
  rainBanana(50);
  endRisuTime();
});
$('resetBtn').addEventListener('click', () => {
  G.banana = CONFIG.startBanana; save(); ui();
  $('emptyView').classList.remove('show');
  msg('再開！');
});
$('openHelp').addEventListener('click', () => $('helpView').classList.add('show'));
$('openDebug').addEventListener('click', () => $('debugView').classList.add('show'));
document.querySelectorAll('[data-close]').forEach(b =>
  b.addEventListener('click', () => b.closest('.overlay').classList.remove('show')));
document.querySelectorAll('[data-sim]').forEach(b =>
  b.addEventListener('click', () => {
    const n = +b.dataset.sim;
    $('simOut').textContent = `${n.toLocaleString('ja-JP')}回 計算中…`;
    setTimeout(() => {
      const s = simulate(n);
      $('simOut').textContent =
`回数        ${s.spins.toLocaleString('ja-JP')}回
投入        🍌${s.inBanana.toLocaleString('ja-JP')}本
払い出し    🍌${s.out.toLocaleString('ja-JP')}本
払い出し率  ${s.rtp.toFixed(1)}%

ビッグバナナ  1/${s.bigRate}（${s.big}回）
リスタイム    1/${s.risuRate}（${s.risu}回）
栗の小役      1/${s.kuriRate}（${s.kuri}回）
ダイヤモンド  1/${s.diaRate}（${s.dia}回）
最高連チャン  ${s.maxChain}連`;
    }, 30);
  }));
$('addBanana').addEventListener('click', () => { G.banana += 500; save(); ui(); $('emptyView').classList.remove('show'); });
$('clearSave').addEventListener('click', () => {
  try { localStorage.removeItem(SAVE); } catch (e) {}
  G.banana = CONFIG.startBanana; save(); ui(); $('simOut').textContent = '保存データを消しました';
});
$('risu').addEventListener('animationend', e => { e.target.className = 'risu'; });
window.addEventListener('resize', render);
