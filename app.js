(()=>{ 'use strict';
/* ═══════════ утилиты ═══════════ */
const $=id=>document.getElementById(id);
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
const debounce=(fn,ms)=>{let t;return(...a)=>{clearTimeout(t);t=setTimeout(()=>fn(...a),ms)}};
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;

function toast(msg,type='info',action){
  const box=$('toasts');
  while(box.children.length>=4)box.firstChild.remove();
  const t=document.createElement('div');t.className='toast '+type;
  const ic=type==='ok'?'i-check':type==='err'?'i-warn':'i-info';
  t.innerHTML=`<svg class="ic"><use href="#${ic}"/></svg><span>${esc(msg)}</span>`;
  if(action){const b=document.createElement('button');b.className='act';b.textContent=action.label;
    b.onclick=()=>{action.fn();kill()};t.appendChild(b);}
  box.appendChild(t);
  const kill=()=>{if(!t.parentNode)return;t.classList.add('out');setTimeout(()=>t.remove(),220)};
  setTimeout(kill,action?5200:2800);
}

/* ═══════════ состояние ═══════════ */
const S={img:null,imgName:'',imgW:0,imgH:0,frames:[],anims:[],activeAnim:'all',sel:new Set(),
  tool:'select',zoom:1,panX:0,panY:0,slice:{cw:16,ch:16,mx:0,my:0,sx:0,sy:0},
  showGrid:false,showLabels:true,showChecker:true,snap:true,q:''};
const PV={idx:0,t:0,dir:1,playing:true,scale:6,bg:'checker',color:'#29366f',onion:false};
let idc=0; const nid=()=>++idc;
let hist=[],hi=-1,lastLabel='',lastTime=0;
let vpDirty=true,pvDirty=true,seqCache=null,gesture=null,space=false,hoverId=0,flash=null,va=null,lastTs=performance.now();
const ptrs=new Map();

const view=$('view'),pv=$('pv'),stage=$('stage');
const vctx=view.getContext('2d'),pctx=pv.getContext('2d');
const dprOf=()=>Math.min(window.devicePixelRatio||1,2);
const tile=(()=>{const c=document.createElement('canvas');c.width=c.height=16;const g=c.getContext('2d');
  g.fillStyle='#12152a';g.fillRect(0,0,16,16);g.fillStyle='#1a1f3c';g.fillRect(0,0,8,8);g.fillRect(8,8,8,8);return c})();
const vCheck=vctx.createPattern(tile,'repeat'),pCheck=pctx.createPattern(tile,'repeat');

function sizeCanvas(cv){const r=cv.parentElement.getBoundingClientRect();const d=dprOf();
  const w=Math.max(1,Math.round(r.width)),h=Math.max(1,Math.round(r.height));
  if(cv.width!==Math.round(w*d)||cv.height!==Math.round(h*d)){cv.width=Math.round(w*d);cv.height=Math.round(h*d);}
  cv._w=w;cv._h=h;}
new ResizeObserver(()=>{sizeCanvas(view);vpDirty=true}).observe(stage);
new ResizeObserver(()=>{sizeCanvas(pv);pvDirty=true}).observe(pv.parentElement);

/* ═══════════ история ═══════════ */
const snap=()=>JSON.stringify({frames:S.frames,anims:S.anims,activeAnim:S.activeAnim});
function commit(label){
  const now=performance.now();
  if(label&&label===lastLabel&&now-lastTime<900&&hi>=0){hist[hi]=snap();}
  else{hist=hist.slice(0,hi+1);hist.push(snap());if(hist.length>100)hist.shift();hi=hist.length-1;}
  lastLabel=label||'';lastTime=now;updateUndoBtns();
}
function resetHistory(){hist=[snap()];hi=0;lastLabel='';updateUndoBtns();}
function restore(s){const d=JSON.parse(s);S.frames=d.frames;S.anims=d.anims;S.activeAnim=d.activeAnim;
  S.sel=new Set([...S.sel].filter(id=>S.frames.some(f=>f.id===id)));syncAll();}
function undo(){if(hi>0){hi--;restore(hist[hi]);updateUndoBtns();}}
function redo(){if(hi<hist.length-1){hi++;restore(hist[hi]);updateUndoBtns();}}
function updateUndoBtns(){$('btnUndo').disabled=hi<=0;$('btnRedo').disabled=hi>=hist.length-1;}
function mutate(fn,label){fn();commit(label);syncAll();}

/* ═══════════ демо-лист (пиксель-арт рисуется кодом) ═══════════ */
function makeDemo(){
  const c=document.createElement('canvas');c.width=128;c.height=64;const g=c.getContext('2d');
  const P={out:'#1a1c2c',navy:'#29366f',blue:'#3b5dc9',sky:'#41a6f6',cyan:'#73eff7',steel:'#94b0c2',
    slate:'#566c86',dark:'#333c57',white:'#f4f4f4',skin:'#ffcd75',gold:'#ffcd75',orange:'#ef7d57',
    red:'#b13e53',green:'#38b764',lime:'#a7f070',teal:'#257179',plum:'#5d275d'};
  function hero(px,rc,o){
    const b=(o.bob||0)+(o.crouch||0);
    rc(4,14,8,1,'rgba(26,28,44,.45)');
    const pl=o.plume||0;
    px(5+pl,Math.max(0,0+b),P.red);px(4+pl,Math.max(0,1+b),P.red);px(3+pl,Math.max(0,2+b),P.orange);
    rc(5,1+b,7,6,P.dark);rc(6,2+b,5,4,P.steel);px(6,2+b,P.white);
    rc(8,4+b,3,2,P.skin);px(9,4+b,o.blink?P.orange:P.out);
    rc(5,7+b,6,4,P.navy);rc(6,8+b,4,2,P.blue);rc(6,10+b,4,1,P.gold);
    rc(4,8+b+(o.armB||0),2,3,P.navy);px(4,10+b+(o.armB||0),P.skin);
    const legs=o.legs||[[6,11,3],[9,11,3]];
    for(const[lx,ly,lh]of legs){rc(lx,ly,2,lh,P.navy);rc(lx,ly+lh-1,2,1,P.out);}
    rc(10,8+b+(o.armF||0),2,3,P.blue);px(10,10+b+(o.armF||0),P.skin);px(11,10+b+(o.armF||0),P.skin);
    if(o.sword==='up'){rc(12,3+b,1,6,P.white);px(12,3+b,P.cyan);rc(11,9+b,3,1,P.gold);px(12,10+b,P.red);}
    if(o.sword==='back'){rc(3,2+b,1,5,P.white);px(3,2+b,P.cyan);rc(2,7+b,3,1,P.gold);px(3,8+b,P.red);}
    if(o.sword==='front'){rc(11,6+b,1,3,P.gold);rc(12,7+b,2,1,P.white);px(14,7+b,P.cyan);
      px(12,4+b,P.cyan);px(13,5+b,P.cyan);px(14,6+b,P.cyan);}
    if(o.sword==='down'){rc(10,8+b,2,1,P.gold);px(11,9+b,P.white);px(12,10+b,P.white);px(13,11+b,P.white);px(14,12+b,P.cyan);}
  }
  const cells=[];
  const wl=[[[5,11,3],[10,11,3]],[[6,12,2],[9,11,3]],[[7,11,3],[8,12,2]],
            [[10,11,3],[5,11,3]],[[9,12,2],[6,11,3]],[[8,11,3],[7,12,2]]];
  for(let i=0;i<6;i++)cells.push((px,rc)=>hero(px,rc,{bob:[0,1,0,0,1,0][i],legs:wl[i],armF:i<3?0:1,armB:i<3?1:0,sword:'up',plume:i%2?0:-1}));
  cells.push((px,rc)=>hero(px,rc,{sword:'up'}));
  cells.push((px,rc)=>hero(px,rc,{bob:1,blink:true,sword:'up',plume:-1}));
  cells.push((px,rc)=>hero(px,rc,{sword:'back',legs:[[5,11,3],[9,11,3]],plume:1}));
  cells.push((px,rc)=>hero(px,rc,{sword:'front',legs:[[4,11,3],[10,11,3]]}));
  cells.push((px,rc)=>hero(px,rc,{sword:'down',bob:1,legs:[[5,12,2],[9,11,3]]}));
  cells.push((px,rc)=>hero(px,rc,{sword:'up'}));
  cells.push((px,rc)=>hero(px,rc,{crouch:1,legs:[[5,12,2],[9,12,2]],sword:'up'}));
  cells.push((px,rc)=>hero(px,rc,{bob:-1,legs:[[6,11,2],[9,11,2]],armF:-2,armB:-2,sword:'up'}));
  cells.push((px,rc)=>hero(px,rc,{crouch:1,legs:[[4,12,2],[10,12,2]],sword:'up'}));
  cells.push((px,rc,api)=>{hero(px,rc,{sword:'up'});api.flash();});
  const maps=[
    {l:{p:P.plum,R:P.red,L:P.orange,w:P.white},rows:[
      "................","................","..ppppp..ppppp..",".pLLLRRppRRRRRp.",".pRwwRRRRRRRRRp.",
      ".pRRRRRRRRRRRRp.","..pRRRRRRRRRRp..","...pRRRRRRRRp...","....pRRRRRRp....",".....pRRRRp.....",
      "......pRRp......",".......pp.......","................","................","................","................"]},
    {l:{g:P.gold,t:P.teal,G:P.green,L:P.lime,w:P.white},rows:[
      ".......gg.......",".......gg.......","......t..t......","......t..t......",".....t....t.....",
      "....tw.....t....","...t........t...","...tLLLLLLLLt...","...tGGGGGGGGt...","...tGGLGGGGGt...",
      "...tGGGGGGLGt...","....tGGGGGGt....",".....tttttt.....","................","................","................"]},
    {l:{y:P.gold,w:P.white},rows:[
      "................",".......yy.......",".......yy.......","......yyyy......","......yyyy......",
      ".yyyyyyyyyyyyyy.","..yyyyyyyyyyyy..","...yyyywwyyyy...","....yyywwyyy....","....yyyyyyyy....",
      "...yyyy..yyyy...","...yyy....yyy...","..yy........yy..","..y..........y..","................","................"]},
    {l:{d:P.navy,s:P.sky,w:P.white,c:P.cyan},rows:[
      "................","................","................","....dddddddd....","...dswwsssssd...",
      "..dsswwssscssd..",".dssssssssssssd.","..dssssssssssd..","...dssssssssd...","....dssssssd....",
      ".....dssssd.....","......dssd......",".......dd.......","................","................","................"]}
  ];
  for(const m of maps)cells.push((px)=>{m.rows.forEach((row,y)=>{for(let x=0;x<16;x++){const ch=row[x];
    if(ch&&ch!=='.'&&m.l[ch])px(x,y,m.l[ch]);}})});
  const coinRx=[5,3,1,3];
  for(let f=0;f<4;f++)cells.push((px)=>{
    for(let y=2;y<14;y++){const dy=y-7.5,k=1-(dy/5.8)*(dy/5.8);if(k<=0)continue;
      const hw=coinRx[f]*Math.sqrt(k);
      for(let x=0;x<16;x++){const dx=Math.abs(x-7.5);if(dx>hw)continue;
        let col=(dx>hw-1.2)?P.orange:P.gold;
        if(coinRx[f]===1)col=Math.abs(dy)<3?P.gold:P.orange;
        px(x,y,col);}}
    if(f===0){px(5,4,P.white);px(5,5,P.white);} if(f===3){px(10,4,P.white);px(10,5,P.white);}
    if(f===2)px(7,3,P.white);
  });
  const boomR=[[[2.2,'#f4f4f4'],[3.4,'#ffcd75']],
    [[1.8,'#f4f4f4'],[3.4,'#ffcd75'],[4.7,'#ef7d57']],
    [[2.4,'#ffcd75'],[4.6,'#ef7d57'],[6.2,'#b13e53']],
    [[3.2,'#ef7d57'],[5.2,'#b13e53'],[6.8,'#5d275d']]];
  for(let t=0;t<4;t++)cells.push((px)=>{
    const rings=boomR[t],outer=rings[rings.length-1][0];
    for(let y=0;y<16;y++)for(let x=0;x<16;x++){
      const d=Math.hypot(x-7.5,y-7.5);
      for(const[r,col]of rings){if(d<=r){
        if(r===outer&&d>r-0.9&&((x+y)&1))break;
        px(x,y,col);break;}}}
    if(t===3){px(1,2,P.gold);px(14,3,P.white);px(2,13,P.white);px(13,12,P.gold);}
  });
  cells.push((px,rc)=>{
    for(let y=0;y<16;y++)for(let x=0;x<16;x++){const d=Math.hypot(x-7.5,y-7.5);
      if(d>=5&&d<=6.1)px(x,y,P.slate);
      else if((d>=4&&d<5)||(d>6.1&&d<=6.9)){if(((x*3+y*5)&3)<2)px(x,y,P.dark);}
      else if(d<3&&((x+y)%3===0))px(x,y,P.dark);}
    px(5,5,P.gold);px(10,8,P.orange);px(7,11,P.gold);
  });
  cells.push((px,rc)=>{rc(7,2,2,12,P.cyan);rc(2,7,12,2,P.cyan);rc(6,6,4,4,P.white);
    px(4,4,P.gold);px(11,4,P.gold);px(4,11,P.gold);px(11,11,P.gold);});
  cells.push((px,rc)=>{rc(7,4,2,8,P.gold);rc(4,7,8,2,P.gold);rc(6,6,4,4,P.white);});
  cells.push((px,rc)=>{rc(6,6,4,4,P.white);rc(7,7,2,2,P.cyan);px(7,3,P.cyan);px(8,12,P.cyan);px(3,8,P.cyan);px(12,7,P.cyan);});
  cells.forEach((fn,i)=>{
    const ox=(i%8)*16,oy=Math.floor(i/8)*16;
    const px=(x,y,col)=>{g.fillStyle=col;g.fillRect(ox+x,oy+y,1,1)};
    const rc=(x,y,w,h,col)=>{g.fillStyle=col;g.fillRect(ox+x,oy+y,w,h)};
    fn(px,rc,{flash:()=>{g.save();g.globalCompositeOperation='source-atop';
      g.fillStyle='rgba(244,244,244,.6)';g.fillRect(ox,oy,16,16);g.restore();}});
  });
  const names=['walk_0','walk_1','walk_2','walk_3','walk_4','walk_5','idle_0','idle_1',
    'attack_0','attack_1','attack_2','attack_3','jump_0','jump_1','jump_2','hurt',
    'coin_0','coin_1','coin_2','coin_3','heart','potion','star','gem',
    'boom_0','boom_1','boom_2','boom_3','boom_4','spark_0','spark_1','spark_2'];
  const frames=names.map((n,i)=>({name:n,x:(i%8)*16,y:Math.floor(i/8)*16,w:16,h:16}));
  const seq=(pfx,n)=>Array.from({length:n},(_,i)=>pfx+i);
  const anims=[
    {name:'Ходьба',fps:10,mode:'loop',names:seq('walk_',6)},
    {name:'Покой',fps:3,mode:'loop',names:seq('idle_',2)},
    {name:'Атака',fps:14,mode:'loop',names:seq('attack_',4)},
    {name:'Прыжок',fps:8,mode:'loop',names:seq('jump_',3)},
    {name:'Монета',fps:9,mode:'loop',names:seq('coin_',4)},
    {name:'Взрыв',fps:12,mode:'loop',names:seq('boom_',5)}
  ];
  return {canvas:c,name:'demo_hero.png',frames,anims};
}

/* ═══════════ загрузка ═══════════ */
function loadImage(src,name,preset){
  S.img=src;S.imgName=name;S.imgW=src.width;S.imgH=src.height;
  idc=0;
  S.frames=preset?preset.frames.map(f=>({id:nid(),...f})):[];
  S.anims=[{id:'all',name:'Все кадры',fps:10,mode:'loop',frames:[]}];
  if(preset)for(const a of preset.anims)
    S.anims.push({id:nid(),name:a.name,fps:a.fps,mode:a.mode,
      frames:a.names.map(n=>{const f=S.frames.find(f=>f.name===n);return f?f.id:0}).filter(Boolean)});
  S.activeAnim=preset?S.anims[1].id:'all';
  S.sel=new Set();S.q='';$('fsearch').value='';
  let cell=32;
  if(preset)cell=16;
  else{const m=Math.min(S.imgW,S.imgH);cell=[64,48,32,24,16,8].find(v=>S.imgW%v===0&&S.imgH%v===0)||(m>=128?32:m>=48?16:8);}
  S.slice={cw:cell,ch:cell,mx:0,my:0,sx:0,sy:0};setSliceInputs();
  PV.idx=0;PV.t=0;PV.dir=1;setPlaying(true);
  resetHistory();fitView(false);syncAll();
}
function loadFile(file){
  if(!file)return;
  if(file.type.startsWith('image/')){
    const fr=new FileReader();
    fr.onload=()=>{const img=new Image();
      img.onload=()=>{loadImage(img,file.name);toast(`Загружено: ${file.name} (${img.width}×${img.height})`,'ok');};
      img.onerror=()=>toast('Не удалось прочитать изображение','err');
      img.src=fr.result;};
    fr.onerror=()=>toast('Ошибка чтения файла','err');
    fr.readAsDataURL(file);
  }else if(/\.json$/i.test(file.name)||file.type==='application/json'){
    file.text().then(importJSON).catch(()=>toast('Ошибка чтения JSON','err'));
  }else toast('Нужен PNG/JPG или JSON с разметкой','err');
}

/* ═══════════ вид: трансформации ═══════════ */
const toImg=p=>({x:(p.x-S.panX)/S.zoom,y:(p.y-S.panY)/S.zoom});
const imgRect=()=>({x:S.panX,y:S.panY,w:S.imgW*S.zoom,h:S.imgH*S.zoom});
const fRect=f=>({x:f.x*S.zoom+S.panX,y:f.y*S.zoom+S.panY,w:f.w*S.zoom,h:f.h*S.zoom});
function zoomUI(){$('zoomPct').textContent=Math.round(S.zoom*100)+'%';}
function animateView(to,dur=260){
  if(reduced)dur=0;
  if(dur<=0){S.zoom=to.z;S.panX=to.px;S.panY=to.py;va=null;vpDirty=true;zoomUI();return;}
  va={t0:performance.now(),dur,from:{z:S.zoom,px:S.panX,py:S.panY},to};
}
function fitView(anim=true){
  const vw=view._w||stage.clientWidth,vh=view._h||stage.clientHeight;
  const z=clamp(Math.min((vw-70)/S.imgW,(vh-110)/S.imgH),0.05,16);
  const to={z,px:(vw-S.imgW*z)/2,py:(vh-S.imgH*z)/2+14};
  anim?animateView(to):(Object.assign(S,{zoom:to.z,panX:to.px,panY:to.py}),vpDirty=true,zoomUI());
}
function zoomAt(factor,cx,cy){
  va=null;const nz=clamp(S.zoom*factor,0.05,40);
  const ix=(cx-S.panX)/S.zoom,iy=(cy-S.panY)/S.zoom;
  S.panX=cx-ix*nz;S.panY=cy-iy*nz;S.zoom=nz;vpDirty=true;zoomUI();
}
function zoom100(){
  const cx=(view._w||1)/2,cy=(view._h||1)/2;
  const ix=(cx-S.panX)/S.zoom,iy=(cy-S.panY)/S.zoom;
  animateView({z:1,px:cx-ix,py:cy-iy});
}
function centerOnFrame(f){
  const r=fRect(f),vw=view._w,vh=view._h;
  if(r.x>=0&&r.y>=0&&r.x+r.w<=vw&&r.y+r.h<=vh)return;
  let z=S.zoom;
  if(f.w*z>vw-120||f.h*z>vh-160)z=clamp(Math.min((vw-120)/f.w,(vh-160)/f.h),0.05,40);
  animateView({z,px:vw/2-(f.x+f.w/2)*z,py:vh/2-(f.y+f.h/2)*z},220);
}

/* ═══════════ привязка ═══════════ */
function snapPos(v,axis){
  if(!S.snap)return Math.round(v);
  const m=axis==='x'?S.slice.mx:S.slice.my,sz=axis==='x'?S.slice.cw:S.slice.ch,sp=axis==='x'?S.slice.sx:S.slice.sy;
  const step=sz+sp;if(step<1)return Math.round(v);
  return Math.round(m+Math.round((v-m)/step)*step);
}
function snapEdge(v,axis){
  if(!S.snap)return Math.round(v);
  const m=axis==='x'?S.slice.mx:S.slice.my,sz=axis==='x'?S.slice.cw:S.slice.ch,sp=axis==='x'?S.slice.sx:S.slice.sy;
  const step=sz+sp;if(step<1)return Math.round(v);
  const k=Math.round((v-m)/step);
  const cands=[m+k*step,m+k*step+sz,m+(k-1)*step+sz,m+(k+1)*step];
  let best=cands[0];for(const c of cands)if(Math.abs(c-v)<Math.abs(best-v))best=c;
  return Math.round(best);
}

/* ═══════════ отрисовка холста ═══════════ */
const HANDLES=['nw','n','ne','e','se','s','sw','w'];
const HCUR={nw:'nwse-resize',se:'nwse-resize',ne:'nesw-resize',sw:'nesw-resize',n:'ns-resize',s:'ns-resize',e:'ew-resize',w:'ew-resize'};
function handlePts(r){
  const mx=r.x+r.w/2,my=r.y+r.h/2,x2=r.x+r.w,y2=r.y+r.h;
  return {nw:[r.x,r.y],n:[mx,r.y],ne:[x2,r.y],e:[x2,my],se:[x2,y2],s:[mx,y2],sw:[r.x,y2],w:[r.x,my]};
}
function drawView(){
  const w=view._w||0,h=view._h||0;if(!w||!h)return;
  const d=dprOf();vctx.setTransform(d,0,0,d,0,0);vctx.clearRect(0,0,w,h);
  if(!S.img)return;
  const r=imgRect();
  vctx.fillStyle=S.showChecker?vCheck:'#12152a';vctx.fillRect(r.x,r.y,r.w,r.h);
  vctx.imageSmoothingEnabled=S.zoom<1;
  vctx.drawImage(S.img,r.x,r.y,r.w,r.h);
  vctx.imageSmoothingEnabled=false;
  vctx.strokeStyle='rgba(148,176,194,.35)';vctx.lineWidth=1;
  vctx.strokeRect(r.x-.5,r.y-.5,r.w+1,r.h+1);
  const {cw,ch,mx,my,sx,sy}=S.slice;
  const cols=Math.floor((S.imgW-mx+sx)/(cw+sx)),rows=Math.floor((S.imgH-my+sy)/(ch+sy));
  if(S.showGrid&&cols>0&&rows>0&&cols*rows<=2000){
    vctx.strokeStyle='rgba(167,240,112,.55)';vctx.lineWidth=1;vctx.setLineDash([4,3]);
    for(let ry=0;ry<rows;ry++)for(let cx=0;cx<cols;cx++){
      const gr=fRect({x:mx+cx*(cw+sx),y:my+ry*(ch+sy),w:cw,h:ch});
      vctx.strokeRect(gr.x+.5,gr.y+.5,gr.w-1,gr.h-1);}
    vctx.setLineDash([]);
  }
  const im=new Map(S.frames.map((f,i)=>[f.id,i]));
  const pass=f=>{
    const sr=fRect(f),sel=S.sel.has(f.id),hov=hoverId===f.id&&!sel;
    vctx.fillStyle=sel?'rgba(255,205,117,.14)':hov?'rgba(115,239,247,.13)':'rgba(115,239,247,.06)';
    vctx.fillRect(sr.x,sr.y,sr.w,sr.h);
    vctx.strokeStyle=sel?'#ffcd75':hov?'#a9f7fc':'rgba(115,239,247,.85)';
    vctx.lineWidth=sel?2:1;
    vctx.strokeRect(sr.x+.5,sr.y+.5,sr.w-1,sr.h-1);
    if(S.showLabels&&sr.w>26&&sr.h>18){
      const txt=String(im.get(f.id));vctx.font='700 10px Consolas,monospace';
      const tw=vctx.measureText(txt).width;
      vctx.fillStyle='rgba(7,9,18,.82)';vctx.fillRect(sr.x+2,sr.y+2,tw+8,14);
      vctx.fillStyle=sel?'#ffcd75':'#73eff7';vctx.fillText(txt,sr.x+6,sr.y+13);
    }
  };
  for(const f of S.frames)if(!S.sel.has(f.id))pass(f);
  for(const f of S.frames)if(S.sel.has(f.id))pass(f);
  if(S.sel.size===1){
    const f=S.frames.find(f=>S.sel.has(f.id));
    if(f){const pts=handlePts(fRect(f));
      for(const k of HANDLES){const[hx,hy]=pts[k];
        vctx.fillStyle='#f4f4f4';vctx.fillRect(hx-3.5,hy-3.5,7,7);
        vctx.strokeStyle='#1a1c2c';vctx.lineWidth=1;vctx.strokeRect(hx-3.5,hy-3.5,7,7);}}
  }
  let draft=null,ddims=null;
  if(gesture&&gesture.type==='draw'&&gesture.bx!==undefined){
    draft=normRect(gesture.ax,gesture.ay,gesture.bx,gesture.by);ddims=true;
  }else if(gesture&&gesture.type==='marquee'&&gesture.bx!==undefined){
    draft=normRect(gesture.ax,gesture.ay,gesture.bx,gesture.by);
  }
  if(draft){
    const dr=fRect(draft);
    vctx.strokeStyle='#ffcd75';vctx.lineWidth=1.5;vctx.setLineDash([5,4]);
    vctx.strokeRect(dr.x,dr.y,dr.w,dr.h);vctx.setLineDash([]);
    vctx.fillStyle='rgba(255,205,117,.08)';vctx.fillRect(dr.x,dr.y,dr.w,dr.h);
    if(ddims){
      const txt=`${draft.w}×${draft.h}`;vctx.font='700 11px Consolas,monospace';
      const tw=vctx.measureText(txt).width;
      vctx.fillStyle='#ffcd75';vctx.fillRect(dr.x+dr.w+6,dr.y+dr.h+6,tw+10,17);
      vctx.fillStyle='#241304';vctx.fillText(txt,dr.x+dr.w+11,dr.y+dr.h+19);
    }
  }
  if(flash){
    const t=(performance.now()-flash.t0)/350;
    if(t>=1)flash=null;
    else{const f=S.frames.find(f=>f.id===flash.id);
      if(f){const sr=fRect(f),e=5*t;
        vctx.strokeStyle=`rgba(255,205,117,${1-t})`;vctx.lineWidth=2+2*t;
        vctx.strokeRect(sr.x-e,sr.y-e,sr.w+2*e,sr.h+2*e);vpDirty=true;}
      else flash=null;}
  }
}
function normRect(ax,ay,bx,by){
  const x=Math.min(ax,bx),y=Math.min(ay,by);
  return {x,y,w:Math.abs(bx-ax),h:Math.abs(by-ay)};
}

/* ═══════════ указатель ═══════════ */
const evPos=e=>{const r=view.getBoundingClientRect();return{x:e.clientX-r.left,y:e.clientY-r.top}};
function hitFrame(ip){
  for(let i=S.frames.length-1;i>=0;i--){const f=S.frames[i];
    if(ip.x>=f.x&&ip.x<f.x+f.w&&ip.y>=f.y&&ip.y<f.y+f.h)return f;}
  return null;
}
function hitHandle(p){
  if(S.sel.size!==1)return null;
  const f=S.frames.find(f=>S.sel.has(f.id));if(!f)return null;
  const pts=handlePts(fRect(f));
  for(const k of HANDLES){const[hx,hy]=pts[k];
    if(Math.abs(p.x-hx)<=6&&Math.abs(p.y-hy)<=6)return k;}
  return null;
}
function setCursor(p){
  let c='default';
  if(space||S.tool==='hand')c=gesture&&gesture.type==='pan'?'grabbing':'grab';
  else if(S.tool==='draw')c='crosshair';
  else if(p){const h=hitHandle(p);
    if(h)c=HCUR[h];
    else if(gesture&&gesture.type==='move')c='move';
    else if(hitFrame(toImg(p)))c='move';}
  view.style.cursor=c;
}
function startPinch(){
  const[a,b]=[...ptrs.values()];
  gesture={type:'pinch',d0:Math.hypot(a.x-b.x,a.y-b.y)||1,z0:S.zoom,
    mid0:{x:(a.x+b.x)/2,y:(a.y+b.y)/2}};
  const ip=toImg(gesture.mid0);gesture.ix=ip.x;gesture.iy=ip.y;
}
view.addEventListener('pointerdown',e=>{
  try{view.setPointerCapture(e.pointerId)}catch(_){}
  const p=evPos(e);ptrs.set(e.pointerId,p);va=null;
  if(ptrs.size===2){
    if(gesture&&gesture.type==='move')for(const[id,o]of gesture.orig){const f=S.frames.find(f=>f.id===id);if(f){f.x=o.x;f.y=o.y;}}
    startPinch();vpDirty=true;return;
  }
  if(e.button===1||e.button===2||S.tool==='hand'||space){
    gesture={type:'pan',sx:p.x,sy:p.y,px:S.panX,py:S.panY};setCursor(p);return;
  }
  if(e.button!==0)return;
  const ip=toImg(p);
  if(S.tool==='draw'){
    const ax=clamp(snapEdge(ip.x,'x'),0,S.imgW),ay=clamp(snapEdge(ip.y,'y'),0,S.imgH);
    gesture={type:'draw',ax,ay};vpDirty=true;return;
  }
  const h=hitHandle(p);
  if(h){const f=S.frames.find(f=>S.sel.has(f.id));
    gesture={type:'resize',h,orig:{...f},id:f.id,moved:false};return;}
  const f=hitFrame(ip);
  if(f){
    let toggleOff=0,soloOnUp=0;
    if(e.shiftKey){if(S.sel.has(f.id))toggleOff=f.id;else S.sel.add(f.id);}
    else if(!S.sel.has(f.id)){S.sel=new Set([f.id]);}
    else soloOnUp=f.id;
    selUI();
    const orig=new Map();for(const id of S.sel){const fr=S.frames.find(x=>x.id===id);if(fr)orig.set(id,{x:fr.x,y:fr.y});}
    gesture={type:'move',start:ip,orig,moved:false,toggleOff,soloOnUp,primary:f.id};
  }else{
    gesture={type:'marquee',ax:ip.x,ay:ip.y,add:e.shiftKey,base:new Set(S.sel)};
    if(!e.shiftKey){S.sel.clear();selUI();}
  }
  vpDirty=true;
});
view.addEventListener('pointermove',e=>{
  const p=evPos(e);
  if(ptrs.has(e.pointerId))ptrs.set(e.pointerId,p);
  const ip=toImg(p);
  $('stCoords').textContent=(ip.x>=0&&ip.y>=0&&ip.x<S.imgW&&ip.y<S.imgH)
    ?`x ${Math.floor(ip.x)} · y ${Math.floor(ip.y)}`:'x — · y —';
  if(!gesture){
    const f=S.tool==='select'?hitFrame(ip):null;
    const nh=f?f.id:0;
    if(nh!==hoverId){hoverId=nh;vpDirty=true;}
    setCursor(p);return;
  }
  switch(gesture.type){
    case 'pan':S.panX=gesture.px+(p.x-gesture.sx);S.panY=gesture.py+(p.y-gesture.sy);vpDirty=true;break;
    case 'pinch':{
      if(ptrs.size<2)break;
      const[a,b]=[...ptrs.values()];
      const d=Math.hypot(a.x-b.x,a.y-b.y)||1,mid={x:(a.x+b.x)/2,y:(a.y+b.y)/2};
      const nz=clamp(gesture.z0*d/gesture.d0,0.05,40);
      S.zoom=nz;S.panX=mid.x-gesture.ix*nz;S.panY=mid.y-gesture.iy*nz;
      vpDirty=true;zoomUI();break;}
    case 'draw':{
      gesture.bx=clamp(snapEdge(ip.x,'x'),0,S.imgW);
      gesture.by=clamp(snapEdge(ip.y,'y'),0,S.imgH);vpDirty=true;break;}
    case 'marquee':{
      gesture.bx=ip.x;gesture.by=ip.y;
      const r=normRect(gesture.ax,gesture.ay,gesture.bx,gesture.by);
      const ns=new Set(gesture.add?gesture.base:[]);
      for(const f of S.frames)
        if(r.x<f.x+f.w&&r.x+r.w>f.x&&r.y<f.y+f.h&&r.y+r.h>f.y)ns.add(f.id);
      S.sel=ns;updateRowSel();updateBulk();updateStSel();vpDirty=true;break;}
    case 'move':{
      let dx=ip.x-gesture.start.x,dy=ip.y-gesture.start.y;
      const po=gesture.orig.get(gesture.primary);
      if(po){if(S.snap){dx=snapPos(po.x+dx,'x')-po.x;dy=snapPos(po.y+dy,'y')-po.y;}
        else{dx=Math.round(dx);dy=Math.round(dy);}}
      let lo=-Infinity,hiX=Infinity,loY=-Infinity,hiY=Infinity;
      for(const[id,o]of gesture.orig){const f=S.frames.find(f=>f.id===id);if(!f)continue;
        lo=Math.max(lo,-o.x);hiX=Math.min(hiX,S.imgW-o.x-f.w);
        loY=Math.max(loY,-o.y);hiY=Math.min(hiY,S.imgH-o.y-f.h);}
      dx=clamp(dx,lo,hiX);dy=clamp(dy,loY,hiY);
      if(dx||dy)gesture.moved=true;
      for(const[id,o]of gesture.orig){const f=S.frames.find(f=>f.id===id);
        if(f){f.x=o.x+dx;f.y=o.y+dy;}}
      updateInspectorLive();updateStSel();vpDirty=true;break;}
    case 'resize':{
      const f=S.frames.find(f=>f.id===gesture.id);if(!f)break;
      const o=gesture.orig,hh=gesture.h;
      let l=o.x,t=o.y,r=o.x+o.w,b=o.y+o.h;
      if(hh.includes('w'))l=clamp(snapEdge(ip.x,'x'),0,S.imgW);
      if(hh.includes('e'))r=clamp(snapEdge(ip.x,'x'),0,S.imgW);
      if(hh.includes('n'))t=clamp(snapEdge(ip.y,'y'),0,S.imgH);
      if(hh.includes('s'))b=clamp(snapEdge(ip.y,'y'),0,S.imgH);
      let x=Math.min(l,r),y=Math.min(t,b),w=Math.abs(r-l),h=Math.abs(b-t);
      if(w<1){w=1;if(x>=S.imgW)x=S.imgW-1;}
      if(h<1){h=1;if(y>=S.imgH)y=S.imgH-1;}
      f.x=x;f.y=y;f.w=w;f.h=h;gesture.moved=true;
      updateInspectorLive();updateStSel();vpDirty=true;break;}
  }
});
function endPointer(e){
  ptrs.delete(e.pointerId);
  if(!gesture)return;
  if(gesture.type==='pinch'){
    if(ptrs.size===1){const p=[...ptrs.values()][0];
      gesture={type:'pan',sx:p.x,sy:p.y,px:S.panX,py:S.panY};}
    else gesture=null;
    return;
  }
  const g=gesture;gesture=null;
  switch(g.type){
    case 'draw':{
      if(g.bx!==undefined){
        const r=normRect(g.ax,g.ay,g.bx,g.by);
        if(r.w>=2&&r.h>=2){
          const nf={id:nid(),name:'frame_'+S.frames.length,x:r.x,y:r.y,w:r.w,h:r.h};
          mutate(()=>{S.frames.push(nf);S.sel=new Set([nf.id]);});
          flash={id:nf.id,t0:performance.now()};
        }}
      vpDirty=true;break;}
    case 'marquee':selUI();vpDirty=true;break;
    case 'move':{
      if(g.moved){commit('move');syncAll();}
      else{
        if(g.toggleOff){S.sel.delete(g.toggleOff);selUI();}
        else if(g.soloOnUp){S.sel=new Set([g.soloOnUp]);selUI();}
      }
      vpDirty=true;break;}
    case 'resize':if(g.moved){commit('resize');syncAll();}vpDirty=true;break;
  }
  setCursor(evPos(e));
}
view.addEventListener('pointerup',endPointer);
view.addEventListener('pointercancel',e=>{ptrs.delete(e.pointerId);cancelGesture(false);});
view.addEventListener('pointerleave',()=>{if(!gesture){hoverId=0;vpDirty=true;$('stCoords').textContent='x — · y —';}});
view.addEventListener('wheel',e=>{
  e.preventDefault();va=null;
  const p=evPos(e);
  zoomAt(Math.exp(-e.deltaY*0.0012),p.x,p.y);
},{passive:false});
view.addEventListener('contextmenu',e=>e.preventDefault());
view.addEventListener('dblclick',e=>{
  const f=hitFrame(toImg(evPos(e)));if(!f)return;
  S.sel=new Set([f.id]);selUI();
  const row=document.querySelector(`.frow[data-id="${f.id}"]`);
  if(row){row.scrollIntoView({block:'nearest'});const inp=row.querySelector('.fname');inp.focus();inp.select();}
});
function cancelGesture(keepChanges){
  if(!gesture)return;
  const g=gesture;gesture=null;
  if(!keepChanges){
    if(g.type==='move')for(const[id,o]of g.orig){const f=S.frames.find(f=>f.id===id);if(f){f.x=o.x;f.y=o.y;}}
    if(g.type==='resize'){const f=S.frames.find(f=>f.id===g.id);if(f)Object.assign(f,g.orig);}
    if(g.type==='marquee'){S.sel=new Set(g.base);selUI();}
  }
  vpDirty=true;
}

/* ═══════════ клавиатура ═══════════ */
const HINTS={select:'ЛКМ — выбор · тяга по пустому — рамка · Shift — добавить · Space — панорама',
  draw:'Растяните прямоугольник нового кадра · Esc — отмена',
  hand:'Перетаскивайте вид · колесо — масштаб'};
function setTool(t){
  S.tool=t;cancelGesture(false);
  document.querySelectorAll('[data-tool]').forEach(b=>b.classList.toggle('on',b.dataset.tool===t));
  $('stHint').textContent=HINTS[t];setCursor(null);
}
window.addEventListener('keydown',e=>{
  if(!$('modal').hidden){if(e.key==='Escape')closeModal();return;}
  const inField=e.target.closest('input,select,textarea');
  if(inField){if(e.key==='Escape')inField.blur();
    if(e.key==='Enter'&&inField.matches('input[type=text],input:not([type])'))inField.blur();return;}
  if(e.code==='Space'){e.preventDefault();if(!space){space=true;setCursor(null);}return;}
  if(e.ctrlKey||e.metaKey){
    if(e.code==='KeyZ'){e.preventDefault();e.shiftKey?redo():undo();return;}
    if(e.code==='KeyY'){e.preventDefault();redo();return;}
    if(e.code==='KeyD'){e.preventDefault();duplicateSel();return;}
    if(e.code==='KeyA'){e.preventDefault();selectAll();return;}
    return;
  }
  switch(e.code){
    case 'KeyV':setTool('select');break;
    case 'KeyB':setTool('draw');break;
    case 'KeyH':setTool('hand');break;
    case 'KeyP':togglePlay();break;
    case 'Delete':case 'Backspace':e.preventDefault();deleteSel();break;
    case 'Escape':cancelGesture(false);S.sel.clear();selUI();vpDirty=true;break;
    case 'Equal':case 'NumpadAdd':zoomAt(1.25,(view._w||1)/2,(view._h||1)/2);break;
    case 'Minus':case 'NumpadSubtract':zoomAt(.8,(view._w||1)/2,(view._h||1)/2);break;
    case 'Digit0':fitView();break;
    case 'Digit1':zoom100();break;
    case 'ArrowLeft':case 'ArrowRight':case 'ArrowUp':case 'ArrowDown':{
      if(!S.sel.size)break;e.preventDefault();
      const st=e.shiftKey?10:1;
      const dx=e.code==='ArrowLeft'?-st:e.code==='ArrowRight'?st:0;
      const dy=e.code==='ArrowUp'?-st:e.code==='ArrowDown'?st:0;
      mutate(()=>{for(const id of S.sel){const f=S.frames.find(f=>f.id===id);
        if(f){f.x=clamp(f.x+dx,0,S.imgW-f.w);f.y=clamp(f.y+dy,0,S.imgH-f.h);}}},'nudge');
      break;}
    default:if(e.key==='?')openModal();
  }
});
window.addEventListener('keyup',e=>{if(e.code==='Space'){space=false;setCursor(null);}});
window.addEventListener('blur',()=>{space=false;ptrs.clear();
  if(gesture&&(gesture.type==='move'||gesture.type==='resize')&&gesture.moved){commit('edit');syncAll();}
  gesture=null;setCursor(null);});

/* ═══════════ нарезка / авто-поиск ═══════════ */
const SLICE_IDS=['cw','ch','mx','my','sx','sy'];
function setSliceInputs(){for(const k of SLICE_IDS)$(k).value=S.slice[k];updateSliceInfo();}
function sliceRects(){
  const{cw,ch,mx,my,sx,sy}=S.slice;
  if(cw<1||ch<1)return[];
  const cols=Math.floor((S.imgW-mx+sx)/(cw+sx)),rows=Math.floor((S.imgH-my+sy)/(ch+sy));
  if(cols<1||rows<1)return[];
  if(cols*rows>2000)return null;
  const out=[];
  for(let r=0;r<rows;r++)for(let c=0;c<cols;c++)
    out.push({x:mx+c*(cw+sx),y:my+r*(ch+sy),w:cw,h:ch});
  return out;
}
function updateSliceInfo(){
  const el=$('sliceInfo'),{cw,ch,mx,my,sx,sy}=S.slice;
  const cols=Math.floor((S.imgW-mx+sx)/(cw+sx)),rows=Math.floor((S.imgH-my+sy)/(ch+sy));
  if(cols<1||rows<1){el.textContent='Сетка не помещается в лист';el.classList.add('bad');return;}
  if(cols*rows>2000){el.textContent=`${cols} × ${rows} — слишком много (>2000), увеличьте клетку`;el.classList.add('bad');return;}
  el.classList.remove('bad');
  el.textContent=`${cols} × ${rows} = ${cols*rows} клеток`;
}
const fkey=r=>`${r.x},${r.y},${r.w},${r.h}`;
function doSlice(add){
  const rects=sliceRects();
  if(rects===null){toast('Слишком много кадров (>2000) — увеличьте клетку','err');return;}
  if(!rects.length){toast('Сетка не помещается в лист','err');return;}
  if(add){
    const have=new Set(S.frames.map(fkey));
    const fresh=rects.filter(r=>!have.has(fkey(r)));
    if(!fresh.length){toast('Все клетки уже размечены','info');return;}
    mutate(()=>{for(const r of fresh)S.frames.push({id:nid(),name:'frame_'+S.frames.length,...r});});
    toast(`Добавлено ${fresh.length} кадров (${rects.length-fresh.length} пропущено)`,'ok');
  }else{
    const old=new Map(S.frames.map(f=>[fkey(f),f.name]));
    mutate(()=>{S.frames=rects.map((r,i)=>({id:nid(),name:old.get(fkey(r))||'frame_'+i,...r}));S.sel.clear();});
    toast(`Нарезано ${rects.length} кадров`,'ok');
  }
}
function autoDetect(){
  const w=S.imgW,h=S.imgH;
  if(w*h>2048*2048){toast('Авто-поиск: лист больше 2048×2048 — используйте сетку','err');return;}
  const btn=$('btnAuto');btn.disabled=true;
  setTimeout(()=>{
    try{
      const tc=document.createElement('canvas');tc.width=w;tc.height=h;
      const tg=tc.getContext('2d',{willReadFrequently:true});tg.drawImage(S.img,0,0);
      const d=tg.getImageData(0,0,w,h).data;
      const seen=new Uint8Array(w*h),st=new Int32Array(w*h),boxes=[];
      for(let i=0;i<w*h;i++){
        if(seen[i]||d[i*4+3]<12)continue;
        let sp=0;st[sp++]=i;seen[i]=1;
        let x0=w,x1=0,y0=h,y1=0,count=0;
        while(sp>0){
          const p=st[--sp],x=p%w,y=(p-x)/w;count++;
          if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;
          if(x>0){const q=p-1;if(!seen[q]&&d[q*4+3]>=12){seen[q]=1;st[sp++]=q;}}
          if(x<w-1){const q=p+1;if(!seen[q]&&d[q*4+3]>=12){seen[q]=1;st[sp++]=q;}}
          if(y>0){const q=p-w;if(!seen[q]&&d[q*4+3]>=12){seen[q]=1;st[sp++]=q;}}
          if(y<h-1){const q=p+w;if(!seen[q]&&d[q*4+3]>=12){seen[q]=1;st[sp++]=q;}}
        }
        const bw=x1-x0+1,bh=y1-y0+1;
        if(bw>=2&&bh>=2&&count>=6)boxes.push({x:x0,y:y0,w:bw,h:bh});
      }
      if(!boxes.length){toast('Спрайты не найдены — нужен прозрачный фон','err');return;}
      if(boxes.length===1&&boxes[0].w*boxes[0].h>w*h*.85){
        toast('Фон непрозрачный: авто-поиск не сработал, используйте сетку','err');return;}
      boxes.sort((a,b)=>a.y-b.y||a.x-b.x);
      mutate(()=>{S.frames=boxes.map((r,i)=>({id:nid(),name:'sprite_'+i,...r}));S.sel.clear();});
      toast(`Найдено ${boxes.length} спрайтов`,'ok');
    }catch(err){toast('Авто-поиск не удался: '+err.message,'err');}
    finally{btn.disabled=false;}
  },30);
}

/* ═══════════ список кадров / инспектор ═══════════ */
function drawThumb(cv,f){
  const g=cv.getContext('2d');g.imageSmoothingEnabled=false;g.clearRect(0,0,60,60);
  const sx=clamp(f.x,0,S.imgW),sy=clamp(f.y,0,S.imgH);
  const sw=clamp(f.w,1,S.imgW-sx),sh=clamp(f.h,1,S.imgH-sy);
  if(sw<1||sh<1)return;
  let s=Math.min(56/sw,56/sh);if(s>=1)s=Math.floor(s);
  const dw=sw*s,dh=sh*s;
  try{g.drawImage(S.img,sx,sy,sw,sh,(60-dw)/2,(60-dh)/2,dw,dh);}catch(_){}
}
function rebuildList(){
  const list=$('flist');list.innerHTML='';
  const q=S.q.trim().toLowerCase();
  const items=S.frames.map((f,i)=>({f,i})).filter(({f,i})=>!q||f.name.toLowerCase().includes(q)||String(i)===q);
  $('frameCount').textContent=q?`${items.length}/${S.frames.length}`:String(S.frames.length);
  if(!items.length){
    const d=document.createElement('div');d.className='fempty';
    d.textContent=S.frames.length?'Ничего не найдено':'Кадров пока нет — нарежьте сеткой или нарисуйте (B)';
    list.appendChild(d);return;
  }
  const frag=document.createDocumentFragment();
  const cap=Math.min(items.length,500);
  for(let k=0;k<cap;k++){
    const{f,i}=items[k];
    const row=document.createElement('div');
    row.className='frow'+(S.sel.has(f.id)?' sel':'');row.dataset.id=f.id;row.dataset.idx=i;
    row.innerHTML=`<span class="grip${q?' off':''}" ${q?'':'draggable="true"'} data-tip="${q?'Сортировка отключена при поиске':'Перетащить'}"><svg class="ic"><use href="#i-grip"/></svg></span>
      <canvas class="thumb" width="60" height="60"></canvas>
      <span class="fidx">${i}</span>
      <div class="fmeta"><input class="fname" value="${esc(f.name)}" maxlength="48" aria-label="Имя кадра"><span class="fsize">${f.w}×${f.h} · ${f.x},${f.y}</span></div>
      <button class="ibtn danger fdel" data-tip="Удалить кадр" aria-label="Удалить кадр"><svg class="ic"><use href="#i-x"/></svg></button>`;
    drawThumb(row.querySelector('.thumb'),f);
    frag.appendChild(row);
  }
  if(items.length>cap){const d=document.createElement('div');d.className='fempty';
    d.textContent=`… показаны первые ${cap} из ${items.length}`;frag.appendChild(d);}
  list.appendChild(frag);
}
function updateRowSel(){document.querySelectorAll('.frow').forEach(r=>r.classList.toggle('sel',S.sel.has(+r.dataset.id)));}
function updateBulk(){
  $('delSel').disabled=!S.sel.size;
  $('clearAll').disabled=!S.frames.length;
  $('selNone').disabled=!S.sel.size;
  $('selAll').disabled=!S.frames.length;
  $('sortNames').disabled=S.frames.length<2;
}
function updateStSel(){
  const el=$('stSel');
  if(S.sel.size===1){const f=S.frames.find(f=>S.sel.has(f.id));
    if(f){const i=S.frames.indexOf(f);el.textContent=`#${i} ${f.name} · ${f.w}×${f.h} @ ${f.x},${f.y}`;return;}}
  el.textContent=S.sel.size?`Выбрано: ${S.sel.size}`:'Ничего не выделено';
}
function selUI(){updateRowSel();rebuildInspector();updateBulk();updateStSel();vpDirty=true;}
function rebuildInspector(){
  const ins=$('inspector');
  const ae=document.activeElement;
  if(S.sel.size===1){
    const f=S.frames.find(f=>S.sel.has(f.id));if(!f){ins.innerHTML='';return;}
    if(ins.dataset.fid===String(f.id)&&ins.contains(ae)&&ae.matches('button[data-d],input')){
      updateInspectorLive();return;}
    ins.dataset.fid=f.id;
    const stp=(k,lbl,v,min,max)=>`<div class="field"><span class="lbl">${lbl}</span><div class="stepper"><button type="button" data-d="-1" data-k="${k}" aria-label="меньше">−</button><input type="number" data-k="${k}" id="ins${k.toUpperCase()}" min="${min}" max="${max}" value="${v}"><button type="button" data-d="1" data-k="${k}" aria-label="больше">+</button></div></div>`;
    ins.innerHTML=`<div class="ins-name"><input class="textin" id="insName" value="${esc(f.name)}" maxlength="48" aria-label="Имя выделенного кадра"></div>
      <div class="grid4">${stp('x','X',f.x,0,S.imgW-1)}${stp('y','Y',f.y,0,S.imgH-1)}${stp('w','W',f.w,1,S.imgW)}${stp('h','H',f.h,1,S.imgH)}</div>
      <div class="row"><button class="btn ghost grow" id="insDup"><svg class="ic"><use href="#i-copy"/></svg>Дублировать</button>
      <button class="btn ghost danger" id="insDel" data-tip="Удалить кадр" aria-label="Удалить кадр"><svg class="ic"><use href="#i-trash"/></svg></button></div>`;
  }else{
    ins.dataset.fid='';
    if(S.sel.size>1){
      ins.innerHTML=`<p class="hintline">Выбрано кадров: <b style="color:var(--amber)">${S.sel.size}</b>. Тяните любой из них, чтобы двигать группу.</p>
        <div class="row"><button class="btn ghost grow" id="insDup"><svg class="ic"><use href="#i-copy"/></svg>Дублировать</button>
        <button class="btn ghost danger" id="insDel"><svg class="ic"><use href="#i-trash"/></svg>Удалить</button></div>`;
    }else{
      ins.innerHTML=`<p class="hintline">Кликните по кадру на холсте или в списке. <b style="color:var(--cyan)">B</b> — рисовать новые рамки, тяга по пустому месту — рамка выделения.</p>`;
    }
  }
}
function updateInspectorLive(){
  if(S.sel.size!==1)return;
  const f=S.frames.find(f=>S.sel.has(f.id));if(!f)return;
  for(const k of['x','y','w','h']){const el=$('ins'+k.toUpperCase());
    if(el&&document.activeElement!==el)el.value=f[k];}
}
function applyInsNumber(input){
  if(S.sel.size!==1)return;
  const f=S.frames.find(f=>S.sel.has(f.id));if(!f)return;
  const k=input.dataset.k;let v=parseInt(input.value,10);
  if(!Number.isFinite(v)){input.value=f[k];return;}
  if(k==='x')v=clamp(v,0,S.imgW-f.w);
  if(k==='y')v=clamp(v,0,S.imgH-f.h);
  if(k==='w')v=clamp(v,1,S.imgW-f.x);
  if(k==='h')v=clamp(v,1,S.imgH-f.y);
  input.value=v;
  if(f[k]!==v)mutate(()=>{f[k]=v;},'ins:'+k);
}
/* делегирование списка */
const flist=$('flist');
flist.addEventListener('click',e=>{
  const row=e.target.closest('.frow');if(!row)return;
  const id=+row.dataset.id,f=S.frames.find(f=>f.id===id);if(!f)return;
  if(e.target.closest('.fdel')){
    mutate(()=>{S.frames=S.frames.filter(x=>x.id!==id);pruneAnims();S.sel.delete(id);});
    toast('Кадр удалён','ok',{label:'Отменить',fn:undo});return;
  }
  if(e.target.closest('.fname')||e.target.closest('.grip'))return;
  if(e.shiftKey||e.ctrlKey||e.metaKey){S.sel.has(id)?S.sel.delete(id):S.sel.add(id);}
  else S.sel=new Set([id]);
  selUI();centerOnFrame(f);
});
flist.addEventListener('focusin',e=>{
  const inp=e.target.closest('.fname');if(!inp)return;
  inp.dataset.orig=inp.value;
  const id=+inp.closest('.frow').dataset.id;
  if(!S.sel.has(id)){S.sel=new Set([id]);selUI();}
});
flist.addEventListener('keydown',e=>{
  const inp=e.target.closest('.fname');if(!inp)return;
  if(e.key==='Enter')inp.blur();
  if(e.key==='Escape'){inp.value=inp.dataset.orig||inp.value;inp.blur();}
});
flist.addEventListener('change',e=>{
  const inp=e.target.closest('.fname');if(!inp)return;
  const id=+inp.closest('.frow').dataset.id,f=S.frames.find(f=>f.id===id);
  const v=inp.value.trim();
  if(f&&v&&v!==f.name)mutate(()=>{f.name=v;});
  else if(f)inp.value=f.name;
});
/* drag-to-reorder */
let dragId=0;
flist.addEventListener('dragstart',e=>{
  const grip=e.target.closest('.grip');if(!grip||grip.classList.contains('off')){e.preventDefault();return;}
  dragId=+grip.closest('.frow').dataset.id;
  e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',String(dragId));
});
flist.addEventListener('dragover',e=>{
  if(!dragId)return;e.preventDefault();
  const row=e.target.closest('.frow');if(!row)return;
  const r=row.getBoundingClientRect(),below=e.clientY>r.top+r.height/2;
  document.querySelectorAll('.frow.drop-above,.frow.drop-below').forEach(x=>x.classList.remove('drop-above','drop-below'));
  row.classList.add(below?'drop-below':'drop-above');
});
flist.addEventListener('drop',e=>{
  if(!dragId)return;e.preventDefault();
  const row=e.target.closest('.frow');if(!row)return;
  const targetId=+row.dataset.id;if(targetId===dragId)return;
  const r=row.getBoundingClientRect(),below=e.clientY>r.top+r.height/2;
  mutate(()=>{
    const from=S.frames.findIndex(f=>f.id===dragId);
    const[moved]=S.frames.splice(from,1);
    let to=S.frames.findIndex(f=>f.id===targetId);
    if(below)to++;
    S.frames.splice(to,0,moved);
  });
  dragId=0;
});
flist.addEventListener('dragend',()=>{dragId=0;
  document.querySelectorAll('.frow.drop-above,.frow.drop-below').forEach(x=>x.classList.remove('drop-above','drop-below'));});
/* инспектор: делегирование */
const ins=$('inspector');
ins.addEventListener('click',e=>{
  if(e.target.closest('#insDup')){duplicateSel();return;}
  if(e.target.closest('#insDel')){deleteSel();return;}
});
ins.addEventListener('change',e=>{
  const t=e.target;
  if(t.id==='insName'){
    if(S.sel.size!==1)return;
    const f=S.frames.find(f=>S.sel.has(f.id));const v=t.value.trim();
    if(f&&v&&v!==f.name)mutate(()=>{f.name=v;});else if(f)t.value=f.name;
    return;
  }
  if(t.matches('input[data-k]'))applyInsNumber(t);
});
ins.addEventListener('focusin',e=>{if(e.target.id==='insName')e.target.dataset.orig=e.target.value;});
ins.addEventListener('keydown',e=>{
  if(e.target.id==='insName'&&e.key==='Escape'){e.target.value=e.target.dataset.orig||e.target.value;e.target.blur();}
});
/* степперы: клик + удержание */
function stepBtn(b){
  const wrap=b.closest('.stepper'),input=wrap.querySelector('input');
  const min=+input.min||0,max=+input.max||4096;
  let v=parseInt(input.value,10);if(!Number.isFinite(v))v=min;
  v=clamp(v+ +b.dataset.d,min,max);
  if(v===+input.value)return;
  input.value=v;
  if(input.dataset.k)applyInsNumber(input);
  else{S.slice[input.id]=v;updateSliceInfo();vpDirty=true;}
}
let holdT=null,holdI=null,heldFired=false;
function bindSteppers(container){
  container.addEventListener('pointerdown',e=>{
    const b=e.target.closest('button[data-d]');if(!b)return;
    heldFired=false;
    holdT=setTimeout(()=>{holdI=setInterval(()=>{heldFired=true;stepBtn(b);},110);},400);
  });
  container.addEventListener('click',e=>{
    const b=e.target.closest('button[data-d]');if(!b)return;
    if(heldFired){heldFired=false;return;}
    stepBtn(b);
  });
}
window.addEventListener('pointerup',()=>{clearTimeout(holdT);clearInterval(holdI);holdT=holdI=null;
  setTimeout(()=>heldFired=false,0);});
bindSteppers($('pSlice'));bindSteppers(ins);
for(const k of SLICE_IDS)$(k).addEventListener('change',e=>{
  const min=+e.target.min,max=+e.target.max;
  let v=parseInt(e.target.value,10);
  if(!Number.isFinite(v))v=S.slice[k];
  v=clamp(v,min,max);e.target.value=v;
  S.slice[k]=v;updateSliceInfo();vpDirty=true;
});
/* операции над выделением */
function pruneAnims(){const ids=new Set(S.frames.map(f=>f.id));
  for(const a of S.anims)if(a.id!=='all')a.frames=a.frames.filter(id=>ids.has(id));}
function deleteSel(){
  if(!S.sel.size){toast('Нечего удалять — выделите кадры','info');return;}
  const n=S.sel.size;
  mutate(()=>{S.frames=S.frames.filter(f=>!S.sel.has(f.id));pruneAnims();S.sel.clear();});
  toast(`Удалено кадров: ${n}`,'ok',{label:'Отменить',fn:undo});
}
function duplicateSel(){
  if(!S.sel.size){toast('Выделите кадры для дублирования','info');return;}
  const off=S.snap?S.slice.cw:4;
  mutate(()=>{
    const fresh=[];
    for(const id of S.sel){const f=S.frames.find(f=>f.id===id);if(!f)continue;
      fresh.push({id:nid(),name:f.name+'_copy',x:clamp(f.x+off,0,S.imgW-f.w),y:f.y,w:f.w,h:f.h});}
    S.frames.push(...fresh);S.sel=new Set(fresh.map(f=>f.id));
  });
  toast('Кадры продублированы','ok');
}
function selectAll(){if(!S.frames.length)return;S.sel=new Set(S.frames.map(f=>f.id));selUI();}
$('selAll').onclick=selectAll;
$('selNone').onclick=()=>{S.sel.clear();selUI();};
$('delSel').onclick=deleteSel;
$('clearAll').onclick=()=>{
  if(!S.frames.length)return;
  const n=S.frames.length;
  mutate(()=>{S.frames=[];pruneAnims();S.sel.clear();});
  toast(`Удалены все кадры (${n})`,'ok',{label:'Отменить',fn:undo});
};
$('sortNames').onclick=()=>{
  mutate(()=>{S.frames.sort((a,b)=>a.name.localeCompare(b.name,'ru',{numeric:true}));});
  toast('Кадры отсортированы по имени','ok');
};
$('fsearch').addEventListener('input',e=>{S.q=e.target.value;rebuildList();});
$('btnSlice').onclick=()=>doSlice(false);
$('btnSliceAdd').onclick=()=>doSlice(true);
$('btnAuto').onclick=autoDetect;

/* ═══════════ анимации / предпросмотр ═══════════ */
function getSeq(){
  if(seqCache)return seqCache;
  const anim=S.anims.find(a=>a.id===S.activeAnim)||S.anims[0];
  const map=new Map(S.frames.map(f=>[f.id,f]));
  const frames=anim.id==='all'?S.frames.slice():anim.frames.map(id=>map.get(id)).filter(Boolean);
  seqCache={anim,frames};return seqCache;
}
function setPlaying(v){
  PV.playing=v;
  const b=$('pvPlay');
  b.querySelector('use').setAttribute('href',v?'#i-pause':'#i-play');
  b.querySelector('span').textContent=v?'Пауза':'Пуск';
}
function togglePlay(){
  const{anim,frames}=getSeq();
  if(!frames.length)return;
  if(!PV.playing&&anim.mode==='once'&&PV.idx>=frames.length-1){PV.idx=0;PV.t=0;PV.dir=1;}
  setPlaying(!PV.playing);updatePvMeta();pvDirty=true;
}
function advance(dir,anim,n){
  if(anim.mode==='ping'&&n>1){
    let ni=PV.idx+dir*PV.dir;
    if(ni>=n){PV.dir=-1;ni=n-2;}
    else if(ni<0){PV.dir=1;ni=1;}
    PV.idx=ni;
  }else if(anim.mode==='once'){
    if(PV.idx+dir>=n){PV.idx=n-1;setPlaying(false);}
    else PV.idx=Math.max(0,PV.idx+dir);
  }else PV.idx=(PV.idx+dir+n)%n;
  updatePvMeta();
}
function stepManual(d){
  const{frames}=getSeq();if(!frames.length)return;
  setPlaying(false);
  PV.idx=(PV.idx+d+frames.length)%frames.length;PV.t=0;PV.dir=1;
  updatePvMeta();pvDirty=true;
}
function updatePvMeta(){
  const{anim,frames}=getSeq();
  $('pvCount').textContent=frames.length?`${PV.idx+1} / ${frames.length}`:'—';
  $('pvName').textContent=anim.name;
  const strip=$('strip');
  strip.querySelectorAll('.fchip').forEach((c,i)=>c.classList.toggle('cur',i===PV.idx));
  const cur=strip.querySelector('.fchip.cur');
  if(cur&&PV.playing){
    const l=cur.offsetLeft-strip.offsetLeft,r=l+cur.offsetWidth;
    if(l<strip.scrollLeft)strip.scrollLeft=l-4;
    else if(r>strip.scrollLeft+strip.clientWidth)strip.scrollLeft=r-strip.clientWidth+4;
  }
}
function rebuildStrip(){
  const{frames}=getSeq();
  const strip=$('strip');strip.innerHTML='';
  const cap=Math.min(frames.length,300);
  const idxOf=new Map(S.frames.map((f,i)=>[f.id,i]));
  for(let i=0;i<cap;i++){
    const b=document.createElement('button');b.className='fchip';b.dataset.i=i;
    b.textContent=idxOf.get(frames[i].id);b.title=frames[i].name;
    strip.appendChild(b);
  }
  if(frames.length>cap){const s=document.createElement('span');s.className='more';
    s.textContent=`+${frames.length-cap}`;strip.appendChild(s);}
  updatePvMeta();
}
$('strip').addEventListener('click',e=>{
  const c=e.target.closest('.fchip');if(!c)return;
  PV.idx=+c.dataset.i;PV.t=0;PV.dir=1;updatePvMeta();pvDirty=true;
});
function rebuildAnimUI(){
  const sel=$('animSel');sel.innerHTML='';
  for(const a of S.anims){const o=document.createElement('option');o.value=a.id;o.textContent=a.name;sel.appendChild(o);}
  sel.value=S.activeAnim;
  const anim=S.anims.find(a=>a.id===S.activeAnim)||S.anims[0];
  const nameInp=$('animName');
  if(document.activeElement!==nameInp){nameInp.value=anim.id==='all'?'':anim.name;}
  nameInp.disabled=anim.id==='all';
  nameInp.placeholder=anim.id==='all'?'Все кадры листа':'Название анимации';
  $('animDel').disabled=anim.id==='all';
  $('fps').value=anim.fps;paintRange($('fps'));$('fpsOut').textContent=anim.fps+' fps';
  document.querySelectorAll('#modeSeg button').forEach(b=>b.classList.toggle('on',b.dataset.mode===anim.mode));
  const{frames}=getSeq();
  PV.idx=clamp(PV.idx,0,Math.max(0,frames.length-1));
  $('pvPlay').disabled=!frames.length;
  $('pvPrev').disabled=!frames.length;$('pvNext').disabled=!frames.length;$('pvReset').disabled=!frames.length;
  rebuildStrip();
}
$('animSel').addEventListener('change',e=>{
  S.activeAnim=isNaN(+e.target.value)?e.target.value:+e.target.value;
  seqCache=null;PV.idx=0;PV.t=0;PV.dir=1;
  rebuildAnimUI();pvDirty=true;
});
$('animNew').onclick=()=>{
  if(!S.sel.size){toast('Выделите кадры на холсте или в списке — из них соберётся анимация','info');return;}
  const ordered=S.frames.filter(f=>S.sel.has(f.id)).map(f=>f.id);
  let n=S.anims.length,name='Анимация '+n;
  while(S.anims.some(a=>a.name===name))name+='′';
  mutate(()=>{const a={id:nid(),name,fps:10,mode:'loop',frames:ordered};S.anims.push(a);S.activeAnim=a.id;});
  PV.idx=0;PV.t=0;setPlaying(true);
  toast(`Анимация «${name}»: ${ordered.length} кадров`,'ok');
};
$('animDel').onclick=()=>{
  const anim=S.anims.find(a=>a.id===S.activeAnim);
  if(!anim||anim.id==='all')return;
  mutate(()=>{S.anims=S.anims.filter(a=>a.id!==anim.id);S.activeAnim='all';});
  toast(`Анимация «${anim.name}» удалена`,'ok',{label:'Отменить',fn:undo});
};
$('animName').addEventListener('change',e=>{
  const anim=S.anims.find(a=>a.id===S.activeAnim);
  if(!anim||anim.id==='all')return;
  const v=e.target.value.trim();
  if(v&&v!==anim.name)mutate(()=>{anim.name=v;});else e.target.value=anim.name;
});
$('animName').addEventListener('focus',e=>e.target.dataset.orig=e.target.value);
$('animName').addEventListener('keydown',e=>{
  if(e.key==='Enter')e.target.blur();
  if(e.key==='Escape'){e.target.value=e.target.dataset.orig||'';e.target.blur();}
});
$('fps').addEventListener('input',e=>{
  const anim=S.anims.find(a=>a.id===S.activeAnim)||S.anims[0];
  anim.fps=+e.target.value;$('fpsOut').textContent=anim.fps+' fps';paintRange(e.target);
});
$('fps').addEventListener('change',()=>{commit('fps');updateExport();});
$('pvScale').addEventListener('input',e=>{
  PV.scale=+e.target.value;$('scaleOut').textContent='×'+PV.scale;paintRange(e.target);pvDirty=true;
});
document.querySelectorAll('#modeSeg button').forEach(b=>b.onclick=()=>{
  const anim=S.anims.find(a=>a.id===S.activeAnim)||S.anims[0];
  if(anim.mode===b.dataset.mode)return;
  mutate(()=>{anim.mode=b.dataset.mode;PV.dir=1;});
});
function setBg(bg){
  PV.bg=bg;pvDirty=true;
  document.querySelectorAll('#bgSeg button').forEach(b=>b.classList.toggle('on',b.dataset.bg===bg));
  $('colorWell').classList.toggle('on',bg==='color');
}
document.querySelectorAll('#bgSeg button').forEach(b=>b.onclick=()=>setBg(b.dataset.bg));
$('pvColor').addEventListener('input',e=>{PV.color=e.target.value;setBg('color');});
$('onion').addEventListener('change',e=>{PV.onion=e.target.checked;pvDirty=true;});
$('pvPlay').onclick=togglePlay;
$('pvPrev').onclick=()=>stepManual(-1);
$('pvNext').onclick=()=>stepManual(1);
$('pvReset').onclick=()=>{PV.idx=0;PV.t=0;PV.dir=1;updatePvMeta();pvDirty=true;};
function drawPreview(){
  const w=pv._w||0,h=pv._h||0;if(!w||!h)return;
  const d=dprOf();pctx.setTransform(d,0,0,d,0,0);
  if(PV.bg==='checker'){pctx.fillStyle=pCheck;pctx.fillRect(0,0,w,h);}
  else{pctx.fillStyle=PV.bg==='dark'?'#0b0d18':PV.color;pctx.fillRect(0,0,w,h);}
  const{frames}=getSeq();
  pctx.imageSmoothingEnabled=false;
  if(!frames.length){
    pctx.fillStyle='#5b6890';pctx.font='600 12px Consolas,monospace';pctx.textAlign='center';
    pctx.fillText('нет кадров',w/2,h/2+4);pctx.textAlign='left';return;
  }
  const f=frames[clamp(PV.idx,0,frames.length-1)];
  const scale=Math.max(1,Math.min(PV.scale,Math.floor(Math.min((w-14)/f.w,(h-14)/f.h))||1));
  const dw=f.w*scale,dh=f.h*scale,dx=Math.round((w-dw)/2),dy=Math.round((h-dh)/2);
  if(PV.onion&&frames.length>1){
    const pf=frames[(PV.idx-1+frames.length)%frames.length];
    pctx.globalAlpha=.28;
    pctx.drawImage(S.img,pf.x,pf.y,pf.w,pf.h,Math.round((w-pf.w*scale)/2),Math.round((h-pf.h*scale)/2),pf.w*scale,pf.h*scale);
    pctx.globalAlpha=1;
  }
  try{pctx.drawImage(S.img,f.x,f.y,f.w,f.h,dx,dy,dw,dh);}catch(_){}
}
function paintRange(r){
  const p=(r.value-r.min)/(r.max-r.min)*100;
  r.style.background=`linear-gradient(90deg,var(--cyan) 0%,var(--deep) ${p}%,var(--bg3) ${p}%) center/100% 4px no-repeat`;
}

/* ═══════════ экспорт / импорт ═══════════ */
function uniqueNames(frames){
  const used=new Set();
  return frames.map((f,i)=>{
    let n=(f.name||'').trim()||('frame_'+i);const base=n;let k=2;
    while(used.has(n))n=base+'_'+(k++);
    used.add(n);return n;
  });
}
function buildExport(fmt,subset){
  const names=uniqueNames(S.frames);
  const nameOf=new Map(S.frames.map((f,i)=>[f.id,names[i]]));
  const idxs=subset.map(f=>S.frames.indexOf(f));
  const meta={app:'SpriteMark',version:'1.0',image:S.imgName,size:{w:S.imgW,h:S.imgH},format:'RGBA8888',scale:'1'};
  if(fmt==='hash'){
    const fr={};
    subset.forEach((f,k)=>{fr[names[idxs[k]]]={frame:{x:f.x,y:f.y,w:f.w,h:f.h},rotated:false,trimmed:false,
      spriteSourceSize:{x:0,y:0,w:f.w,h:f.h},sourceSize:{w:f.w,h:f.h},pivot:{x:.5,y:.5}};});
    return JSON.stringify({frames:fr,meta},null,2);
  }
  if(fmt==='array'){
    const fr=subset.map((f,k)=>({filename:names[idxs[k]],frame:{x:f.x,y:f.y,w:f.w,h:f.h},rotated:false,trimmed:false,
      spriteSourceSize:{x:0,y:0,w:f.w,h:f.h},sourceSize:{w:f.w,h:f.h}}));
    return JSON.stringify({frames:fr,meta},null,2);
  }
  if(fmt==='css'){
    const used=new Set();
    let out=`/* SpriteMark · ${S.imgName} · ${S.imgW}×${S.imgH} */\n.sm-sprite{background-image:url('${S.imgName}');background-repeat:no-repeat;display:inline-block;}\n`;
    subset.forEach((f,k)=>{
      let n='sm-'+names[idxs[k]].replace(/[^a-zA-Z0-9_-]+/g,'-');const base=n;let c=2;
      while(used.has(n))n=base+'-'+(c++);used.add(n);
      out+=`.${n}{width:${f.w}px;height:${f.h}px;background-position:-${f.x}px -${f.y}px;}\n`;
    });
    return out;
  }
  const animations={};
  for(const a of S.anims){
    if(a.id==='all'||!a.frames.length)continue;
    animations[a.name]={frames:a.frames.map(id=>nameOf.get(id)).filter(Boolean),fps:a.fps,mode:a.mode};
  }
  return JSON.stringify({image:S.imgName,size:{w:S.imgW,h:S.imgH},
    frames:subset.map((f,k)=>({name:names[idxs[k]],x:f.x,y:f.y,w:f.w,h:f.h})),animations},null,2);
}
function hlJSON(src){
  const re=/("(?:\\.|[^"\\])*")(\s*:)?|(-?\d+(?:\.\d+)?)|\b(true|false|null)\b/g;
  let out='',last=0,m;
  while((m=re.exec(src))){
    out+=esc(src.slice(last,m.index));
    if(m[1]!==undefined)out+=m[2]!==undefined?`<span class="jk">${esc(m[1])}</span>${esc(m[2])}`:`<span class="js">${esc(m[1])}</span>`;
    else if(m[3]!==undefined)out+=`<span class="jn">${m[3]}</span>`;
    else out+=`<span class="jb">${m[0]}</span>`;
    last=re.lastIndex;
  }
  return out+esc(src.slice(last));
}
function updateExport(){
  const fmt=$('fmtSel').value;
  const LIM=200,full=S.frames.length,subset=full>LIM?S.frames.slice(0,LIM):S.frames;
  const txt=buildExport(fmt,subset);
  $('codeOut').innerHTML=fmt==='css'?esc(txt):hlJSON(txt);
  const note=$('codeNote');
  if(full>LIM){note.hidden=false;note.textContent=`Предпросмотр: первые ${LIM} из ${full} кадров. «Скачать» и «Копировать» отдают полный файл.`;}
  else note.hidden=true;
}
const updateExportD=debounce(updateExport,120);
$('fmtSel').addEventListener('change',updateExport);
$('btnDownload').onclick=()=>{
  const fmt=$('fmtSel').value;
  const txt=buildExport(fmt,S.frames);
  const base=S.imgName.replace(/\.[^.]+$/,'')||'sprites';
  const blob=new Blob([txt],{type:fmt==='css'?'text/css':'application/json'});
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);
  a.download=base+(fmt==='css'?'.css':'.json');a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),3000);
  toast(`Сохранено: ${a.download}`,'ok');
};
$('btnCopy').onclick=async()=>{
  const txt=buildExport($('fmtSel').value,S.frames);
  try{await navigator.clipboard.writeText(txt);toast('Разметка скопирована в буфер','ok');}
  catch(_){
    try{const ta=document.createElement('textarea');ta.value=txt;ta.style.position='fixed';ta.style.opacity='0';
      document.body.appendChild(ta);ta.select();document.execCommand('copy');ta.remove();
      toast('Разметка скопирована в буфер','ok');}
    catch(e){toast('Не удалось скопировать — используйте «Скачать»','err');}
  }
};
$('btnImport').onclick=()=>$('fileJson').click();
$('fileJson').addEventListener('change',e=>{
  const f=e.target.files[0];e.target.value='';
  if(f)f.text().then(importJSON).catch(()=>toast('Ошибка чтения JSON','err'));
});
function importJSON(text){
  try{
    const j=JSON.parse(text);
    let items=null;
    if(Array.isArray(j.frames))items=j.frames.map(f=>({name:f.filename||f.name,r:f.frame||f}));
    else if(j.frames&&typeof j.frames==='object')items=Object.entries(j.frames).map(([k,v])=>({name:k,r:v.frame||v}));
    if(!items)throw new Error('не найден блок frames');
    const frames=[];
    for(const it of items){
      const r=it.r;
      const x=Math.round(+r.x),y=Math.round(+r.y),w=Math.round(+r.w),h=Math.round(+r.h);
      if(![x,y,w,h].every(Number.isFinite)||w<1||h<1)continue;
      frames.push({id:nid(),name:String(it.name||'frame_'+frames.length),x:Math.max(0,x),y:Math.max(0,y),w,h});
    }
    if(!frames.length)throw new Error('нет корректных кадров');
    const byName=new Map(frames.map(f=>[f.name,f.id]));
    const anims=[S.anims[0]];
    const src=j.animations;
    if(src){
      const entries=Array.isArray(src)?src.map(a=>[a.name,a]):Object.entries(src);
      for(const[nm,a]of entries){
        if(!a||!Array.isArray(a.frames))continue;
        const ids=a.frames.map(n=>byName.get(n)).filter(Boolean);
        if(ids.length)anims.push({id:nid(),name:String(nm||'anim'),fps:clamp(Math.round(+a.fps)||10,1,60),
          mode:['loop','ping','once'].includes(a.mode)?a.mode:'loop',frames:ids});
      }
    }
    mutate(()=>{S.frames=frames;S.anims=anims;S.activeAnim=anims.length>1?anims[1].id:'all';S.sel.clear();});
    PV.idx=0;PV.t=0;
    if(j.meta&&j.meta.size&&(j.meta.size.w!==S.imgW||j.meta.size.h!==S.imgH))
      toast(`Внимание: размер листа в JSON (${j.meta.size.w}×${j.meta.size.h}) ≠ текущему (${S.imgW}×${S.imgH})`,'info');
    toast(`Импортировано кадров: ${frames.length}`,'ok');
  }catch(err){toast('Импорт не удался: '+err.message,'err');}
}

/* ═══════════ панель инструментов / шапка ═══════════ */
document.querySelectorAll('[data-tool]').forEach(b=>b.onclick=()=>setTool(b.dataset.tool));
$('zoomIn').onclick=()=>zoomAt(1.25,(view._w||1)/2,(view._h||1)/2);
$('zoomOut').onclick=()=>zoomAt(.8,(view._w||1)/2,(view._h||1)/2);
$('zoomFit').onclick=()=>fitView();
$('zoomPct').onclick=zoom100;
function bindToggle(id,key){$(id).onclick=()=>{S[key]=!S[key];$(id).classList.toggle('on',S[key]);vpDirty=true;};}
bindToggle('tGrid','showGrid');bindToggle('tLabels','showLabels');
bindToggle('tChecker','showChecker');bindToggle('tSnap','snap');
$('btnUndo').onclick=undo;$('btnRedo').onclick=redo;
$('btnOpen').onclick=()=>$('fileImg').click();
$('fileImg').addEventListener('change',e=>{const f=e.target.files[0];e.target.value='';loadFile(f);});
$('btnDemo').onclick=()=>{
  const d=makeDemo();loadImage(d.canvas,d.name,d);
  toast('Демо-лист восстановлен: 32 кадра, 6 анимаций','ok');
};
/* модалка */
let lastFocus=null;
function openModal(){lastFocus=document.activeElement;$('modal').hidden=false;$('modalClose').focus();}
function closeModal(){$('modal').hidden=true;if(lastFocus&&lastFocus.focus)lastFocus.focus();}
$('btnHelp').onclick=openModal;
$('modalClose').onclick=closeModal;
$('mback').onclick=closeModal;
/* drag & drop */
let dragDepth=0;
window.addEventListener('dragenter',e=>{
  if(![...e.dataTransfer.types].includes('Files'))return;
  dragDepth++;$('dropOverlay').hidden=false;
});
window.addEventListener('dragleave',()=>{dragDepth=Math.max(0,dragDepth-1);if(!dragDepth)$('dropOverlay').hidden=true;});
window.addEventListener('dragover',e=>e.preventDefault());
window.addEventListener('drop',e=>{
  e.preventDefault();dragDepth=0;$('dropOverlay').hidden=true;
  const f=e.dataTransfer.files[0];if(f)loadFile(f);
});

/* ═══════════ синхронизация ═══════════ */
function syncAll(){
  seqCache=null;
  $('fileName').textContent=S.imgName;$('fileName').title=S.imgName;
  $('fileDims').textContent=`${S.imgW}×${S.imgH}`;
  $('fileFrames').textContent=S.frames.length+' кадр.';
  rebuildList();rebuildInspector();updateBulk();updateStSel();
  rebuildAnimUI();updateSliceInfo();updateExportD();
  updateUndoBtns();vpDirty=true;pvDirty=true;
}

/* ═══════════ главный цикл ═══════════ */
function tick(ts){
  const dt=Math.min((ts-lastTs)/1000||0,.1);lastTs=ts;
  if(va){
    let t=(ts-va.t0)/va.dur;
    if(t>=1){S.zoom=va.to.z;S.panX=va.to.px;S.panY=va.to.py;va=null;}
    else{const e=1-Math.pow(1-t,3);
      S.zoom=va.from.z+(va.to.z-va.from.z)*e;
      S.panX=va.from.px+(va.to.px-va.from.px)*e;
      S.panY=va.from.py+(va.to.py-va.from.py)*e;}
    vpDirty=true;zoomUI();
  }
  if(PV.playing){
    const{anim,frames}=getSeq();
    if(frames.length){
      PV.t+=dt;const spf=1/Math.max(1,anim.fps);let guard=0;
      while(PV.t>=spf&&guard++<8&&PV.playing){PV.t-=spf;advance(1,anim,frames.length);}
      pvDirty=true;
    }
  }
  if(vpDirty){vpDirty=false;drawView();}
  if(pvDirty){pvDirty=false;drawPreview();}
  requestAnimationFrame(tick);
}

/* ═══════════ старт ═══════════ */
sizeCanvas(view);sizeCanvas(pv);
paintRange($('fps'));paintRange($('pvScale'));
setTool('select');setBg('checker');
const demo=makeDemo();
loadImage(demo.canvas,demo.name,demo);
toast('Демо-лист: 32 кадра · 6 анимаций. Откройте свой PNG или перетащите файл сюда.','info');
requestAnimationFrame(tick);
})();
