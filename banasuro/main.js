/* ============================================================
   バナスロ main.js
   数値はすべて CONFIG に集約。ここだけ触れば調整できる。
   図柄構成は一般的なAタイプに合わせた7種：
     バナナ7（赤7）/ BNA（BAR）/ リス（ベル）/ 栗（スイカ）
     どんぐり（チェリー・左リールのみ）/ バナナの葉（リプレイ）/ バナナの皮（ブランク）

   【払い出し率】300万回シミュレーションで約113%（目標の約114%どおり）。
   odds は抽選順（7→BNA→リプレイ→リス→栗→どんぐり）の条件付き確率なので、
   実測の出現率は表記より少しゆるくなる。調整したらデバッグ画面で測り直すこと。
   ============================================================ */
const CONFIG = {
  startBanana: 500,
  bet: 3,
  odds: { big: 280, bna: 400, leaf: 7.3, risu: 9, kuri: 50, dong: 35 },
  pay:  { big: 300, risuRound: 100, risu: 9, kuri: 10, dong: 3, diamond: 1000 },
  risu: { keep: 0.50, stage2: 2, stage3: 4 },
  gase: { lv1: 0.16, lv2: 0.045, lv3: 0.012 },
  tsukkomiEvery: 8,
  reelSpeed: 18,
  revealWait: 3500
};

/* ---- 図柄 ---- */
const B7='B7', BNA='BNA', RISU='RISU', KURI='KURI', DONG='DONG', LEAF='LEAF', KAWA='KAWA';
const SYMBOLS = {
  [B7]:  {name:'赤7',       img:'b7'},
  [BNA]: {name:'BNA',        img:'bna'},
  [RISU]:{name:'リス',       img:'risu'},
  [KURI]:{name:'栗',         img:'kuri'},
  [DONG]:{name:'どんぐり',   img:'dong'},
  [LEAF]:{name:'バナナの葉', img:'leaf'},
  [KAWA]:{name:'バナナの皮', img:'kawa'}
};
const art = k => `<img src="img/${SYMBOLS[k].img}.png" alt="">`;

/* 21コマ×3リール */
const STRIPS = [
  [KAWA,LEAF,RISU,KURI,KAWA,LEAF,RISU,DONG,KAWA,LEAF,RISU,B7,KAWA,LEAF,RISU,KURI,KAWA,LEAF,RISU,BNA,KAWA],
  [LEAF,RISU,KAWA,KURI,LEAF,RISU,KAWA,B7,LEAF,RISU,KAWA,DONG,LEAF,RISU,KAWA,BNA,LEAF,RISU,KAWA,KURI,LEAF],
  [RISU,KAWA,LEAF,DONG,RISU,KAWA,LEAF,KURI,RISU,KAWA,LEAF,B7,RISU,KAWA,LEAF,KURI,RISU,KAWA,LEAF,BNA,RISU]
];
const N = STRIPS[0].length;

const TSUKKOMI = [
  '自分の顔見てから出直してこい',
  'その引きで勝てると思てるん？',
  'いま皮しか出てへんけど、気づいてる？',
  'おれでも押せるで、そのボタン',
  '才能ないわ。愛嬌はあるけど',
  'そろそろ帰ったら？ バナナ減るだけやで',
  'うわ、また皮や。才能か？',
  '念じてみ。たぶん意味ないけど'
];

/* ============================================================
   抽選・配当
   ============================================================ */
function draw(){
  const h = x => Math.random() < 1/x;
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
function simulate(spins){
  let inB=0,out=0,big=0,bna=0,risu=0,kuri=0,dong=0,leaf=0,dia=0,maxChain=0,replay=false;
  for(let i=0;i<spins;i++){
    if(replay) replay=false; else inB += CONFIG.bet;
    const f = draw();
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
  return {spins,inB,out,rtp:out/inB*100,big,bna,risu,kuri,dong,leaf,dia,maxChain,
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
    bonus:{ bpm:168, root:65, gain:.06,
      lead:[0,7,12,16, 19,16,12,7, 2,9,14,17, 21,17,14,9],
      bass:[-24,-24,-19,-19, -22,-22,-17,-17] }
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

/* ---- 効果音 ---- */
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

/* ============================================================
   画面
   ============================================================ */
const $ = id => document.getElementById(id);
const SAVE = 'banasuro.v2';
const mod = (a,b) => ((a%b)+b)%b;

const G = {
  banana: CONFIG.startBanana, payout: 0,
  spinning:false, locked:false, replay:false,
  flag:null, lose:0, pending:null, revealTimer:null,
  reels:[{pos:0},{pos:0},{pos:0}], target:[null,null,null],
  rt:null, bgm:true
};

function save(){ try{ localStorage.setItem(SAVE, JSON.stringify({banana:G.banana,bgm:G.bgm})); }catch(e){} }
function load(){ try{
  const d=JSON.parse(localStorage.getItem(SAVE)||'null');
  if(d){ if(typeof d.banana==='number') G.banana=d.banana;
         if(typeof d.bgm==='boolean') G.bgm=d.bgm; }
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
function ui(){
  $('credit').textContent=G.banana.toLocaleString('ja-JP');
  $('payout').textContent=G.payout.toLocaleString('ja-JP');
  $('bet').disabled=G.spinning||G.locked||(G.banana<CONFIG.bet && !G.replay);
  $('bet').innerHTML = G.replay ? 'リプレイ &nbsp;/&nbsp; START' : 'BET <b>3</b> &nbsp;/&nbsp; START';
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
function mure(){
  const m=$('mure'); m.innerHTML='';
  for(let i=0;i<9;i++){
    const w=document.createElement('div');
    w.innerHTML='<img src="img/risu.png" alt="">';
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
function tsukkomi(){
  const t=$('tsukkomi');
  const w=$('actorIdle'); w.style.opacity='0';          // 歩いてるリスは一旦隠す
  setTimeout(()=>{ w.style.opacity=''; }, 3400);
  $('tkText').textContent = TSUKKOMI[Math.floor(Math.random()*TSUKKOMI.length)];
  t.classList.remove('go'); void t.offsetWidth; t.classList.add('go');
  sfx(520,.07,'square',.05); setTimeout(()=>sfx(430,.09,'square',.05),110);
}

function playYokoku(lv){
  if(lv>=1){ peek(); sfx(640,.08); }
  if(lv>=2) setTimeout(()=>{ cross(); sfx(760,.09); },320);
  if(lv>=3) setTimeout(()=>{ mure(); sfx(880,.12); },620);
  if(lv>=4) setTimeout(()=>{ flash(); cutin(); telop('激アツ'); sfx(1100,.22,'sawtooth',.08); },900);
  if(lv>=5) setTimeout(()=>{ flash(); telop('次回、ダイヤモンドバナナ',true); sfx(1320,.3,'sine',.08); },1900);
}
function pickYokoku(f){
  const r=Math.random();
  if(f===B7)   return r<0.32 ? 5 : 4;
  if(f===BNA)  return r<0.5 ? 4 : 3;
  if(f===KURI) return r<0.35 ? 2 : 1;
  if(f===RISU) return r<0.12 ? 1 : 0;
  if(f===DONG) return r<0.2 ? 1 : 0;
  if(f===LEAF) return 0;
  if(r<CONFIG.gase.lv3) return 3;
  if(r<CONFIG.gase.lv3+CONFIG.gase.lv2) return 2;
  if(r<CONFIG.gase.lv3+CONFIG.gase.lv2+CONFIG.gase.lv1) return 1;
  return 0;
}
function playBonusMovie(){
  const v=$('bonusVid');
  try{
    v.currentTime=0; v.classList.add('show');
    const p=v.play(); if(p&&p.catch) p.catch(()=>{});
  }catch(e){}
  setTimeout(()=>{ v.classList.remove('show'); try{ v.pause(); }catch(e){} }, 5000);
}
function rainBanana(n){
  const box=$('rain');
  for(let i=0;i<n;i++){
    const w=document.createElement('div');
    w.innerHTML='<img src="img/banana.png" alt="">';
    const el=w.firstChild;
    el.style.left=(Math.random()*95)+'vw';
    el.style.animationDuration=(1.5+Math.random()*1.7)+'s';
    el.style.animationDelay=(Math.random()*0.9)+'s';
    const s=24+Math.random()*26; el.style.width=el.style.height=s+'px';
    box.appendChild(el); setTimeout(()=>el.remove(),4400);
  }
}

/* ---- ゲーム進行 ---- */
function start(){
  if(G.spinning||G.locked) return;
  BGM.kick();
  if(G.replay){ G.replay=false; }
  else { if(G.banana<CONFIG.bet) return; G.banana-=CONFIG.bet; }
  G.payout=0; save();
  G.flag=draw(); G.spinning=true; G.target=[null,null,null];
  $('reels').classList.remove('win');
  sfx(420,.07,'square',.05);
  ui();
  playYokoku(pickYokoku(G.flag));
}
function pickLoseSymbol(r){
  const pool=[KAWA,KAWA,KAWA,LEAF,RISU,KURI,BNA,B7];
  const placed=G.target.map((p,i)=>p===null?null:STRIPS[i][p]).filter(Boolean);
  const isLast=G.target.filter(v=>v===null).length===1;
  const forbid=(isLast&&placed.length===2&&placed[0]===placed[1])?placed[0]:null;
  for(let i=0;i<40;i++){
    const s=pool[Math.floor(Math.random()*pool.length)];
    if(s===forbid) continue;
    if(r===0&&s===DONG) continue;
    if(!STRIPS[r].includes(s)) continue;
    return s;
  }
  return forbid===KAWA?LEAF:KAWA;
}
function stopReel(r){
  if(!G.spinning||G.target[r]!==null) return;
  let want;
  if(G.flag===DONG) want = (r===0) ? DONG : pickLoseSymbol(r);
  else want = G.flag || pickLoseSymbol(r);
  const cur=Math.ceil(G.reels[r].pos);
  let p=null;
  for(let s=0;s<N;s++){ const q=mod(cur+s,N); if(STRIPS[r][q]===want){ p=q; break; } }
  if(p===null) p=mod(cur,N);
  G.target[r]=p;
  sfx(300+r*70,.06,'square',.05);
  ui();
}
function finish(){
  G.spinning=false;
  const line=[0,1,2].map(r=>STRIPS[r][Math.round(G.reels[r].pos)]);
  const same=(line[0]===line[1]&&line[1]===line[2])?line[0]:null;

  if(same===B7||same===BNA){
    G.lose=0; G.locked=true; G.pending=same;
    $('reels').classList.add('win');
    $('push').classList.add('show');
    sfx(900,.3,'sawtooth',.08);
    G.revealTimer=setTimeout(reveal,CONFIG.revealWait);
  } else if(same===LEAF){
    G.lose=0; G.replay=true; telop('リプレイ',true); sfx(700,.12);
  } else if(same===RISU){
    G.lose=0; G.payout=CONFIG.pay.risu; G.banana+=CONFIG.pay.risu; save();
    telop(`リス ${CONFIG.pay.risu}本`,true); sfx(820,.1);
  } else if(same===KURI){
    G.lose=0; G.payout=CONFIG.pay.kuri; G.banana+=CONFIG.pay.kuri; save();
    telop(`栗 ${CONFIG.pay.kuri}本`,true); sfx(880,.14);
  } else if(line[0]===DONG){
    G.lose=0; G.payout=CONFIG.pay.dong; G.banana+=CONFIG.pay.dong; save();
    telop(`どんぐり ${CONFIG.pay.dong}本`,true); sfx(760,.1);
  } else {
    G.lose++;
    if(G.lose%CONFIG.tsukkomiEvery===0) tsukkomi();
  }
  ui(); checkEmpty();
}
function reveal(){
  if(!G.pending) return;
  clearTimeout(G.revealTimer);
  $('push').classList.remove('show');
  const kind=G.pending; G.pending=null;
  flash();
  if(kind===B7){
    stage('bonus'); BGM.set('bonus');
    playBonusMovie();
    telop('ビッグバナナ');
    G.payout=CONFIG.pay.big; G.banana+=CONFIG.pay.big; save();
    rainBanana(42);
    [0,180,340,520].forEach((d,i)=>setTimeout(()=>sfx(660+i*160,.2,'square',.07),d));
    setTimeout(()=>{ stage(null); BGM.set('normal'); G.locked=false; ui(); checkEmpty(); },5200);
  } else {
    telop('リスタイム');
    setTimeout(startRisuTime,900);
  }
  ui();
}
function checkEmpty(){ if(G.banana<CONFIG.bet&&!G.rt&&!G.locked&&!G.replay) $('emptyView').classList.add('show'); }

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
    [art(B7),   '赤7',                     `ビッグバナナ 🍌${CONFIG.pay.big}本`],
    [art(BNA),  'BNA（BAR）',              'リスタイム突入'],
    [art(RISU), 'リス（ベル）',            `🍌${CONFIG.pay.risu}本`],
    [art(KURI), '栗（スイカ）',            `🍌${CONFIG.pay.kuri}本`],
    [art(DONG), 'どんぐり（チェリー）',    `左リールのみ 🍌${CONFIG.pay.dong}本`],
    [art(LEAF), 'バナナの葉（リプレイ）',  '再遊技'],
    [art(KAWA), 'バナナの皮（ブランク）',  'ハズレ'],
    ['<img src="img/dia.png" alt="">',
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
render(); ui(); requestAnimationFrame(loop); checkEmpty();

$('bet').addEventListener('click', start);
for(let i=0;i<3;i++) $('stop'+i).addEventListener('click',()=>stopReel(i));
$('push').addEventListener('click', reveal);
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
      const s=simulate(n);
      $('simOut').textContent=
`回数        ${s.spins.toLocaleString('ja-JP')}回
投入        🍌${s.inB.toLocaleString('ja-JP')}本
払い出し    🍌${s.out.toLocaleString('ja-JP')}本
払い出し率  ${s.rtp.toFixed(1)}%

バナナ7      ${s.bigRate}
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
