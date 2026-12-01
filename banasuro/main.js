/* ============================================================
   バナスロ main.js
   数値はすべて CONFIG に集約。ここだけ触れば調整できる。

   実機の作りに合わせた点：
   ・BET 1枚/2枚/3枚で有効ラインが 1本/3本/5本 に増える（国産パチスロは
     3枚掛け5ラインが基本。1・2枚掛けは当選確率が落ちる）
   ・成立した役は必ず4コマ以内で引き込む。「成立してるのに揃わない」制御はしない
   ・ハズレのときはテンパイさせない。テンパイが出たらボーナスかチャンス目
   ・図柄は7種（赤7/BNA/リス/栗/どんぐり/葉/皮）＝7・BAR・ベル・スイカ・
     チェリー・リプレイ・ブランクに対応
   ============================================================ */
const CONFIG = {
  startBanana: 500,
  odds: { big: 280, bna: 400, leaf: 7.3, risu: 9, kuri: 50, dong: 35 },
  pay:  { big: 300, risuRound: 100, risu: 9, kuri: 10, dong: 3, diamond: 1000 },
  /* BET枚数ごとの 有効ライン数 と 当選確率の倍率（3枚掛けが本来の確率） */
  bets: { 1:{lines:1, mult:0.20}, 2:{lines:3, mult:0.45}, 3:{lines:5, mult:1.0} },
  risu: { keep: 0.50, stage2: 2, stage3: 4 },
  gase: { lv1: 0.16, lv2: 0.045 },
  chanceme: 0.03,        // ハズレでもテンパイさせる「チャンス目」の割合
  zenchouGames: 6,       // チャンス目のあと、予告が強くなるゲーム数
  tsukkomiEvery: 8,
  reelSpeed: 18,

  /* 告知（ジャグラー準拠）
     先告知25%：レバーON時／リール回転時／停止ボタン有効時
     後告知75%：第3停止を離した瞬間。そのうち50%で告知音「ガコッ!」
     通常点灯以外の光り方（プレミアム）はBIG濃厚 */
  notice: {
    saki: 0.25,
    gako: 0.50,
    premium: 0.09,       // BIG時のみ抽選。だからプレミア＝BIG濃厚になる
    pull: 4,             // 引き込みコマ数（実機は最大4コマ滑り）
    relief: 3            // 取りこぼし1回ごとに引き込みを広げるコマ数
  },

  /* ボーナスタイム（連打で枚数を取りきる）
     実機のBBは枚数到達で終了。アイムジャグラーEX約252枚／
     ニューアイム約336枚／ゴーゴージャグラー約312枚、消化は約20〜30G */
  bonus: {
    big: 300,                        // 取りきる総枚数（従来の一括払い出しと同額）
    push: [15,15,15,15,15,20,20,30], // 1連打あたりの獲得（15枚役が基本）
    autoIdle: 2600,                  // 放置したら自動で進む(ms)
    aimAvg: 2                        // 揃えるまでの平均ゲーム数（目押しできる人）
                                     // 目押しゼロで押した場合は平均4.3G・最長7G
  }
};

/* ---- 図柄 ---- */
const B7='B7', BNA='BNA', RISU='RISU', KURI='KURI', DONG='DONG', LEAF='LEAF', KAWA='KAWA';
const SYMBOLS = {
  [B7]:  {name:'赤7',        img:'b7'},
  [BNA]: {name:'BNA',        img:'bna'},
  [RISU]:{name:'リス',       img:'risu'},
  [KURI]:{name:'栗',         img:'kuri'},
  [DONG]:{name:'どんぐり',   img:'dong'},
  [LEAF]:{name:'バナナの葉', img:'leaf'},
  [KAWA]:{name:'バナナ',     img:'banana'}
};
const AV = '?v=9';   // 画像のキャッシュ更新用
const art = k => `<img src="img/${SYMBOLS[k].img}.png${AV}" alt="">`;

/* 21コマ×3リール */
const STRIPS = [
  [KAWA,LEAF,RISU,KURI,KAWA,LEAF,RISU,DONG,KAWA,LEAF,RISU,B7,KAWA,LEAF,RISU,KURI,KAWA,LEAF,RISU,BNA,KAWA],
  [LEAF,RISU,KAWA,KURI,LEAF,RISU,KAWA,B7,LEAF,RISU,KAWA,DONG,LEAF,RISU,KAWA,BNA,LEAF,RISU,KAWA,KURI,LEAF],
  [RISU,KAWA,LEAF,DONG,RISU,KAWA,LEAF,KURI,RISU,KAWA,LEAF,B7,RISU,KAWA,LEAF,KURI,RISU,KAWA,LEAF,BNA,RISU]
];
const N = STRIPS[0].length;
const mod = (a,b) => ((a%b)+b)%b;
const sym = (r,p) => STRIPS[r][mod(p,N)];
/* 窓の 0=上段 1=中段 2=下段 */
const win3 = (r,p) => [sym(r,p-1), sym(r,p), sym(r,p+1)];

/* 有効ライン（窓の行番号で指定） */
/* w = テンパイを避ける優先度。中段ほど目につくので強く避ける */
const LINES = [
  {n:'中段',     o:[1,1,1], w:100},
  {n:'上段',     o:[0,0,0], w:24},
  {n:'下段',     o:[2,2,2], w:24},
  {n:'右下がり', o:[0,1,2], w:5},
  {n:'右上がり', o:[2,1,0], w:5}
];
const PAYLINE = { [RISU]:'risu', [KURI]:'kuri' };

const TSUKKOMI = [
  '自分の顔見てから出直してこい',
  'その引きで勝てると思てるん？',
  'さっきから1本も増えてへんで',
  'おれでも押せるで、そのボタン',
  '才能ないわ。愛嬌はあるけど',
  'そろそろ帰ったら？ バナナ減るだけやで',
  'うわ、またバラバラ。才能か？',
  '念じてみ。たぶん意味ないけど'
];

/* ============================================================
   抽選
   ============================================================ */
function draw(bet){
  const m = CONFIG.bets[bet].mult;
  const h = x => Math.random() < m/x;
  if(h(CONFIG.odds.big))  return B7;
  if(h(CONFIG.odds.bna))  return BNA;
  if(h(CONFIG.odds.leaf)) return LEAF;
  if(h(CONFIG.odds.risu)) return RISU;
  if(h(CONFIG.odds.kuri)) return KURI;
  if(h(CONFIG.odds.dong)) return DONG;
  return null;
}
function playRisuTime(){
  let chain=1, gain=0;
  for(;;){
    gain += CONFIG.pay.risuRound;
    if(chain >= CONFIG.risu.stage3){ gain += CONFIG.pay.diamond; break; }
    if(Math.random() >= CONFIG.risu.keep) break;
    chain++;
  }
  return {gain, chain};
}

/* ============================================================
   入賞判定（有効ライン分だけ見る）
   ============================================================ */
function evalStops(stops, nLines){
  const res = {coins:0, replay:false, bonus:null, hits:[]};
  const W = [0,1,2].map(r => win3(r, stops[r]));
  const dongRows = new Set();
  for(let i=0;i<nLines;i++){
    const L = LINES[i];
    const a=W[0][L.o[0]], b=W[1][L.o[1]], c=W[2][L.o[2]];
    if(a===b && b===c){
      if(a===B7){ res.bonus='BIG'; res.hits.push(i); }
      else if(a===BNA){ res.bonus='RT'; res.hits.push(i); }
      else if(a===LEAF){ res.replay=true; res.hits.push(i); }
      else if(PAYLINE[a]){ res.coins += CONFIG.pay[PAYLINE[a]]; res.hits.push(i); }
    }
    if(a===DONG && !dongRows.has(L.o[0])){      // どんぐりは左リールのみ・行ごとに1回
      dongRows.add(L.o[0]); res.coins += CONFIG.pay.dong; res.hits.push(i);
    }
  }
  return res;
}

/* ============================================================
   シミュレーション
   ============================================================ */
function simulate(spins, bet){
  bet = bet || 3;
  let inB=0,out=0,big=0,bna=0,risu=0,kuri=0,dong=0,leaf=0,dia=0,maxChain=0,replay=false;
  for(let i=0;i<spins;i++){
    if(replay) replay=false; else inB += bet;
    const f = draw(bet);
    /* ボーナスは揃えるまでBETを払い続けるので、その分を投入に足す */
    if(f===B7||f===BNA) inB += bet*CONFIG.bonus.aimAvg;
    if(f===B7){ out+=CONFIG.pay.big; big++; }
    else if(f===BNA){ const rt=playRisuTime(); out+=rt.gain; bna++;
      if(rt.chain>=CONFIG.risu.stage3) dia++;
      if(rt.chain>maxChain) maxChain=rt.chain; }
    else if(f===LEAF){ replay=true; leaf++; }
    else if(f===RISU){ out+=CONFIG.pay.risu; risu++; }
    else if(f===KURI){ out+=CONFIG.pay.kuri; kuri++; }
    else if(f===DONG){ out+=CONFIG.pay.dong; dong++; }
  }
  const r = c => c ? '1/'+Math.round(spins/c) : '—';
  return {spins,bet,inB,out,rtp:out/inB*100,big,bna,risu,kuri,dong,leaf,dia,maxChain,
    bigRate:r(big),bnaRate:r(bna),risuRate:r(risu),kuriRate:r(kuri),
    dongRate:r(dong),leafRate:r(leaf),diaRate:r(dia)};
}

/* ============================================================
   BGM（WebAudioで生成。音源ファイルなし）
   ============================================================ */
const BGM = (() => {
  const TRACKS = {
    normal:{ bpm:124, root:60, gain:.05,
      lead:[0,4,7,4, 9,7,4,2, 0,4,7,12, 11,9,7,4],
      bass:[-24,-24,-17,-17, -20,-20,-12,-12] },
    rt:{ bpm:150, root:62, gain:.055,
      lead:[0,4,7,12, 11,9,7,9, 4,7,12,16, 14,12,9,7],
      bass:[-24,-17,-20,-12, -24,-17,-20,-15] },
    /* ボーナス中は行進曲っぽく。実機もボーナスで音源がガラッと変わる */
    bonus:{ bpm:176, root:65, gain:.065,
      lead:[0,0,4,4, 7,7,12,12, 9,9,7,7, 5,5,4,2],
      bass:[-24,-17,-24,-17, -22,-15,-22,-15] },
    /* プレミアム点灯で当てたときだけのボーナス音 */
    premium:{ bpm:152, root:67, gain:.07,
      lead:[0,4,7,12, 16,12,7,4, 2,5,9,14, 17,14,9,5],
      bass:[-24,-24,-20,-20, -22,-22,-17,-17] }
  };
  let ac=null, timer=null, step=0, nextT=0, cur='normal', on=true;
  const mid = n => 440 * Math.pow(2,(n-69)/12);
  function note(freq,t,dur,type,vol){
    const o=ac.createOscillator(), g=ac.createGain();
    o.type=type; o.frequency.value=freq;
    g.gain.setValueAtTime(0,t);
    g.gain.linearRampToValueAtTime(vol,t+0.012);
    g.gain.exponentialRampToValueAtTime(0.0008,t+dur);
    o.connect(g); g.connect(ac.destination);
    o.start(t); o.stop(t+dur+0.02);
  }
  function hat(t,vol){
    const len=900, b=ac.createBuffer(1,len,ac.sampleRate), d=b.getChannelData(0);
    for(let i=0;i<len;i++) d[i]=(Math.random()*2-1)*(1-i/len);
    const s=ac.createBufferSource(), g=ac.createGain();
    s.buffer=b; g.gain.value=vol; s.connect(g); g.connect(ac.destination); s.start(t);
  }
  function schedule(){
    const T=TRACKS[cur], spb=60/T.bpm/2;
    while(nextT < ac.currentTime + 0.12){
      const i=step%16;
      note(mid(T.root+T.lead[i]), nextT, spb*0.9, 'square', T.gain);
      if(i%2===0) note(mid(T.root+T.bass[step%8]), nextT, spb*1.7, 'triangle', T.gain*1.5);
      if(i%4===2) hat(nextT, 0.016);
      nextT += spb; step++;
    }
  }
  function resume(){
    try{
      if(!ac) ac=new (window.AudioContext||window.webkitAudioContext)();
      if(ac.state==='suspended') ac.resume();
      if(!timer){ nextT=ac.currentTime+0.05; timer=setInterval(schedule,25); }
    }catch(e){}
  }
  function stop(){ if(timer){ clearInterval(timer); timer=null; } }
  return {
    toggle(){ on=!on; if(on) resume(); else stop(); return on; },
    set(t){ if(TRACKS[t] && t!==cur){ cur=t; step=0; } },
    kick(){ if(on) resume(); },
    init(v){ on=v; }
  };
})();

let sfxAc=null;
function sfx(freq,dur,type,vol){
  try{
    if(!sfxAc) sfxAc=new (window.AudioContext||window.webkitAudioContext)();
    if(sfxAc.state==='suspended') sfxAc.resume();
    const o=sfxAc.createOscillator(), g=sfxAc.createGain();
    o.type=type||'square'; o.frequency.setValueAtTime(freq,sfxAc.currentTime);
    g.gain.setValueAtTime(vol||.07,sfxAc.currentTime);
    g.gain.exponentialRampToValueAtTime(.0008,sfxAc.currentTime+dur);
    o.connect(g); g.connect(sfxAc.destination);
    o.start(); o.stop(sfxAc.currentTime+dur+0.02);
  }catch(e){}
}

/* 告知音「ガコッ!」——ノイズの打撃音＋低い余韻 */
function gako(){
  try{
    if(!sfxAc) sfxAc=new (window.AudioContext||window.webkitAudioContext)();
    if(sfxAc.state==='suspended') sfxAc.resume();
    const t=sfxAc.currentTime, len=Math.floor(sfxAc.sampleRate*0.09);
    const b=sfxAc.createBuffer(1,len,sfxAc.sampleRate), d=b.getChannelData(0);
    for(let i=0;i<len;i++) d[i]=(Math.random()*2-1)*Math.pow(1-i/len,2.2);
    const s=sfxAc.createBufferSource(), g=sfxAc.createGain(), f=sfxAc.createBiquadFilter();
    f.type='lowpass'; f.frequency.value=1500;
    s.buffer=b; g.gain.value=0.3;
    s.connect(f); f.connect(g); g.connect(sfxAc.destination); s.start(t);
  }catch(e){}
  sfx(150,.13,'square',.11);
  setTimeout(()=>sfx(98,.2,'triangle',.1),45);
}

/* ============================================================
   画面
   ============================================================ */
const $ = id => document.getElementById(id);
const SAVE = 'banasuro.v3';

const G = {
  banana: CONFIG.startBanana, payout: 0, bet: 3,
  spinning:false, locked:false, replay:false,
  flag:null, line:0, chance:false, zenchou:0,
  lose:0,
  /* ボーナスの内部成立を持ち越す。told＝ランプが光って告知済みか */
  held:null, told:false, pat:'normal', gakoNext:false, miss:0,
  reels:[{pos:0},{pos:0},{pos:0}], target:[null,null,null],
  rt:null, bn:null, bgm:true
};
const lineCount = () => CONFIG.bets[G.bet].lines;

/* 成立中のボーナスも保存する。リロードで確定ボーナスが消えたら腹が立つので */
function save(){ try{ localStorage.setItem(SAVE, JSON.stringify({
  banana:G.banana, bgm:G.bgm, bet:G.bet,
  held:G.held, told:G.told, pat:G.pat, miss:G.miss, gakoNext:G.gakoNext
})); }catch(e){} }
function load(){ try{
  const d=JSON.parse(localStorage.getItem(SAVE)||'null');
  if(d){ if(typeof d.banana==='number') G.banana=d.banana;
         if(typeof d.bgm==='boolean') G.bgm=d.bgm;
         if(d.bet===1||d.bet===2||d.bet===3) G.bet=d.bet;
         if(d.held==='BIG'||d.held==='RT'){
           G.held=d.held;
           G.told=!!d.told;
           G.pat=d.pat||'normal';
           G.miss=typeof d.miss==='number'?d.miss:0;
           G.gakoNext=!!d.gakoNext;
         } }
}catch(e){} }

function buildStrips(){
  for(let r=0;r<3;r++){
    let h='';
    for(let k=0;k<3;k++) for(let i=0;i<N;i++) h+=`<div class="sym">${art(STRIPS[r][i])}</div>`;
    $('strip'+r).innerHTML=h;
  }
}
function cellH(){ return document.querySelector('.reel').clientHeight/3; }
function render(){
  const ch=cellH();
  for(let r=0;r<3;r++) $('strip'+r).style.transform=`translateY(${-((G.reels[r].pos+N-1)*ch)}px)`;
}

/* ---- 有効ラインの描画 ---- */
function drawLines(hits){
  const n=lineCount(), W=300, H=216, b=H/6;
  const pts = o => o.map((row,i)=>`${i*W/2},${b*(row*2+1)}`).join(' ');
  let s='';
  for(let i=0;i<5;i++){
    const on=i<n, hit=hits&&hits.includes(i);
    if(!on && !hit) continue;
    s+=`<polyline points="${pts(LINES[i].o)}" fill="none" stroke-linecap="round"
        stroke="${hit?'#ffd451':'rgba(220,60,60,.22)'}"
        stroke-width="${hit?5:1.6}"
        ${hit?'filter="drop-shadow(0 0 7px #ffd451)"':''}/>`;
  }
  $('svgLines').innerHTML=s;
}

function ui(){
  $('credit').textContent=G.banana.toLocaleString('ja-JP');
  $('payout').textContent=G.payout.toLocaleString('ja-JP');
  const canBet = G.replay || G.banana>=G.bet;
  $('bet').disabled=G.spinning||G.locked||!canBet;
  $('bet').innerHTML = G.replay ? 'リプレイ &nbsp;/&nbsp; START'
                                : `BET <b>${G.bet}</b> &nbsp;/&nbsp; START`;
  for(const b of [1,2,3]){
    const el=$('bet'+b);
    el.classList.toggle('on', G.bet===b);
    el.disabled = G.spinning||G.locked||G.replay;
  }
  $('lineInfo').textContent = `有効ライン ${lineCount()}本`;
  for(let i=0;i<3;i++){
    const live=G.spinning&&G.target[i]===null;
    $('stop'+i).disabled=!live;
    $('stop'+i).classList.toggle('live',live);
  }
}
function stage(c){ const l=$('lcd'); l.classList.remove('valley','cave','bonus'); if(c) l.classList.add(c); }
function stagetag(t){ $('stagetag').textContent=t; }

/* ---- 演出 ---- */
function flash(){ const f=$('flash'); f.classList.remove('go'); void f.offsetWidth; f.classList.add('go'); }
function telop(t,small){ const e=$('telop'); e.textContent=t;
  e.className='telop'+(small?' small':''); void e.offsetWidth; e.classList.add('go'); }
function peek(){ const a=$('actorIdle'); a.classList.remove('peek'); void a.offsetWidth; a.classList.add('peek'); }
function cross(){ const a=$('actorCross'); a.classList.remove('go'); void a.offsetWidth; a.classList.add('go'); }
function tsukkomi(){
  const t=$('tsukkomi');
  const w=$('actorIdle'); w.style.opacity='0';
  setTimeout(()=>{ w.style.opacity=''; }, 3400);
  $('tkText').textContent = TSUKKOMI[Math.floor(Math.random()*TSUKKOMI.length)];
  t.classList.remove('go'); void t.offsetWidth; t.classList.add('go');
  sfx(520,.07,'square',.05); setTimeout(()=>sfx(430,.09,'square',.05),110);
}
function mure(){
  const m=$('mure'); m.innerHTML='';
  for(let i=0;i<9;i++){
    const w=document.createElement('div');
    w.innerHTML='<img src="img/risu.png'+AV+'" alt="">';
    const el=w.firstChild;
    el.style.position='absolute';
    el.style.width=el.style.height=(26+Math.random()*22)+'px';
    el.style.top=(4+Math.random()*36)+'%';
    el.style.right='-70px';
    el.style.animation=`cross ${0.9+Math.random()*0.5}s linear ${Math.random()*0.45}s forwards`;
    m.appendChild(el);
  }
  m.classList.add('go');
  setTimeout(()=>{ m.classList.remove('go'); m.innerHTML=''; },1900);
}
function cutin(){ const a=$('actorCutin'); a.classList.remove('go'); void a.offsetWidth; a.classList.add('go'); }

/* ---- 告知ランプ ---- */
const LAMP_PATS = ['moya','moji','rainbow'];
/* 点灯パターン抽選。プレミアムはBIGのときだけ引くので、
   実機と同じく「通常点灯以外ならBIG濃厚」になる */
function pickLampPattern(kind){
  if(kind!=='BIG') return 'normal';
  if(Math.random() >= CONFIG.notice.premium) return 'normal';
  const r=Math.random();
  if(r<0.10) return 'rainbow';     // 最上位
  if(r<0.52) return 'moji';
  return 'moya';
}
function lampOn(pat){
  const l=$('lamp');
  l.className='lamp on'+(pat&&pat!=='normal'?' '+pat:'');
  if(pat==='rainbow'){ [0,170,340,520].forEach((d,i)=>setTimeout(()=>sfx(880+i*220,.18,'sine',.08),d)); }
}
function lampOff(){ $('lamp').className='lamp'; }

function playYokoku(lv){
  if(lv>=1){ peek(); sfx(640,.08); }
  if(lv>=2) setTimeout(()=>{ cross(); sfx(760,.09); },320);
  if(lv>=3) setTimeout(()=>{ mure(); sfx(880,.12); },620);
  if(lv>=4) setTimeout(()=>{ flash(); cutin(); telop('激アツ'); sfx(1100,.22,'sawtooth',.08); },900);
  if(lv>=5) setTimeout(()=>{ flash(); telop('次回、ダイヤモンドバナナ',true); sfx(1320,.3,'sine',.08); },1900);
}
function pickYokoku(f){
  const r=Math.random(), z=G.zenchou>0 ? 1.8 : 1;   // 前兆中は予告が強くなる
  if(f===B7)   return r<0.32 ? 5 : 4;
  if(f===BNA)  return r<0.5 ? 4 : 3;
  if(f===KURI) return r<0.35*z ? 2 : 1;
  if(f===RISU) return r<0.12*z ? 1 : 0;
  if(f===DONG) return r<0.2*z ? 1 : 0;
  if(f===LEAF) return 0;
  if(r<CONFIG.gase.lv2*z) return 2;
  if(r<(CONFIG.gase.lv2+CONFIG.gase.lv1)*z) return 1;
  return 0;
}
function rainBanana(n){
  const box=$('rain');
  for(let i=0;i<n;i++){
    const w=document.createElement('div');
    w.innerHTML='<img src="img/banana.png'+AV+'" alt="">';
    const el=w.firstChild;
    el.style.left=(Math.random()*95)+'vw';
    el.style.animationDuration=(1.5+Math.random()*1.7)+'s';
    el.style.animationDelay=(Math.random()*0.9)+'s';
    const s=24+Math.random()*26; el.style.width=el.style.height=s+'px';
    box.appendChild(el); setTimeout(()=>el.remove(),4400);
  }
}
function playBonusMovie(){
  const v=$('bonusVid');
  try{ v.currentTime=0; v.classList.add('show');
       const p=v.play(); if(p&&p.catch) p.catch(()=>{}); }catch(e){}
  setTimeout(()=>{ v.classList.remove('show'); try{ v.pause(); }catch(e){} }, 5000);
}

/* ============================================================
   リール制御
   ============================================================ */
/* 成立役を、狙ったラインのその行に引き込む */
function pullStop(r, want, row){
  const cur=Math.ceil(G.reels[r].pos);
  for(let s=0;s<N;s++){
    const p=mod(cur+s,N);
    if(win3(r,p)[row]===want) return p;
  }
  return mod(cur,N);
}
/* ハズレ：入賞は絶対に作らない。テンパイも原則作らない
   （チャンス目のときだけ、逆にテンパイする位置を選ぶ）              */
function loseStop(r, wantTenpai){
  const cur=Math.ceil(G.reels[r].pos);
  const n=lineCount();
  let best=null;
  for(let s=0;s<N;s++){
    const p=mod(cur+s,N);
    const W=win3(r,p);
    let bad=0, dead=false;
    if(r===0){                                   // 左のどんぐりは払い出しになる
      for(let i=0;i<n;i++) if(W[LINES[i].o[0]]===DONG){ dead=true; break; }
    }
    if(!dead) for(let i=0;i<n;i++){
      const L=LINES[i];
      const known=[];
      for(let j=0;j<3;j++){
        if(j===r) known.push(W[L.o[j]]);
        else if(G.target[j]!==null) known.push(win3(j,G.target[j])[L.o[j]]);
      }
      if(known.length>=2 && known.every(x=>x===known[0])){
        if(known.length===3){ dead=true; break; }  // 入賞は不可
        bad += L.w;                                // 目につくラインほど重く避ける
      }
    }
    if(dead) continue;
    if(!wantTenpai && bad===0) return p;           // 滑りが最小の無難な位置
    const score = (wantTenpai ? -bad : bad)*64 + s;
    if(!best || score<best.score) best={score,p};
  }
  return best ? best.p : mod(cur,N);
}
/* 目押し用。狙ったコマから window コマ以内にあれば引き込む。
   届かなければ引き込めない＝取りこぼし。実機の4コマ滑りと同じ考え方。
   どのラインで揃えてもよく、すでに止まったリールと矛盾しない位置を選ぶ。 */
function aimStop(r, want, window){
  const cur=Math.ceil(G.reels[r].pos), n=lineCount();
  for(let s=0;s<=window;s++){
    const p=mod(cur+s,N), W=win3(r,p);
    for(let i=0;i<n;i++){
      const L=LINES[i];
      if(W[L.o[r]]!==want) continue;
      let ok=true;
      for(let j=0;j<3;j++){
        if(j===r||G.target[j]===null) continue;
        if(win3(j,G.target[j])[L.o[j]]!==want){ ok=false; break; }
      }
      if(ok) return p;
    }
  }
  return mod(cur,N);
}
const aimWindow = () => Math.min(N, CONFIG.notice.pull + G.miss*CONFIG.notice.relief);

function stopReel(r){
  if(!G.spinning||G.target[r]!==null) return;
  const row = LINES[G.line].o[r];
  let p;
  if(G.held && G.told)    p = aimStop(r, G.flag, aimWindow());   // 7を狙うゲーム
  else if(G.held)         p = loseStop(r, false);                // 後告知待ち＝まだ揃えない
  else if(G.flag===DONG)  p = (r===0) ? pullStop(r, DONG, row) : loseStop(r, false);
  else if(G.flag)         p = pullStop(r, G.flag, row);
  else                    p = loseStop(r, G.chance);
  G.target[r]=p;
  sfx(300+r*70,.06,'square',.05);
  ui();
}

/* ============================================================
   ゲーム進行
   ============================================================ */
function start(){
  if(G.spinning||G.locked) return;
  BGM.kick();
  if(G.replay){ G.replay=false; }
  else if(G.held && G.banana<G.bet){ /* 消化中に尽きたら貸してやる */ }
  else { if(G.banana<G.bet) return; G.banana-=G.bet; }
  G.payout=0; save();

  if(G.held){
    /* 内部成立を持ち越し中。揃うまでボーナス図柄だけを狙う */
    G.flag = G.held==='BIG' ? B7 : BNA;
  }else{
    G.flag=draw(G.bet);
    if(G.flag===B7 || G.flag===BNA){
      G.held = G.flag===B7 ? 'BIG' : 'RT';
      G.pat  = pickLampPattern(G.held);
      G.miss = 0;
      if(Math.random() < CONFIG.notice.saki){
        /* 先告知（25%）。レバーON／リール回転／停止ボタン有効時のどれかで光る */
        G.told=true; G.gakoNext=false;
        const when=[0,380,860][Math.floor(Math.random()*3)];
        setTimeout(()=>{ if(G.held) lampOn(G.pat); }, when);
      }else{
        /* 後告知（75%）。第3停止を離した瞬間まで光らない */
        G.told=false;
        G.gakoNext = Math.random() < CONFIG.notice.gako;
      }
    }
  }
  G.line=Math.floor(Math.random()*lineCount());
  G.chance = !G.flag && Math.random()<CONFIG.chanceme;
  if(G.zenchou>0) G.zenchou--;
  G.spinning=true; G.target=[null,null,null];
  $('reels').classList.remove('win');
  drawLines(null);
  sfx(420,.07,'square',.05);
  ui();
  /* ランプが光っているゲームは予告を出さない（もう確定しているので無意味）*/
  if(!(G.held && G.told)) playYokoku(pickYokoku(G.flag));
}

function finish(){
  G.spinning=false;
  const stops=[0,1,2].map(r=>Math.round(G.reels[r].pos));
  const res=evalStops(stops, lineCount());
  drawLines(res.hits.length?res.hits:null);

  /* ボーナス図柄が揃った＝消化開始 */
  if(res.bonus){
    G.lose=0;
    enterBonus(res.bonus);
    ui();
    return;
  }

  /* 後告知：第3停止を離した瞬間にペカる */
  if(G.held && !G.told){
    G.lose=0; G.told=true;
    lampOn(G.pat);
    if(G.gakoNext) gako();
    [0,140,280].forEach((d,i)=>setTimeout(()=>sfx(1046+i*130,.12,'square',.07),d));
    setTimeout(()=>telop(G.held==='BIG'?'赤7を狙え':'BNAを狙え',true),420);
  }
  /* 告知済みなのに揃わなかった＝取りこぼし。次は引き込みが広がる */
  else if(G.held && G.told){
    G.lose=0; G.miss++;
    telop('取りこぼし',true); sfx(360,.14,'triangle',.06);
  }
  else if(res.coins>0 || res.replay){
    G.lose=0;
    if(res.coins>0){ G.payout=res.coins; G.banana+=res.coins; save(); }
    if(res.replay) G.replay=true;
    const t=[res.coins>0?`${res.coins}本`:'', res.replay?'リプレイ':''].filter(Boolean).join(' / ');
    telop(t,true); sfx(res.replay?700:850,.12);
  } else {
    G.lose++;
    if(G.chance){ G.zenchou=CONFIG.zenchouGames; telop('チャンス目',true); sfx(980,.2,'sawtooth',.07); }
    else if(G.lose%CONFIG.tsukkomiEvery===0) tsukkomi();
  }

  /* 小役と同時に成立していた分はここで払っておく */
  if(G.held && res.coins>0){ G.payout=res.coins; G.banana+=res.coins; save(); }
  ui(); checkEmpty();
}

/* 揃えた瞬間。ここから先は確定でボーナスタイム */
function enterBonus(kind){
  const prem = G.pat && G.pat!=='normal';
  G.held=null; G.told=false; G.gakoNext=false; G.miss=0;
  G.locked=true;
  $('reels').classList.add('win');
  flash();
  [0,120,240,380].forEach((d,i)=>setTimeout(()=>sfx(784+i*170,.16,'square',.08),d));
  if(kind==='BIG'){
    setTimeout(()=>{ lampOff(); startBonusTime(prem); }, 760);
  }else{
    telop('リスタイム');
    setTimeout(()=>{ lampOff(); startRisuTime(); }, 900);
  }
}
function checkEmpty(){ if(G.banana<1&&!G.rt&&!G.bn&&!G.locked&&!G.replay&&!G.held) $('emptyView').classList.add('show'); }

/* ---- ボーナスタイム（連打で枚数を取りきる）---- */
function startBonusTime(prem){
  G.bn={got:0, max:CONFIG.bonus.big, prem:!!prem, idle:null};
  G.locked=true;
  stage('bonus'); BGM.set(prem?'premium':'bonus');
  playBonusMovie();
  $('bnHead').textContent = prem ? 'プレミアムバナナ' : 'ビッグバナナ';
  $('bnMax').textContent  = G.bn.max;
  $('bnBtn').disabled=false;
  paintBN('');
  $('bonusView').classList.add('show');
  armBN();
}
function paintBN(hit){
  const b=G.bn; if(!b) return;
  $('bnGot').textContent=b.got;
  $('bnBar').style.width=(b.got/b.max*100)+'%';
  $('bnHit').textContent=hit;
}
/* 放置しても詰まらないように、しばらく触らなければ自動で進む */
function armBN(){
  const b=G.bn; if(!b) return;
  clearTimeout(b.idle);
  b.idle=setTimeout(bnPush, CONFIG.bonus.autoIdle);
}
function bnPush(){
  const b=G.bn; if(!b || b.got>=b.max) return;
  const P=CONFIG.bonus.push;
  let pay=P[Math.floor(Math.random()*P.length)];
  if(b.got+pay>b.max) pay=b.max-b.got;
  b.got+=pay; G.banana+=pay; G.payout+=pay; save(); ui();
  paintBN('+'+pay+'本');
  sfx(880+Math.random()*300,.09,'square',.07);
  if(pay>=30){ flash(); rainBanana(10); sfx(1320,.2,'sine',.08); }
  else rainBanana(3);
  if(b.got>=b.max){ clearTimeout(b.idle); $('bnBtn').disabled=true; setTimeout(endBonusTime,560); }
  else armBN();
}
function endBonusTime(){
  const b=G.bn; if(!b) return;
  clearTimeout(b.idle);
  rainBanana(40);
  [0,180,340,520].forEach((d,i)=>setTimeout(()=>sfx(660+i*160,.2,'square',.07),d));
  $('bnHit').textContent='ボーナス終了';
  setTimeout(()=>{
    $('bonusView').classList.remove('show');
    $('bnBtn').disabled=false;
    G.bn=null; G.locked=false;
    stage(null); BGM.set('normal');
    $('reels').classList.remove('win');
    ui(); checkEmpty();
  },1400);
}

/* ---- リスタイム ---- */
function stageName(c){
  if(c>=CONFIG.risu.stage3) return 'ダイヤモンドの洞くつ';
  if(c>=CONFIG.risu.stage2) return 'キノコの谷';
  return '入口の森';
}
function startRisuTime(){ G.rt={chain:1}; G.locked=true; BGM.set('rt'); $('lcd').classList.add('rtfast');
  $('rtView').classList.add('show'); paintRT(''); }
function paintRT(got){
  const c=G.rt.chain;
  $('rtStage').textContent=stageName(c);
  $('rtHead').textContent=`リスタイム  ${c}連チャン`;
  $('rtGet').textContent=got;
  stagetag(stageName(c));
  stage(c>=CONFIG.risu.stage3?'cave':(c>=CONFIG.risu.stage2?'valley':null));
}
function rtRound(){
  G.banana+=CONFIG.pay.risuRound; G.payout+=CONFIG.pay.risuRound; save(); ui();
  sfx(900,.12);
  if(G.rt.chain>=CONFIG.risu.stage3){
    paintRT(`🍌${CONFIG.pay.risuRound}本`);
    setTimeout(()=>{ $('rtView').classList.remove('show'); $('diaView').classList.add('show');
      BGM.set('bonus'); [0,150,300,500].forEach((d,i)=>setTimeout(()=>sfx(780+i*180,.25,'sine',.08),d)); },650);
    return;
  }
  if(Math.random()<CONFIG.risu.keep){ G.rt.chain++; paintRT(`🍌${CONFIG.pay.risuRound}本 ／ 継続！`); sfx(1050,.16); }
  else { paintRT(`🍌${CONFIG.pay.risuRound}本`); setTimeout(endRT,800); }
}
function endRT(){
  G.rt=null; G.locked=false; BGM.set('normal'); $('lcd').classList.remove('rtfast');
  $('rtView').classList.remove('show'); $('diaView').classList.remove('show');
  stage(null); stagetag('入口の森'); ui(); checkEmpty();
}

/* ---- ループ ---- */
let last=performance.now();
function loop(now){
  const dt=Math.min((now-last)/1000,.05); last=now;
  let moving=false;
  for(let r=0;r<3;r++){
    if(!G.spinning&&G.target[r]===null) continue;
    const t=G.target[r];
    if(t===null){ G.reels[r].pos=mod(G.reels[r].pos+CONFIG.reelSpeed*dt,N); moving=true; }
    else{
      const d=mod(t-G.reels[r].pos,N);
      if(d>0.001&&d<N-0.15){ G.reels[r].pos=mod(G.reels[r].pos+Math.min(d,CONFIG.reelSpeed*dt*0.55)+0.02,N); moving=true; }
      else if(G.reels[r].pos!==t){ G.reels[r].pos=t; moving=true; }
    }
  }
  if(moving) render();
  if(G.spinning&&G.target.every(v=>v!==null)&&[0,1,2].every(r=>G.reels[r].pos===G.target[r])) finish();
  requestAnimationFrame(loop);
}

/* ---- 配当表 ---- */
function buildPayTable(){
  const rows=[
    [art(B7),   '赤7',                    `ビッグバナナ 🍌${CONFIG.pay.big}本`],
    [art(BNA),  'BNA（BAR）',             'リスタイム突入'],
    [art(RISU), 'リス（ベル）',           `🍌${CONFIG.pay.risu}本`],
    [art(KURI), '栗（スイカ）',           `🍌${CONFIG.pay.kuri}本`],
    [art(DONG), 'どんぐり（チェリー）',   `左リールのみ 🍌${CONFIG.pay.dong}本`],
    [art(LEAF), 'バナナの葉（リプレイ）', '再遊技'],
    [art(KAWA), 'バナナ（ブランク）',     'ハズレ'],
    [`<img src="img/dia.png${AV}" alt="">`,
      `ダイヤモンドバナナ（${CONFIG.risu.stage3}連チャン）`,
      `🍌${CONFIG.pay.diamond.toLocaleString('ja-JP')}本`]
  ];
  $('payTable').innerHTML=rows.map(([a,n,p])=>`<tr><td>${a}</td><td>${n}</td><td>${p}</td></tr>`).join('');
}

/* ---- 初期化 ---- */
load(); buildStrips(); buildPayTable();
BGM.init(G.bgm);
$('bgmBtn').textContent = G.bgm ? 'BGM ON' : 'BGM OFF';
G.reels.forEach(r=>r.pos=Math.floor(Math.random()*N));
render(); drawLines(null); ui(); requestAnimationFrame(loop); checkEmpty();
/* 告知済みのボーナスを持ち越していたら、ランプを点けたまま再開する */
if(G.held && G.told){ lampOn(G.pat); telop(G.held==='BIG'?'赤7を狙え':'BNAを狙え',true); }

$('bet').addEventListener('click', start);
for(const b of [1,2,3]) $('bet'+b).addEventListener('click',()=>{
  if(G.spinning||G.locked||G.replay) return;
  G.bet=b; save(); drawLines(null); ui(); sfx(560+b*60,.06,'square',.05);
});
for(let i=0;i<3;i++) $('stop'+i).addEventListener('click',()=>stopReel(i));
$('bnBtn').addEventListener('click', bnPush);
$('rtBtn').addEventListener('click', rtRound);
$('diaBtn').addEventListener('click',()=>{
  G.banana+=CONFIG.pay.diamond; G.payout+=CONFIG.pay.diamond; save();
  rainBanana(55); endRT();
});
$('resetBtn').addEventListener('click',()=>{
  G.banana=CONFIG.startBanana; G.payout=0; save(); ui();
  $('emptyView').classList.remove('show');
});
$('bgmBtn').addEventListener('click',()=>{
  G.bgm = BGM.toggle();
  $('bgmBtn').textContent = G.bgm ? 'BGM ON' : 'BGM OFF';
  save();
});
$('openHelp').addEventListener('click',()=>$('helpView').classList.add('show'));
$('openDebug').addEventListener('click',()=>$('debugView').classList.add('show'));
document.querySelectorAll('[data-close]').forEach(b=>
  b.addEventListener('click',()=>b.closest('.ov').classList.remove('show')));
document.querySelectorAll('[data-sim]').forEach(b=>
  b.addEventListener('click',()=>{
    const n=+b.dataset.sim;
    $('simOut').textContent=`${n.toLocaleString('ja-JP')}回 計算中…`;
    setTimeout(()=>{
      const out=[1,2,3].map(bet=>{
        const s=simulate(n,bet);
        return `BET${bet}枚（${CONFIG.bets[bet].lines}ライン）  払い出し率 ${s.rtp.toFixed(1)}%`;
      }).join('\n');
      const s=simulate(n,3);
      $('simOut').textContent=
`${n.toLocaleString('ja-JP')}回まわした結果

${out}

── 3枚掛けの内訳 ──
赤7          ${s.bigRate}
BNA          ${s.bnaRate}
リス         ${s.risuRate}
栗           ${s.kuriRate}
どんぐり     ${s.dongRate}
リプレイ     ${s.leafRate}
ダイヤモンド ${s.diaRate}
最高連チャン ${s.maxChain}連`;
    },30);
  }));
$('addB').addEventListener('click',()=>{ G.banana+=500; save(); ui(); $('emptyView').classList.remove('show'); });
$('clearSave').addEventListener('click',()=>{
  try{ localStorage.removeItem(SAVE); }catch(e){}
  G.banana=CONFIG.startBanana; save(); ui(); $('simOut').textContent='保存データを消しました';
});
$('actorIdle').addEventListener('animationend',e=>{ if(e.target.classList.contains('peek')) e.target.classList.remove('peek'); });
$('actorCross').addEventListener('animationend',e=>e.target.classList.remove('go'));
window.addEventListener('resize', render);
