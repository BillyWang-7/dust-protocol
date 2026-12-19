/* ============================================================
   DUST PROTOCOL — procedural canvas textures & materials
   ============================================================ */
function seeded(seed) {
  let s = seed >>> 0;
  return function () {
    s |= 0; s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function canvasTex(w, h, draw, opt = {}) {
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  draw(ctx, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (opt.repeat !== false) { t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping; }
  t.anisotropy = 16;
  t.needsUpdate = true;
  return t;
}

function bumpFromTexture(tex, contrast = 1.8, brightness = 1.04) {
  const src = tex.image;
  const c = makeCanvas(src.width, src.height);
  const ctx = c.getContext('2d');
  ctx.filter = `grayscale(1) contrast(${contrast}) brightness(${brightness})`;
  ctx.drawImage(src, 0, 0);
  ctx.filter = 'none';
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8; t.needsUpdate = true;
  return t;
}

function speckle(ctx, w, h, count, alpha, rng, light = false) {
  for (let i = 0; i < count; i++) {
    const x = rng() * w, y = rng() * h, s = 1 + rng() * 2.2;
    if (light) ctx.fillStyle = `rgba(255,244,220,${alpha * (0.4 + rng() * 0.6)})`;
    else ctx.fillStyle = `rgba(40,25,12,${alpha * (0.4 + rng() * 0.6)})`;
    ctx.fillRect(x, y, s, s);
  }
}

const TEX = {};

function buildTextures() {
  // Sun-bleached stone, cool seams, and quiet ground pattern.
  // Deterministic hand-laid courses instead of uniform high-contrast brickwork.
  TEX.sandstone=canvasTex(512,512,(ctx,w,h)=>{
    const rng=seeded(187);
    ctx.fillStyle='#907b67';ctx.fillRect(0,0,w,h);
    for(let r=0;r<7;r++){
      const y=r*h/7, hh=h/7;
      let x=r%2?-43:-11;
      for(let i=0;x<w;i++){
        const ww=94+rng()*63, k=65+rng()*10;
        ctx.fillStyle='hsl('+(27+rng()*9)+','+(16+rng()*10)+'%,'+k+'%)';
        ctx.beginPath();
        ctx.moveTo(x+3,y+9);ctx.lineTo(x+10,y+3);ctx.lineTo(x+ww-9,y+3);
        ctx.lineTo(x+ww-2,y+10);ctx.lineTo(x+ww-3,y+hh-8);
        ctx.lineTo(x+ww-11,y+hh-2);ctx.lineTo(x+9,y+hh-2);
        ctx.lineTo(x+3,y+hh-10);ctx.closePath();ctx.fill();
        const wash=ctx.createLinearGradient(0,y,0,y+hh);
        wash.addColorStop(0,'rgba(254,240,216,.22)');wash.addColorStop(1,'rgba(82,67,54,.12)');
        ctx.save();ctx.clip();ctx.fillStyle=wash;ctx.fillRect(x,y,ww,hh);ctx.restore();
        ctx.fillStyle='rgba(255,242,215,.18)';ctx.fillRect(x+11,y+6,ww-25,2);
        for(let n=0;n<14;n++){ctx.fillStyle=n%2?'rgba(95,73,51,.12)':'rgba(248,232,205,.14)';ctx.fillRect(x+12+rng()*(ww-22),y+8+rng()*(hh-16),2+rng()*9,1);}
        x+=ww;
      }
    }
    speckle(ctx,w,h,1500,.12,rng);speckle(ctx,w,h,900,.11,rng,true);
  });

  TEX.plaster=canvasTex(512,512,(ctx,w,h)=>{
    const rng=seeded(329);
    ctx.fillStyle='#d4c5ad';ctx.fillRect(0,0,w,h);
    for(let i=0;i<24;i++){
      const x=rng()*w,y=rng()*h,rad=38+rng()*124;
      const g=ctx.createRadialGradient(x,y,3,x,y,rad);
      g.addColorStop(0,i%3?'rgba(143,111,83,.12)':'rgba(247,242,224,.21)');
      g.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=g;ctx.fillRect(x-rad,y-rad,rad*2,rad*2);
    }
    for(let i=0;i<45;i++){
      const x=rng()*w,y=rng()*h;
      ctx.strokeStyle=i%3?'rgba(121,93,72,.09)':'rgba(247,233,204,.19)';ctx.lineWidth=.9+rng()*2;
      ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo(x+8,y+10,x+28+rng()*41,y+21);ctx.stroke();
    }
    // Scattered flakes remain light enough not to mask darker actor silhouettes.
    for(let i=0;i<5;i++){
      const x=rng()*w,y=rng()*h;
      ctx.fillStyle='rgba(132,111,86,.17)';ctx.beginPath();ctx.moveTo(x,y);
      ctx.lineTo(x+31,y-2);ctx.lineTo(x+47,y+11);ctx.lineTo(x+26,y+18);
      ctx.lineTo(x+4,y+17);ctx.closePath();ctx.fill();
    }
    speckle(ctx,w,h,1800,.08,rng);speckle(ctx,w,h,1000,.13,rng,true);
  });

  TEX.floor=canvasTex(512,512,(ctx,w,h)=>{
    const rng=seeded(422);
    ctx.fillStyle='#948171';ctx.fillRect(0,0,w,h);
    for(let r=0;r<6;r++){
      const y=r*h/6, hh=h/6;let x=(r%2)*-51-15;
      for(;x<w;){
        const ww=79+rng()*67, l=60+rng()*11;
        ctx.fillStyle='hsl('+(27+rng()*12)+',20%,'+l+'%)';
        ctx.beginPath();ctx.moveTo(x+2,y+12);ctx.lineTo(x+9,y+3);ctx.lineTo(x+ww-13,y+3);
        ctx.lineTo(x+ww-2,y+10);ctx.lineTo(x+ww-3,y+hh-7);ctx.lineTo(x+ww-11,y+hh-2);
        ctx.lineTo(x+6,y+hh-2);ctx.closePath();ctx.fill();
        ctx.strokeStyle='rgba(243,227,191,.20)';
        ctx.beginPath();ctx.moveTo(x+12,y+5);ctx.lineTo(x+ww-15,y+5);ctx.stroke();
        ctx.fillStyle='rgba(120,101,78,.14)';ctx.fillRect(x+8,y+hh-10,ww-17,3);x+=ww;
      }
    }
    speckle(ctx,w,h,2500,.12,rng);speckle(ctx,w,h,1100,.11,rng,true);
  });

  TEX.kitWeave=canvasTex(64,64,(ctx,w,h)=>{
    ctx.fillStyle='#777';ctx.fillRect(0,0,w,h);
    for(let y=0;y<h;y+=4)for(let x=0;x<w;x+=4){
      ctx.fillStyle=((x+y)/4)%2===0?'#8c8c8c':'#616161';
      ctx.fillRect(x,y,3,2);
    }
  });


  /* ---------- wooden crate ---------- */
  TEX.crateWood = canvasTex(256, 256, (ctx, w, h) => {
    const rng = seeded(404);
    ctx.fillStyle = '#8c5c34'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = `hsl(${27 + rng() * 5},${38 + rng() * 10}%,${34 + rng() * 10}%)`;
      ctx.fillRect(i * 43, 0, 41, h);
      ctx.fillStyle = 'rgba(40,22,10,.5)'; ctx.fillRect(i * 43 + 41, 0, 2, h);
      for (let g = 0; g < 10; g++) {
        ctx.strokeStyle = `rgba(50,28,12,${0.08 + rng() * 0.12})`; ctx.lineWidth = 1;
        const gx = i * 43 + 4 + rng() * 32;
        ctx.beginPath(); ctx.moveTo(gx, 0); ctx.bezierCurveTo(gx + 5, 80, gx - 5, 170, gx + 2, h); ctx.stroke();
      }
    }
    // frame
    ctx.fillStyle = '#6d4423';
    ctx.fillRect(0, 0, w, 26); ctx.fillRect(0, h - 26, w, 26); ctx.fillRect(0, 0, 26, h); ctx.fillRect(w - 26, 0, 26, h);
    ctx.strokeStyle = 'rgba(255,220,170,.14)'; ctx.lineWidth = 2;
    ctx.strokeRect(3, 3, w - 6, h - 6); ctx.strokeRect(26, 26, w - 52, h - 52);
    // diagonal braces
    ctx.strokeStyle = '#734a27'; ctx.lineWidth = 22; ctx.lineCap = 'butt';
    ctx.beginPath(); ctx.moveTo(28, 28); ctx.lineTo(w - 28, h - 28); ctx.stroke();
    ctx.strokeStyle = 'rgba(40,22,10,.35)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(18, 28); ctx.lineTo(w - 28, h - 18); ctx.stroke();
    // metal corners
    ctx.fillStyle = '#5f6468';
    [[0, 0], [w - 22, 0], [0, h - 22], [w - 22, h - 22]].forEach(([x, y]) => ctx.fillRect(x, y, 22, 22));
    ctx.fillStyle = '#8b9094';
    [[8, 8], [w - 10, 8], [8, h - 10], [w - 10, h - 10]].forEach(([x, y]) => { ctx.beginPath(); ctx.arc(x, y, 2.5, 0, 7); ctx.fill(); });
    // stencil
    ctx.save(); ctx.translate(w / 2, h / 2 + 2); ctx.rotate(-0.04);
    ctx.fillStyle = 'rgba(30,20,12,.5)'; ctx.font = 'bold 34px Arial Black, Impact, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('SUPPLY', 0, -8);
    ctx.font = 'bold 17px Consolas, monospace'; ctx.fillText('D-07 · FRAGILE', 0, 22);
    ctx.restore();
    speckle(ctx, w, h, 900, 0.15, rng);
  });

  /* ---------- army crate ---------- */
  TEX.crateArmy = canvasTex(256, 256, (ctx, w, h) => {
    const rng = seeded(505);
    ctx.fillStyle = '#58603b'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 5; i++) {
      const y = i * 51;
      ctx.fillStyle = `hsl(${72 + rng() * 10},${18 + rng() * 10}%,${28 + rng() * 7}%)`;
      ctx.fillRect(0, y, w, 49);
      ctx.fillStyle = 'rgba(15,18,10,.45)'; ctx.fillRect(0, y + 49, w, 2);
    }
    ctx.strokeStyle = '#2f3323'; ctx.lineWidth = 14; ctx.strokeRect(7, 7, w - 14, h - 14);
    ctx.strokeStyle = 'rgba(230,220,180,.12)'; ctx.lineWidth = 2; ctx.strokeRect(16, 16, w - 32, h - 32);
    // latches
    ctx.fillStyle = '#9a927a'; ctx.fillRect(40, 0, 20, 16); ctx.fillRect(w - 60, 0, 20, 16); ctx.fillRect(40, h - 16, 20, 16); ctx.fillRect(w - 60, h - 16, 20, 16);
    ctx.fillStyle = '#2b2e22'; ctx.fillRect(46, 3, 8, 9); ctx.fillRect(w - 54, 3, 8, 9); ctx.fillRect(46, h - 12, 8, 9); ctx.fillRect(w - 54, h - 12, 8, 9);
    // stencil diamond
    ctx.save(); ctx.translate(w / 2, h / 2 - 12); ctx.rotate(Math.PI / 4);
    ctx.strokeStyle = 'rgba(230,214,160,.65)'; ctx.lineWidth = 5; ctx.strokeRect(-26, -26, 52, 52);
    ctx.restore();
    ctx.fillStyle = 'rgba(232,216,162,.72)'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = 'bold 20px Consolas, monospace'; ctx.fillText('D-07', w / 2, h / 2 + 50);
    ctx.font = 'bold 11px Consolas, monospace'; ctx.fillText('ORDNANCE', w / 2, h / 2 + 70);
    speckle(ctx, w, h, 800, 0.16, rng);
  });

  /* ---------- shipping containers ---------- */
  const containerDraw = (hue, label) => (ctx, w, h) => {
    const rng = seeded(606 + hue);
    ctx.fillStyle = `hsl(${hue},34%,32%)`; ctx.fillRect(0, 0, w, h);
    // corrugated ridges
    for (let x = 0; x < w; x += 20) {
      const g = ctx.createLinearGradient(x, 0, x + 20, 0);
      g.addColorStop(0, 'rgba(0,0,0,.26)'); g.addColorStop(0.35, 'rgba(255,255,255,.12)');
      g.addColorStop(0.65, 'rgba(255,255,255,.04)'); g.addColorStop(1, 'rgba(0,0,0,.28)');
      ctx.fillStyle = g; ctx.fillRect(x, 18, 20, h - 36);
    }
    // frame
    ctx.fillStyle = `hsl(${hue},30%,24%)`;
    ctx.fillRect(0, 0, w, 18); ctx.fillRect(0, h - 18, w, 18); ctx.fillRect(0, 0, 14, h); ctx.fillRect(w - 14, 0, 14, h);
    ctx.strokeStyle = 'rgba(255,255,255,.12)'; ctx.lineWidth = 2; ctx.strokeRect(4, 4, w - 8, h - 8);
    // rust streaks
    for (let i = 0; i < 22; i++) {
      const x = rng() * w, y = 20 + rng() * 60, len = 30 + rng() * 130;
      const g = ctx.createLinearGradient(0, y, 0, y + len);
      g.addColorStop(0, `rgba(126,70,30,${0.24 + rng() * 0.25})`); g.addColorStop(1, 'rgba(126,70,30,0)');
      ctx.fillStyle = g; ctx.fillRect(x, y, 3 + rng() * 8, len);
    }
    // stencil
    ctx.save(); ctx.translate(w / 2, h / 2 + 4); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(240,232,214,.74)';
    ctx.font = 'bold 46px Arial Black, Impact, sans-serif'; ctx.fillText(label, 0, -12);
    ctx.font = 'bold 17px Consolas, monospace'; ctx.fillText('DUST FREIGHT · 22G1 · 07', 0, 32);
    ctx.restore();
    speckle(ctx, w, h, 1800, 0.15, rng);
  };
  TEX.containerTeal = canvasTex(512, 256, containerDraw(192, 'NOMAD'), { repeat: false });
  TEX.containerRed = canvasTex(512, 256, containerDraw(14, 'CARGO'), { repeat: false });
  TEX.containerOlive = canvasTex(512, 256, containerDraw(68, 'DUST-07'), { repeat: false });

  /* ---------- metal ---------- */
  TEX.metal = canvasTex(256, 256, (ctx, w, h) => {
    const rng = seeded(707);
    ctx.fillStyle = '#4a4f54'; ctx.fillRect(0, 0, w, h);
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, 'rgba(255,255,255,.1)'); g.addColorStop(0.5, 'rgba(0,0,0,.08)'); g.addColorStop(1, 'rgba(255,255,255,.06)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(15,18,22,.6)'; ctx.lineWidth = 5; ctx.strokeRect(3, 3, w - 6, h - 6);
    ctx.strokeStyle = 'rgba(255,255,255,.08)'; ctx.lineWidth = 1.5; ctx.strokeRect(12, 12, w - 24, h - 24);
    for (let x = 22; x < w; x += 52) for (let y = 22; y < h; y += 52) {
      ctx.fillStyle = 'rgba(20,22,26,.75)'; ctx.beginPath(); ctx.arc(x, y, 3.4, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(210,220,230,.3)'; ctx.beginPath(); ctx.arc(x - 1, y - 1, 1.4, 0, 7); ctx.fill();
    }
    speckle(ctx, w, h, 800, 0.15, rng);
  });

  /* ---------- awnings ---------- */
  const awningDraw = (c1, c2) => (ctx, w, h) => {
    const rng = seeded(808);
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 ? c1 : c2;
      ctx.fillRect(i * (w / 8), 0, w / 8 + 1, h);
    }
    for (let i = 0; i < 30; i++) {
      ctx.fillStyle = `rgba(40,25,15,${0.03 + rng() * 0.07})`;
      ctx.fillRect(rng() * w, 0, 2 + rng() * 6, h);
    }
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(255,255,255,.12)'); g.addColorStop(1, 'rgba(0,0,0,.22)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  };
  TEX.awningRed = canvasTex(256, 128, awningDraw('#b84a32', '#e6d2ae'));
  TEX.awningTeal = canvasTex(256, 128, awningDraw('#2f7f86', '#eadcc0'));

  /* ---------- shuttered windows ---------- */
  const windowDraw = (frame, shutter) => (ctx, w, h) => {
    const rng = seeded(909);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = frame; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#171c20'; ctx.fillRect(14, 14, w - 28, h - 28);
    // glass glints
    const g = ctx.createLinearGradient(14, 14, w - 14, h - 14);
    g.addColorStop(0, 'rgba(120,160,180,.28)'); g.addColorStop(0.5, 'rgba(20,30,38,.1)'); g.addColorStop(1, 'rgba(90,120,140,.16)');
    ctx.fillStyle = g; ctx.fillRect(14, 14, w - 28, h - 28);
    // shutters
    ctx.fillStyle = shutter;
    ctx.fillRect(0, 0, 26, h); ctx.fillRect(w - 26, 0, 26, h);
    ctx.strokeStyle = 'rgba(0,0,0,.32)'; ctx.lineWidth = 2;
    for (let y = 8; y < h; y += 12) { ctx.beginPath(); ctx.moveTo(3, y); ctx.lineTo(23, y); ctx.moveTo(w - 23, y); ctx.lineTo(w - 3, y); ctx.stroke(); }
    // grille
    ctx.strokeStyle = 'rgba(25,25,25,.85)'; ctx.lineWidth = 3;
    for (let x = 38; x < w - 26; x += 20) { ctx.beginPath(); ctx.moveTo(x, 12); ctx.lineTo(x, h - 12); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(26, h * 0.5); ctx.lineTo(w - 26, h * 0.5); ctx.stroke();
    // frame border & sill
    ctx.strokeStyle = 'rgba(255,255,255,.12)'; ctx.lineWidth = 2; ctx.strokeRect(2, 2, w - 4, h - 4);
    ctx.fillStyle = 'rgba(40,25,12,.35)'; ctx.fillRect(10, h - 12, w - 20, 8);
  };
  TEX.windowBlue = canvasTex(128, 192, windowDraw('#6e5439', '#3f7385'), { repeat: false });
  TEX.windowWood = canvasTex(128, 192, windowDraw('#5f4730', '#7b5532'), { repeat: false });

  /* ---------- painted wall signs ---------- */
  const signDraw = (letter, sub, hue) => (ctx, w, h) => {
    const rng = seeded(1000 + letter.charCodeAt(0));
    ctx.fillStyle = '#d8c49c'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 30; i++) {
      const x = rng() * w, y = rng() * h, r = 20 + rng() * 70;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(120,86,52,${0.08 + rng() * 0.14})`); g.addColorStop(1, 'rgba(120,86,52,0)');
      ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    ctx.strokeStyle = hue; ctx.lineWidth = 10; ctx.strokeRect(12, 12, w - 24, h - 24);
    ctx.lineWidth = 3; ctx.strokeRect(28, 28, w - 56, h - 56);
    ctx.fillStyle = hue; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '900 168px Arial Black, Impact, sans-serif';
    ctx.fillText(letter, w / 2, h / 2 - 6);
    ctx.font = 'bold 22px Consolas, monospace';
    ctx.fillText(sub, w / 2, h - 58);
    // scratches & peeling
    for (let i = 0; i < 16; i++) {
      ctx.strokeStyle = `rgba(216,196,156,${0.35 + rng() * 0.4})`; ctx.lineWidth = 1 + rng() * 3;
      const x = rng() * w, y = rng() * h;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (rng() - 0.5) * 60, y + (rng() - 0.5) * 24); ctx.stroke();
    }
    speckle(ctx, w, h, 700, 0.14, rng);
  };
  TEX.signA = canvasTex(256, 256, signDraw('A', 'BOMBSITE · ALPHA', '#234a55'), { repeat: false });
  TEX.signB = canvasTex(256, 256, signDraw('B', 'BOMBSITE · BRAVO', '#5a2e22'), { repeat: false });

  /* ---------- fabric banners ---------- */
  const bannerDraw = (bg, accent, dark, title, sub, motif) => (ctx, w, h) => {
    const rng = seeded(1100 + w);
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    // cloth folds
    for (let x = 0; x < w; x += 26) {
      const g = ctx.createLinearGradient(x, 0, x + 26, 0);
      g.addColorStop(0, 'rgba(0,0,0,.16)'); g.addColorStop(0.5, 'rgba(255,255,255,.07)'); g.addColorStop(1, 'rgba(0,0,0,.18)');
      ctx.fillStyle = g; ctx.fillRect(x, 0, 26, h);
    }
    ctx.fillStyle = accent; ctx.fillRect(0, 0, w, 18); ctx.fillRect(0, h - 26, w, 26);
    ctx.fillStyle = dark; ctx.fillRect(0, 18, w, 8);
    // motif
    ctx.save(); ctx.translate(w / 2, 128);
    ctx.strokeStyle = accent; ctx.lineWidth = 7;
    if (motif === 'shield') {
      ctx.beginPath(); ctx.moveTo(0, -52); ctx.lineTo(42, -36); ctx.lineTo(42, 6); ctx.quadraticCurveTo(38, 44, 0, 62); ctx.quadraticCurveTo(-38, 44, -42, 6); ctx.lineTo(-42, -36); ctx.closePath(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, -26); ctx.lineTo(0, 38); ctx.moveTo(-24, 4); ctx.lineTo(24, 4); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.moveTo(0, -56); ctx.lineTo(48, 0); ctx.lineTo(0, 56); ctx.lineTo(-48, 0); ctx.closePath(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, -28); ctx.lineTo(24, 0); ctx.lineTo(0, 28); ctx.lineTo(-24, 0); ctx.closePath(); ctx.fillStyle = accent; ctx.fill();
    }
    ctx.restore();
    ctx.fillStyle = accent; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '900 54px Arial Black, Impact, sans-serif'; ctx.fillText(title, w / 2, 238);
    ctx.font = 'bold 18px Consolas, monospace'; ctx.fillStyle = 'rgba(255,255,255,.78)'; ctx.fillText(sub, w / 2, 286);
    ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.font = 'bold 14px Consolas, monospace'; ctx.fillText('SECTOR 07 · DUST BASIN', w / 2, 342);
    // frayed bottom
    ctx.fillStyle = 'rgba(0,0,0,.25)';
    for (let x = 0; x < w; x += 9) ctx.fillRect(x, h - 26 + rng() * 14, 5, 12);
    speckle(ctx, w, h, 900, 0.12, rng);
  };
  TEX.bannerCT = canvasTex(256, 400, bannerDraw('#1f3b52', '#8bd9ff', '#102330', 'CT', 'HOLD THE LINE', 'shield'), { repeat: false });
  TEX.bannerT = canvasTex(256, 400, bannerDraw('#6b3320', '#ffc27a', '#36170e', 'T', 'STRIKE THE DUST', 'diamond'), { repeat: false });

  /* ---------- site floor decal ---------- */
  const siteDraw = (letter) => (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const rng = seeded(1200 + letter.charCodeAt(0));
    ctx.strokeStyle = 'rgba(250,230,190,.72)'; ctx.lineWidth = 14;
    ctx.setLineDash([40, 24]); ctx.beginPath(); ctx.arc(w / 2, h / 2, 214, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]); ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(w / 2, h / 2, 166, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = 'rgba(250,230,190,.84)'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '900 220px Arial Black, Impact, sans-serif'; ctx.fillText(letter, w / 2, h / 2 - 12);
    ctx.font = 'bold 28px Consolas, monospace'; ctx.fillText('BOMBSITE', w / 2, h / 2 + 112);
    // wear
    ctx.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 260; i++) {
      ctx.fillStyle = `rgba(0,0,0,${0.2 + rng() * 0.5})`;
      const a = rng() * Math.PI * 2, r = rng() * 236;
      ctx.beginPath(); ctx.arc(w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r, 1 + rng() * 5, 0, 7); ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
  };
  TEX.siteA = canvasTex(512, 512, siteDraw('A'), { repeat: false });
  TEX.siteB = canvasTex(512, 512, siteDraw('B'), { repeat: false });

  /* ---------- rugs ---------- */
  const rugDraw = (c1, c2, c3, seed) => (ctx, w, h) => {
    const rng = seeded(seed);
    ctx.fillStyle = c1; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = c2; ctx.fillRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = c1; ctx.fillRect(18, 18, w - 36, h - 36);
    for (let y = 40; y < h - 40; y += 46) {
      ctx.fillStyle = c3; ctx.beginPath(); ctx.moveTo(w / 2, y); ctx.lineTo(w / 2 + 34, y + 20); ctx.lineTo(w / 2, y + 40); ctx.lineTo(w / 2 - 34, y + 20); ctx.closePath(); ctx.fill();
      ctx.fillStyle = c1; ctx.beginPath(); ctx.moveTo(w / 2, y + 12); ctx.lineTo(w / 2 + 14, y + 20); ctx.lineTo(w / 2, y + 28); ctx.lineTo(w / 2 - 14, y + 20); ctx.closePath(); ctx.fill();
    }
    ctx.strokeStyle = c2; ctx.lineWidth = 4; ctx.strokeRect(26, 26, w - 52, h - 52);
    speckle(ctx, w, h, 500, 0.16, rng);
  };
  TEX.rugA = canvasTex(128, 256, rugDraw('#8e2f26', '#e2c58f', '#273b52', 1301), { repeat: false });
  TEX.rugB = canvasTex(128, 256, rugDraw('#274554', '#e0b877', '#8f3a28', 1302), { repeat: false });

  /* ---------- distant city facades ---------- */
  const farDraw=(base,win,seed)=>(ctx,w,h)=>{
    const rng=seeded(seed), paint=ctx.createLinearGradient(0,0,0,h);
    paint.addColorStop(0,'#ebcfab');paint.addColorStop(.19,base);paint.addColorStop(1,'#a6866b');
    ctx.fillStyle=paint;ctx.fillRect(0,0,w,h);
    for(let i=0;i<8;i++){
      const x=rng()*w,y=rng()*h,r=23+rng()*46,g=ctx.createRadialGradient(x,y,0,x,y,r);
      g.addColorStop(0,'rgba(136,97,65,.16)');g.addColorStop(1,'rgba(136,97,65,0)');
      ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2);
    }
    function arch(x,y,span,drop){
      ctx.beginPath();ctx.moveTo(x,y+drop);
      ctx.lineTo(x,y+span*.49);ctx.quadraticCurveTo(x+span*.11,y+span*.12,x+span*.50,y);
      ctx.quadraticCurveTo(x+span*.89,y+span*.12,x+span,y+span*.49);
      ctx.lineTo(x+span,y+drop);ctx.closePath();
    }
    const slender=seed%2===0, rows=slender?3:4, cols=seed===1503?3:4;
    const unitW=w/cols,unitH=(h-22)/rows;
    ctx.fillStyle='#ebcca3';ctx.fillRect(0,7,w,6);
    ctx.fillStyle='rgba(86,62,51,.32)';ctx.fillRect(0,13,w,4);
    for(let r=0;r<rows;r++){
      const y=24+r*unitH, gap=Math.floor(unitW*(slender?.28:.19)), span=unitW-gap*2;
      for(let c=0;c<cols;c++){
        const x=c*unitW+gap;
        const drop=unitH*(slender?.64:.62);
        arch(x-3,y-2,span+6,drop+6);
        ctx.fillStyle=r%2===0?'#bf9b76':'#dbb88e';ctx.fill();
        arch(x,y,span,drop);ctx.fillStyle=win;ctx.fill();
        ctx.fillStyle=seed===1502?'rgba(77,115,116,.73)':'rgba(114,102,69,.74)';
        ctx.fillRect(x+2,y+span*.50,span*.34,drop-span*.53);
        ctx.fillRect(x+span*.66,y+span*.50,span*.34-2,drop-span*.53);
        ctx.fillStyle='rgba(42,37,29,.36)';
        ctx.fillRect(x+span*.46,y+span*.29,span*.085,drop-span*.29);
        ctx.fillStyle='#e2c39c';ctx.fillRect(x-6,y+drop,span+12,4);
      }
      ctx.fillStyle='rgba(102,77,58,.24)';ctx.fillRect(0,y+unitH-9,w,2);
    }
    speckle(ctx,w,h,340,.065,rng);
  };
  TEX.farA = canvasTex(256, 256, farDraw('#cfae83', '#4c4038', 1501));
  TEX.farB = canvasTex(256, 256, farDraw('#dcc29b', '#54463a', 1502));
  TEX.farC = canvasTex(256, 256, farDraw('#c39d70', '#44392f', 1503));

  /* ---------- bump maps derived from colour textures ---------- */
  TEX.sandBump = bumpFromTexture(TEX.sandstone, 2.1, 1.12);
  TEX.plasterBump = bumpFromTexture(TEX.plaster, 1.6, 1.05);
  TEX.floorBump = bumpFromTexture(TEX.floor, 2.2, 1.1);
  TEX.woodBump = bumpFromTexture(TEX.crateWood, 1.9, 1.08);
  TEX.armyBump = bumpFromTexture(TEX.crateArmy, 1.7, 1.08);
  TEX.metalBump = bumpFromTexture(TEX.metal, 1.6, 1.06);

  TEX.casing = canvasTex(32, 16, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#f4d78a'); g.addColorStop(0.45, '#d2a84f'); g.addColorStop(1, '#8f6a2b');
    ctx.fillStyle = g; ctx.fillRect(2, 2, w - 4, h - 4);
    ctx.fillStyle = 'rgba(255,245,210,.75)'; ctx.fillRect(4, 4, w - 8, 2);
    ctx.fillStyle = 'rgba(70,45,15,.5)'; ctx.fillRect(0, 6, 3, h - 12); ctx.fillRect(w - 3, 6, 3, h - 12);
  }, { repeat: false });

  /* ---------- FX sprites ---------- */
  TEX.glow = canvasTex(128, 128, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.22, 'rgba(255,240,200,.95)');
    g.addColorStop(0.5, 'rgba(255,190,90,.35)'); g.addColorStop(1, 'rgba(255,150,40,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  }, { repeat: false });

  TEX.dust = canvasTex(64, 64, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(255,244,220,.9)'); g.addColorStop(0.4, 'rgba(255,236,200,.4)'); g.addColorStop(1, 'rgba(255,230,190,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  }, { repeat: false });

  TEX.smoke = canvasTex(128, 128, (ctx, w, h) => {
    const rng = seeded(1401);
    for (let i = 0; i < 7; i++) {
      const x = w / 2 + (rng() - 0.5) * 34, y = h / 2 + (rng() - 0.5) * 34, r = 26 + rng() * 26;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(232,228,220,.42)'); g.addColorStop(0.6, 'rgba(210,206,198,.2)'); g.addColorStop(1, 'rgba(200,196,188,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    }
  }, { repeat: false });

  TEX.impactChip=canvasTex(32,16,(ctx,w,h)=>{
    ctx.fillStyle="rgba(255,245,217,.88)";ctx.beginPath();
    ctx.moveTo(1,9);ctx.lineTo(10,4);ctx.lineTo(26,3);ctx.lineTo(30,8);ctx.lineTo(19,13);ctx.fill();
    ctx.fillStyle="rgba(155,131,105,.82)";ctx.beginPath();
    ctx.moveTo(6,10);ctx.lineTo(30,8);ctx.lineTo(19,13);ctx.fill();
  },{repeat:false});
  TEX.scorch=canvasTex(128,128,(ctx,w,h)=>{
    const rng=seeded(489),g=ctx.createRadialGradient(w/2,h/2,0,w/2,h/2,w*.48);
    g.addColorStop(0,"rgba(24,17,12,.87)");g.addColorStop(.43,"rgba(50,34,21,.56)");g.addColorStop(1,"rgba(47,28,15,0)");
    ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
    for(let i=0;i<58;i++){
      const a=rng()*Math.PI*2,r=rng()*w*.41,x=w/2+Math.cos(a)*r,y=h/2+Math.sin(a)*r;
      ctx.fillStyle="rgba(23,15,9,"+(.18*(1-r/(w*.45)))+")";
      ctx.fillRect(x,y,2+rng()*4,1+rng()*3);
    }
  },{repeat:false});
  TEX.hole = canvasTex(64, 64, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 26);
    g.addColorStop(0, 'rgba(8,7,6,.95)'); g.addColorStop(0.28, 'rgba(18,15,12,.9)');
    g.addColorStop(0.42, 'rgba(70,58,44,.55)'); g.addColorStop(0.7, 'rgba(120,100,78,.22)'); g.addColorStop(1, 'rgba(120,100,78,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    // radial cracks
    ctx.strokeStyle = 'rgba(20,16,12,.55)'; ctx.lineWidth = 1.4;
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + 0.3;
      ctx.beginPath(); ctx.moveTo(32 + Math.cos(a) * 6, 32 + Math.sin(a) * 6);
      ctx.lineTo(32 + Math.cos(a) * (16 + (i % 3) * 4), 32 + Math.sin(a) * (16 + (i % 2) * 6)); ctx.stroke();
    }
  }, { repeat: false });

  const flashRadial=(ctx,w,h)=>{
    const x=w*.5,y=h*.5,rng=seeded(2677);
    const bloom=ctx.createRadialGradient(x,y,0,x,y,w*.5);
    bloom.addColorStop(0,"rgba(255,244,191,.72)");
    bloom.addColorStop(.28,"rgba(255,180,83,.36)");
    bloom.addColorStop(1,"rgba(227,93,31,0)");
    ctx.fillStyle=bloom;ctx.fillRect(0,0,w,h);
    const key=ctx.createRadialGradient(x,y,0,x,y,w*.51);
    key.addColorStop(0,"#fffdf4");key.addColorStop(.24,"#fff1c8");
    key.addColorStop(.6,"rgba(255,171,65,.84)");key.addColorStop(1,"rgba(239,85,29,0)");
    ctx.fillStyle=key;
    for(let i=0;i<7;i++){
      const a=(i+.13)*2*Math.PI/7+(rng()-.5)*.26, d=.30+rng()*.18;
      const ax=Math.cos(a),ay=Math.sin(a),sx=-ay,sy=ax;
      ctx.beginPath();ctx.moveTo(x-sx*w*.047,y-sy*h*.047);
      ctx.quadraticCurveTo(x+ax*w*d*.52-sx*w*.042,y+ay*h*d*.52-sy*h*.042,x+ax*w*d,y+ay*h*d);
      ctx.quadraticCurveTo(x+ax*w*d*.36+sx*w*.088,y+ay*h*d*.36+sy*h*.088,x+sx*w*.081,y+sy*h*.081);
      ctx.closePath();ctx.fill();
    }
    for(let i=0;i<14;i++){
      const a=rng()*Math.PI*2,inner=.23+rng()*.14,outer=inner+.012+rng()*.04;
      ctx.strokeStyle=i%3?"rgba(255,194,97,.43)":"rgba(255,233,175,.70)";
      ctx.lineWidth=1+rng()*1.25;ctx.lineCap="round";ctx.beginPath();
      ctx.moveTo(x+Math.cos(a)*inner*w,y+Math.sin(a)*inner*h);
      ctx.lineTo(x+Math.cos(a)*outer*w,y+Math.sin(a)*outer*h);ctx.stroke();
    }
  };
  TEX.flare=canvasTex(128,128,flashRadial,{repeat:false});
  TEX.flareSide=canvasTex(192,96,(ctx,w,h)=>{
    // Tube-shaped knee, turbulent petals and a forward taper, not a flat rectangle.
    const core=ctx.createLinearGradient(w*.08,0,w*.94,0);
    core.addColorStop(0,"rgba(255,179,60,0)");core.addColorStop(.17,"#fffbe8");
    core.addColorStop(.39,"#ffe4a2");core.addColorStop(.75,"rgba(255,156,40,.73)");
    core.addColorStop(1,"rgba(233,76,20,0)");ctx.fillStyle=core;
    ctx.beginPath();ctx.moveTo(w*.065,h*.51);
    ctx.bezierCurveTo(w*.23,h*.45,w*.37,h*.16,w*.60,h*.35);
    ctx.quadraticCurveTo(w*.73,h*.34,w*.93,h*.50);
    ctx.quadraticCurveTo(w*.70,h*.58,w*.65,h*.71);
    ctx.bezierCurveTo(w*.43,h*.86,w*.24,h*.62,w*.065,h*.51);ctx.fill();
    ctx.fillStyle=core;
    for(const sy of [-1,1]){
      ctx.beginPath();ctx.moveTo(w*.23,h*.5);
      ctx.quadraticCurveTo(w*.42,h*(.50+sy*.26),w*.71,h*(.50+sy*.38));
      ctx.quadraticCurveTo(w*.63,h*(.50+sy*.11),w*.72,h*.50);ctx.closePath();ctx.fill();
    }
  },{repeat:false});
}

/* ---------------- Materials ---------------- */
const MAT = {};

function buildMaterials() {
  MAT.wallA = new THREE.MeshStandardMaterial({ map: TEX.sandstone, bumpMap: TEX.sandBump, bumpScale: 0.055, roughness: 0.94, metalness: 0.0 });
  MAT.wallB = new THREE.MeshStandardMaterial({ map: TEX.plaster, bumpMap: TEX.plasterBump, bumpScale: 0.035, roughness: 0.95, metalness: 0.0 });
  MAT.wallC = new THREE.MeshStandardMaterial({ map: TEX.sandstone, bumpMap: TEX.sandBump, bumpScale: 0.05, color: 0xe4c59c, roughness: 0.94 });
  MAT.trim = new THREE.MeshStandardMaterial({ color: 0x8d6c4b, roughness: 0.9 });
  MAT.trimLight = new THREE.MeshStandardMaterial({ color: 0xd4b384, roughness: 0.9 });
  MAT.base = new THREE.MeshStandardMaterial({ color: 0x6e553c, roughness: 0.95 });
  MAT.floor = new THREE.MeshStandardMaterial({ map: TEX.floor, bumpMap: TEX.floorBump, bumpScale: 0.045, roughness: 0.96 });
  MAT.wood = new THREE.MeshStandardMaterial({ map: TEX.crateWood, bumpMap: TEX.woodBump, bumpScale: 0.04, roughness: 0.85 });
  MAT.army = new THREE.MeshStandardMaterial({ map: TEX.crateArmy, bumpMap: TEX.armyBump, bumpScale: 0.035, roughness: 0.82 });
  MAT.metal = new THREE.MeshStandardMaterial({ map: TEX.metal, bumpMap: TEX.metalBump, bumpScale: 0.03, roughness: 0.55, metalness: 0.45 });
  MAT.containerTeal = new THREE.MeshStandardMaterial({ map: TEX.containerTeal, roughness: 0.7, metalness: 0.25 });
  MAT.containerRed = new THREE.MeshStandardMaterial({ map: TEX.containerRed, roughness: 0.7, metalness: 0.25 });
  MAT.containerOlive = new THREE.MeshStandardMaterial({ map: TEX.containerOlive, roughness: 0.72, metalness: 0.22 });
  MAT.awningRed = new THREE.MeshStandardMaterial({ map: TEX.awningRed, roughness: 0.9, side: THREE.DoubleSide });
  MAT.awningTeal = new THREE.MeshStandardMaterial({ map: TEX.awningTeal, roughness: 0.9, side: THREE.DoubleSide });
  MAT.pole = new THREE.MeshStandardMaterial({ color: 0x4e3a28, roughness: 0.85 });
  MAT.pot = new THREE.MeshStandardMaterial({ color: 0xa9613b, roughness: 0.85 });
  MAT.sack = new THREE.MeshStandardMaterial({ color: 0xb79a6a, roughness: 0.95 });
  MAT.palmTrunk = new THREE.MeshStandardMaterial({ color: 0x7a5b3a, roughness: 0.95 });
  MAT.palmLeaf = new THREE.MeshStandardMaterial({ color: 0x557d3e, roughness: 0.9, side: THREE.DoubleSide });
  MAT.palmLeafDark = new THREE.MeshStandardMaterial({ color: 0x3f6632, roughness: 0.9, side: THREE.DoubleSide });
  MAT.dark = new THREE.MeshStandardMaterial({ color: 0x1a1d21, roughness: 0.7 });
  MAT.skyline = new THREE.MeshStandardMaterial({ map: TEX.farA, roughness: 1.0, color: 0xffffff });
  MAT.skylineDark = new THREE.MeshStandardMaterial({ map: TEX.farB, roughness: 1.0, color: 0xffffff });
  MAT.skylineC = new THREE.MeshStandardMaterial({ map: TEX.farC, roughness: 1.0, color: 0xffffff });
  MAT.skylinePlain = new THREE.MeshStandardMaterial({ color: 0xc9aa82, roughness: 1.0 });
}
