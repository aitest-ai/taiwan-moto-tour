import * as THREE from 'three';

// 以 Catmull-Rom 雙向平滑曲線放樣 (Lofting) 建立有機流線仿賽整流罩、肌肉油箱、上揚尾殼與安全帽曲面 (零方塊感！)
function createLoftedShell(ribs, uSegs = 42, vSegs = 36, closeEnds = true) {
  // 每個 rib: { z, y, w, h, topPower=1.0, botPower=1.0, yPinch=0 }
  const zCurve = new THREE.CatmullRomCurve3(ribs.map((r) => new THREE.Vector3(0, r.y, r.z)));
  const sizeCurve = new THREE.CatmullRomCurve3(ribs.map((r) => new THREE.Vector3(r.w, r.h, r.topPower || 1)));

  const ringCount = uSegs + 1;
  const vertPerRing = vSegs + 1;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let iu = 0; iu <= uSegs; iu++) {
    const u = iu / uSegs;
    const center = zCurve.getPoint(u);
    const sz = sizeCurve.getPoint(u);
    let rx = Math.max(0.004, sz.x);
    let ry = Math.max(0.004, sz.y);
    const pwr = Math.max(0.55, sz.z);

    if (closeEnds && (iu === 0 || iu === uSegs)) {
      rx *= 0.05;
      ry *= 0.05;
    }

    for (let iv = 0; iv <= vSegs; iv++) {
      const v = iv / vSegs;
      const theta = v * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      // 超橢圓流線截面 (Superellipse aerodynamic profile)
      const sx = Math.sign(cosT) * Math.pow(Math.abs(cosT), pwr) * rx;
      const sy = Math.sign(sinT) * Math.pow(Math.abs(sinT), sinT > 0 ? pwr * 0.92 : pwr * 1.12) * ry;

      positions.push(sx, center.y + sy, center.z);
      uvs.push(v, u);
    }
  }

  for (let iu = 0; iu < ringCount - 1; iu++) {
    for (let iv = 0; iv < vSegs; iv++) {
      const a = iu * vertPerRing + iv;
      const b = a + 1;
      const c = (iu + 1) * vertPerRing + iv;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// 建立雙曲率透明競技風鏡曲面
function createDoubleBubbleWindscreenGeo() {
  const uSegs = 24;
  const vSegs = 24;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let iu = 0; iu <= uSegs; iu++) {
    const u = iu / uSegs; // 0 = 後上緣, 1 = 前鼻端
    const z = 0.34 + u * 0.36;
    const baseY = 1.07 - u * 0.21;
    const halfW = (1 - Math.pow(u, 1.55) * 0.62) * 0.165;
    const archH = Math.sin((1 - u * 0.55) * Math.PI * 0.5) * 0.085;

    for (let iv = 0; iv <= vSegs; iv++) {
      const v = (iv / vSegs) * 2 - 1; // -1 .. +1
      const x = v * halfW;
      const y = baseY + (1 - v * v) * archH;
      positions.push(x, y, z);
      uvs.push((v + 1) * 0.5, u);
    }
  }

  const stride = vSegs + 1;
  for (let iu = 0; iu < uSegs; iu++) {
    for (let iv = 0; iv < vSegs; iv++) {
      const a = iu * stride + iv;
      const b = a + 1;
      const c = (iu + 1) * stride + iv;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// 斜紋碳纖維 PBR 凹凸與粗糙度貼圖
function createCarbonWeaveTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#181a1f';
  ctx.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += 8) {
    for (let x = 0; x < 64; x += 8) {
      const shift = ((x + y) / 8) % 2 === 0;
      ctx.fillStyle = shift ? '#2b2f38' : '#121418';
      ctx.fillRect(x, y, 7, 3);
      ctx.fillStyle = shift ? '#14161b' : '#252932';
      ctx.fillRect(x, y + 4, 7, 3);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 14);
  return tex;
}

// 競技半熱熔胎閃電胎紋凹凸貼圖
function createSportTireNormalMap() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#8080ff';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#4848d8';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  for (let y = -32; y < 288; y += 36) {
    // Pirelli Supercorsa 風格閃電排水紋
    ctx.beginPath();
    ctx.moveTo(85, y);
    ctx.lineTo(115, y + 22);
    ctx.lineTo(106, y + 32);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(171, y + 18);
    ctx.lineTo(141, y + 40);
    ctx.lineTo(150, y + 50);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 7);
  return tex;
}

// 雙浮動打孔通風煞車碟盤貼圖 (含真實散熱孔 Alpha 鏤空)
function createBrakeRotorTextures() {
  const col = document.createElement('canvas');
  const alp = document.createElement('canvas');
  col.width = alp.width = 256;
  col.height = alp.height = 256;
  const cctx = col.getContext('2d');
  const actx = alp.getContext('2d');

  cctx.fillStyle = '#cbd5e1';
  cctx.fillRect(0, 0, 256, 256);

  // 金屬同心髮絲刷紋
  for (let r = 42; r < 122; r += 2) {
    cctx.strokeStyle = r % 4 === 0 ? '#94a3b8' : '#e2e8f0';
    cctx.lineWidth = 1.2;
    cctx.beginPath();
    cctx.arc(128, 128, r, 0, Math.PI * 2);
    cctx.stroke();
  }
  // 內圈金色浮動碟盤座
  cctx.strokeStyle = '#d97706';
  cctx.lineWidth = 18;
  cctx.beginPath();
  cctx.arc(128, 128, 56, 0, Math.PI * 2);
  cctx.stroke();

  // Alpha 遮罩
  actx.fillStyle = '#000000';
  actx.fillRect(0, 0, 256, 256);
  actx.fillStyle = '#ffffff';
  actx.beginPath();
  actx.arc(128, 128, 122, 0, Math.PI * 2);
  actx.fill();

  // 中心軸孔與散熱打孔鏤空
  actx.fillStyle = '#000000';
  actx.beginPath();
  actx.arc(128, 128, 36, 0, Math.PI * 2);
  actx.fill();

  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    actx.beginPath();
    actx.arc(128 + Math.cos(a) * 58, 128 + Math.sin(a) * 58, 6.5, 0, Math.PI * 2);
    actx.fill();
  }
  for (let i = 0; i < 30; i++) {
    const a = (i / 30) * Math.PI * 2;
    for (const rr of [82, 96, 110]) {
      actx.beginPath();
      actx.arc(128 + Math.cos(a + rr * 0.012) * rr, 128 + Math.sin(a + rr * 0.012) * rr, 3.3, 0, Math.PI * 2);
      actx.fill();
    }
  }

  const map = new THREE.CanvasTexture(col);
  map.colorSpace = THREE.SRGBColorSpace;
  const alphaMap = new THREE.CanvasTexture(alp);
  return { map, alphaMap };
}

// 燒鈦藍紫漸層排氣管貼圖
function createTitaniumExhaustTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 256, 0);
  g.addColorStop(0.0, '#d4c5a9');
  g.addColorStop(0.55, '#cbd5e1');
  g.addColorStop(0.76, '#f59e0b');
  g.addColorStop(0.88, '#9333ea');
  g.addColorStop(0.96, '#2563eb');
  g.addColorStop(1.0, '#1e293b');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 柔和地面環境光遮蔽接觸陰影貼圖 (讓重機輪胎 100% 穩重紮根於 Google 3D 實景柏油路面上！)
function createContactShadowTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(128, 256, 12, 128, 256, 124);
  g.addColorStop(0.0, 'rgba(0, 0, 0, 0.82)');
  g.addColorStop(0.48, 'rgba(0, 0, 0, 0.48)');
  g.addColorStop(0.82, 'rgba(0, 0, 0, 0.14)');
  g.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
  ctx.save();
  ctx.scale(1, 2.0);
  ctx.beginPath();
  ctx.arc(128, 128, 122, 0, Math.PI * 2);
  ctx.restore();
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 512);
  return new THREE.CanvasTexture(c);
}

// 頭尾燈 HDR 光暈 Flare Sprite
function createGlowSprite(hexColor, scaleX, scaleY, opacity = 0.85) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const col = new THREE.Color(hexColor);
  const rgb = `${Math.round(col.r * 255)},${Math.round(col.g * 255)},${Math.round(col.b * 255)}`;
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  g.addColorStop(0.0, `rgba(255,255,255,${opacity})`);
  g.addColorStop(0.28, `rgba(${rgb},${opacity * 0.72})`);
  g.addColorStop(1.0, `rgba(${rgb},0)`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const mat = new THREE.SpriteMaterial({
    map: new THREE.CanvasTexture(c),
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
  });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(scaleX, scaleY, 1);
  return sp;
}

export function buildNextGenSuperbike() {
  const root = new THREE.Group();
  root.name = 'NextGenSuperbikeRoot';

  // 地面接觸陰影 (跟隨車身航向與坡度，但不隨車身傾角翻起！)
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(1.15, 2.55),
    new THREE.MeshBasicMaterial({
      map: createContactShadowTexture(),
      transparent: true,
      depthWrite: false,
    })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.015;
  root.add(shadowPlane);

  const pitchPivot = new THREE.Group();
  const leanPivot = new THREE.Group();
  root.add(pitchPivot);
  pitchPivot.add(leanPivot);

  // 次世代汽車級清漆金屬烤漆 PBR 材質 (Clearcoat Metallic Lacquer)
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: 0xdc162e,
    metalness: 0.68,
    roughness: 0.16,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    envMapIntensity: 1.85,
  });

  const accentMat = new THREE.MeshPhysicalMaterial({
    color: 0xf8fafc,
    metalness: 0.35,
    roughness: 0.2,
    clearcoat: 0.9,
    envMapIntensity: 1.5,
  });

  const carbonTex = createCarbonWeaveTexture();
  const carbonMat = new THREE.MeshPhysicalMaterial({
    color: 0x22252c,
    map: carbonTex,
    roughness: 0.34,
    metalness: 0.25,
    clearcoat: 0.65,
    clearcoatRoughness: 0.18,
    envMapIntensity: 1.3,
  });

  const cncAluminumMat = new THREE.MeshStandardMaterial({
    color: 0xdbe2ec,
    metalness: 0.92,
    roughness: 0.2,
    envMapIntensity: 1.7,
  });

  const darkAlloyMat = new THREE.MeshStandardMaterial({
    color: 0x272a33,
    metalness: 0.85,
    roughness: 0.28,
    envMapIntensity: 1.4,
  });

  const ohlinsGoldMat = new THREE.MeshStandardMaterial({
    color: 0xe09f1f,
    metalness: 0.9,
    roughness: 0.18,
    envMapIntensity: 1.8,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    metalness: 0.98,
    roughness: 0.06,
    envMapIntensity: 2.0,
  });

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x151619,
    roughness: 0.78,
    metalness: 0.05,
    normalMap: createSportTireNormalMap(),
    normalScale: new THREE.Vector2(0.55, 0.55),
  });

  const titaniumMat = new THREE.MeshStandardMaterial({
    map: createTitaniumExhaustTexture(),
    metalness: 0.88,
    roughness: 0.22,
    envMapIntensity: 1.6,
  });

  const windscreenMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f172a,
    transparent: true,
    opacity: 0.42,
    roughness: 0.04,
    metalness: 0.1,
    clearcoat: 1.0,
    envMapIntensity: 2.2,
    side: THREE.DoubleSide,
  });

  // 1. 前後圓弧競技輪胎 + 10輻 Y 型鍛造輪框 + 雙浮動打孔碟盤 + Brembo 輻射對四卡鉗
  const rotorTex = createBrakeRotorTextures();
  const rotorMat = new THREE.MeshStandardMaterial({
    map: rotorTex.map,
    alphaMap: rotorTex.alphaMap,
    transparent: true,
    alphaTest: 0.35,
    metalness: 0.88,
    roughness: 0.24,
    side: THREE.DoubleSide,
  });

  const frontWheel = buildForgedSportWheel(0.224, 0.082, true, tireMat, darkAlloyMat, rotorMat, ohlinsGoldMat);
  frontWheel.position.set(0, 0.306, 0.73);
  leanPivot.add(frontWheel);

  const rearWheel = buildForgedSportWheel(0.220, 0.105, false, tireMat, darkAlloyMat, rotorMat, ohlinsGoldMat);
  rearWheel.position.set(0, 0.325, -0.71);
  leanPivot.add(rearWheel);

  // 2. 雙翼樑鋁合金主車架、海鷗式後搖臂、Öhlins 中置避震與燒鈦 Akrapovič 蠍子排氣管
  const swingarmGeo = createLoftedShell([
    { z: -0.12, y: 0.38, w: 0.15, h: 0.065, topPower: 0.8 },
    { z: -0.42, y: 0.39, w: 0.165, h: 0.082, topPower: 0.8 },
    { z: -0.72, y: 0.33, w: 0.155, h: 0.048, topPower: 0.8 },
  ], 22, 24, true);
  leanPivot.add(new THREE.Mesh(swingarmGeo, darkAlloyMat));

  // 中置金色氣瓶後避震彈簧
  const rearShock = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.26, 16), ohlinsGoldMat);
  rearShock.position.set(0, 0.51, -0.24);
  rearShock.rotation.x = 0.55;
  leanPivot.add(rearShock);

  // 精密四缸引擎曲軸箱與離合器外蓋
  const crankcase = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.36, 24), darkAlloyMat);
  crankcase.rotation.z = Math.PI / 2;
  crankcase.position.set(0, 0.43, 0.04);
  leanPivot.add(crankcase);

  for (const side of [-1, 1]) {
    const clutchCover = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.105, 0.04, 20), ohlinsGoldMat);
    clutchCover.rotation.z = Math.PI / 2;
    clutchCover.position.set(side * 0.185, 0.42, -0.02);
    leanPivot.add(clutchCover);

    // 腳踏後移組 (CNC Rearsets 緊湊內收)
    const peg = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.065, 10), cncAluminumMat);
    peg.rotation.z = Math.PI / 2;
    peg.position.set(side * 0.165, 0.42, -0.22);
    leanPivot.add(peg);
  }

  // 碳纖維後輪內土除 (Rear Carbon Hugger)
  const huggerGeo = createLoftedShell([
    { z: -0.44, y: 0.48, w: 0.095, h: 0.018 },
    { z: -0.58, y: 0.54, w: 0.112, h: 0.022 },
    { z: -0.73, y: 0.52, w: 0.105, h: 0.016 },
  ], 14, 18, true);
  leanPivot.add(new THREE.Mesh(huggerGeo, carbonMat));

  // 右側上揚六角形燒鈦尾段排氣管 (注意車體朝 +Z 時，車身右側為 -X！) + 真實黑洞排氣尾口
  const exhaustGroup = new THREE.Group();
  exhaustGroup.position.set(-0.175, 0.42, -0.46);
  exhaustGroup.rotation.x = -0.32;
  exhaustGroup.rotation.y = -0.06;
  const mufflerBody = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.045, 0.44, 6), titaniumMat);
  mufflerBody.rotation.x = Math.PI / 2;
  exhaustGroup.add(mufflerBody);
  const mufflerCap = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.052, 0.08, 6), carbonMat);
  mufflerCap.rotation.x = Math.PI / 2;
  mufflerCap.position.z = -0.25;
  exhaustGroup.add(mufflerCap);
  const exhaustHole = new THREE.Mesh(
    new THREE.CircleGeometry(0.028, 12),
    new THREE.MeshBasicMaterial({ color: 0x050507 })
  );
  exhaustHole.rotation.y = Math.PI;
  exhaustHole.position.z = -0.292;
  exhaustGroup.add(exhaustHole);
  leanPivot.add(exhaustGroup);

  // 3. 流線放樣曲面：Panigale / R1M 風格鯊魚頭整流罩、肌肉油箱、下導流與鏤空上揚車尾
  // (a) 前整流罩與兩側鯊魚鰓包覆殼
  const frontCowlingGeo = createLoftedShell([
    { z: 0.87, y: 0.77, w: 0.045, h: 0.032, topPower: 1.15 }, // 破風尖鼻
    { z: 0.74, y: 0.82, w: 0.195, h: 0.095, topPower: 0.92 }, // 雙鷹眼燈眉
    { z: 0.56, y: 0.83, w: 0.245, h: 0.165, topPower: 0.88 }, // 風鏡下緣寬肩
    { z: 0.32, y: 0.69, w: 0.252, h: 0.235, topPower: 0.86 }, // 側整流罩最飽滿處
    { z: 0.08, y: 0.58, w: 0.215, h: 0.185, topPower: 0.92 }, // 收腰銜接車架
  ], 38, 36, true);
  leanPivot.add(new THREE.Mesh(frontCowlingGeo, paintMat));

  // 側殼白色賽道拉花飛掠飾條
  const aeroStripeGeo = createLoftedShell([
    { z: 0.66, y: 0.76, w: 0.222, h: 0.032, topPower: 0.9 },
    { z: 0.42, y: 0.68, w: 0.257, h: 0.048, topPower: 0.9 },
    { z: 0.18, y: 0.61, w: 0.232, h: 0.028, topPower: 0.9 },
  ], 20, 28, true);
  leanPivot.add(new THREE.Mesh(aeroStripeGeo, accentMat));

  // MotoGP 雙層碳纖維破風定風翼 (Biplane Winglets)
  for (const side of [-1, 1]) {
    const wingCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.21, 0.76, 0.61),
      new THREE.Vector3(side * 0.33, 0.73, 0.55),
      new THREE.Vector3(side * 0.31, 0.68, 0.48),
      new THREE.Vector3(side * 0.22, 0.68, 0.49),
    ]);
    const wingTube = new THREE.TubeGeometry(wingCurve, 20, 0.016, 8, false);
    wingTube.scale(1, 0.42, 1.8);
    leanPivot.add(new THREE.Mesh(wingTube, carbonMat));
  }

  // (b) 肌肉感雙腿夾持油箱 + CNC 快拆油箱蓋
  const fuelTankGeo = createLoftedShell([
    { z: 0.32, y: 0.84, w: 0.135, h: 0.075, topPower: 0.88 },
    { z: 0.16, y: 0.91, w: 0.205, h: 0.125, topPower: 0.82 },
    { z: -0.02, y: 0.87, w: 0.175, h: 0.108, topPower: 0.88 },
    { z: -0.20, y: 0.78, w: 0.125, h: 0.058, topPower: 0.95 },
  ], 32, 32, true);
  leanPivot.add(new THREE.Mesh(fuelTankGeo, paintMat));

  const fuelCap = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.045, 0.012, 18), cncAluminumMat);
  fuelCap.position.set(0, 1.025, 0.17);
  fuelCap.rotation.x = 0.16;
  leanPivot.add(fuelCap);

  // (c) 下導流底殼 (Carbon Belly Pan)
  const bellyGeo = createLoftedShell([
    { z: 0.56, y: 0.42, w: 0.13, h: 0.08, topPower: 0.9 },
    { z: 0.22, y: 0.34, w: 0.18, h: 0.095, topPower: 0.85 },
    { z: -0.22, y: 0.34, w: 0.15, h: 0.075, topPower: 0.9 },
  ], 24, 24, true);
  leanPivot.add(new THREE.Mesh(bellyGeo, carbonMat));

  // (d) 麂皮防滑單座坐墊與銳利上揚車尾 + 台灣大型重機紅牌
  const seatGeo = createLoftedShell([
    { z: -0.16, y: 0.77, w: 0.125, h: 0.036, topPower: 0.8 },
    { z: -0.34, y: 0.78, w: 0.148, h: 0.042, topPower: 0.78 },
    { z: -0.49, y: 0.81, w: 0.132, h: 0.036, topPower: 0.82 },
  ], 20, 24, true);
  const alcantaraMat = new THREE.MeshStandardMaterial({ color: 0x16181d, roughness: 0.92 });
  leanPivot.add(new THREE.Mesh(seatGeo, alcantaraMat));

  const tailCowlGeo = createLoftedShell([
    { z: -0.46, y: 0.83, w: 0.142, h: 0.058, topPower: 0.85 },
    { z: -0.68, y: 0.90, w: 0.132, h: 0.064, topPower: 0.82 },
    { z: -0.88, y: 0.94, w: 0.072, h: 0.038, topPower: 0.95 },
    { z: -0.96, y: 0.95, w: 0.025, h: 0.018, topPower: 1.1 },
  ], 28, 28, true);
  leanPivot.add(new THREE.Mesh(tailCowlGeo, paintMat));

  // 雙曲率透明競技風鏡
  const windscreen = new THREE.Mesh(createDoubleBubbleWindscreenGeo(), windscreenMat);
  leanPivot.add(windscreen);

  // 台灣紅牌大型重機車牌架與車牌 (TW-0968)
  const plateHolder = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.22, 8), carbonMat);
  plateHolder.position.set(0, 0.82, -0.86);
  plateHolder.rotation.x = 0.55;
  leanPivot.add(plateHolder);

  const plateCanvas = document.createElement('canvas');
  plateCanvas.width = 256;
  plateCanvas.height = 128;
  const pctx = plateCanvas.getContext('2d');
  pctx.fillStyle = '#c81e1e';
  pctx.fillRect(0, 0, 256, 128);
  pctx.strokeStyle = '#ffffff';
  pctx.lineWidth = 8;
  pctx.strokeRect(6, 6, 244, 116);
  pctx.fillStyle = '#ffffff';
  pctx.font = '900 54px "Chakra Petch", sans-serif';
  pctx.textAlign = 'center';
  pctx.textBaseline = 'middle';
  pctx.fillText('TW-0968', 128, 68);
  const plateTex = new THREE.CanvasTexture(plateCanvas);
  plateTex.colorSpace = THREE.SRGBColorSpace;
  const plate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.19, 0.095),
    new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.35, side: THREE.DoubleSide })
  );
  plate.position.set(0, 0.74, -0.94);
  plate.rotation.y = Math.PI;
  plate.rotation.x = 0.32;
  leanPivot.add(plate);

  // 4. 雙鷹眼 LED 導光日行燈 + 貫穿式光刃尾燈 + 真實光暈 Flare
  const drlMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  for (const side of [-1, 1]) {
    const drlCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.045, 0.785, 0.845),
      new THREE.Vector3(side * 0.125, 0.805, 0.805),
      new THREE.Vector3(side * 0.185, 0.845, 0.735),
    ]);
    leanPivot.add(new THREE.Mesh(new THREE.TubeGeometry(drlCurve, 14, 0.011, 8, false), drlMat));
    const hlGlow = createGlowSprite(0xe0f2fe, 0.28, 0.18, 0.65);
    hlGlow.position.set(side * 0.12, 0.81, 0.82);
    leanPivot.add(hlGlow);
  }

  const tailLightMat = new THREE.MeshBasicMaterial({ color: 0xff1744 });
  for (const side of [-1, 1]) {
    const tlCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.02, 0.935, -0.945),
      new THREE.Vector3(side * 0.075, 0.925, -0.90),
      new THREE.Vector3(side * 0.095, 0.905, -0.84),
    ]);
    leanPivot.add(new THREE.Mesh(new THREE.TubeGeometry(tlCurve, 10, 0.011, 8, false), tailLightMat));
  }
  const brakeGlow = createGlowSprite(0xff1744, 0.36, 0.2, 0.55);
  brakeGlow.position.set(0, 0.93, -0.95);
  leanPivot.add(brakeGlow);

  // 5. 高精細第一人稱龍頭三角台總成：Öhlins 金色倒立式前叉、CNC 鏤空上三角台、防甩頭、透明煞車油杯、後照鏡與 512x256 高解析 OLED 液晶儀表！
  const steerAssembly = new THREE.Group();
  steerAssembly.position.set(0, 0.93, 0.41);
  leanPivot.add(steerAssembly);

  // CNC 鏤空上三角台與中央轉向軸螺帽
  const topYoke = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.13, 0.022, 6), cncAluminumMat);
  topYoke.scale.set(1.25, 1, 0.48);
  topYoke.position.set(0, 0.015, 0.02);
  steerAssembly.add(topYoke);

  const stemNut = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.032, 6), ohlinsGoldMat);
  stemNut.position.set(0, 0.026, 0.015);
  steerAssembly.add(stemNut);

  // 橫置式 Öhlins 防甩頭阻尼器 (Steering Damper)
  const damper = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.22, 12), ohlinsGoldMat);
  damper.rotation.z = Math.PI / 2;
  damper.position.set(0, 0.036, 0.055);
  steerAssembly.add(damper);

  for (const side of [-1, 1]) {
    // Öhlins 倒叉金色外管 + 電鍍鉻內管 + 紅色頂蓋
    const outerFork = new THREE.Mesh(new THREE.CylinderGeometry(0.029, 0.027, 0.42, 18), ohlinsGoldMat);
    outerFork.position.set(side * 0.118, -0.17, 0.10);
    outerFork.rotation.x = 0.42;
    steerAssembly.add(outerFork);

    const innerStanchion = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.34, 18), chromeMat);
    innerStanchion.position.set(side * 0.118, -0.44, 0.225);
    innerStanchion.rotation.x = 0.42;
    steerAssembly.add(innerStanchion);

    const forkCap = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.014, 16), paintMat);
    forkCap.position.set(side * 0.118, 0.03, 0.008);
    forkCap.rotation.x = 0.42;
    steerAssembly.add(forkCap);

    // 競技分離把、防滑橡膠握把套、平衡端子與煞車/離合器拉桿
    const barGroup = new THREE.Group();
    barGroup.position.set(side * 0.13, 0.005, 0.01);
    barGroup.rotation.y = side * -0.24;
    barGroup.rotation.z = side * -0.11;

    const clipBar = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.20, 12), darkAlloyMat);
    clipBar.rotation.z = Math.PI / 2;
    clipBar.position.x = side * 0.095;
    barGroup.add(clipBar);

    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.125, 16), alcantaraMat);
    grip.rotation.z = Math.PI / 2;
    grip.position.x = side * 0.135;
    barGroup.add(grip);

    const switchPod = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.038, 12), darkAlloyMat);
    switchPod.rotation.z = Math.PI / 2;
    switchPod.position.x = side * 0.058;
    barGroup.add(switchPod);

    const lever = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.007, 0.13, 8), cncAluminumMat);
    lever.rotation.z = Math.PI / 2;
    lever.rotation.y = side * 0.18;
    lever.position.set(side * 0.13, -0.005, 0.038);
    barGroup.add(lever);

    steerAssembly.add(barGroup);

    // 右把 Brembo 琥珀色半透明煞車油杯
    if (side === 1) {
      const cup = new THREE.Mesh(
        new THREE.CylinderGeometry(0.018, 0.016, 0.034, 14),
        new THREE.MeshPhysicalMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.78, roughness: 0.1 })
      );
      cup.position.set(0.185, 0.058, 0.035);
      steerAssembly.add(cup);
    }

    // 流線空氣力學刀鋒後照鏡 (整合於前整流罩上緣)
    const mirrorArmCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.16, 0.98, 0.62),
      new THREE.Vector3(side * 0.27, 1.03, 0.59),
      new THREE.Vector3(side * 0.36, 1.05, 0.56),
    ]);
    leanPivot.add(new THREE.Mesh(new THREE.TubeGeometry(mirrorArmCurve, 12, 0.012, 8, false), carbonMat));

    const mirrorShellGeo = createLoftedShell([
      { z: 0.59, y: 1.05, w: 0.018, h: 0.012 },
      { z: 0.555, y: 1.055, w: 0.072, h: 0.036 },
      { z: 0.538, y: 1.055, w: 0.068, h: 0.034 },
    ], 10, 18, true);
    mirrorShellGeo.translate(side * 0.37, 0, 0);
    leanPivot.add(new THREE.Mesh(mirrorShellGeo, carbonMat));

    const mirrorGlass = new THREE.Mesh(
      new THREE.CircleGeometry(0.048, 20),
      chromeMat
    );
    mirrorGlass.scale.set(1.35, 0.72, 1);
    mirrorGlass.position.set(side * 0.37, 1.055, 0.535);
    mirrorGlass.rotation.y = Math.PI + side * 0.18;
    leanPivot.add(mirrorGlass);
  }

  // 512x256 高解析全彩 OLED 競技液晶儀表板
  const dashCanvas = document.createElement('canvas');
  dashCanvas.width = 512;
  dashCanvas.height = 256;
  const dashCtx = dashCanvas.getContext('2d');
  const dashTex = new THREE.CanvasTexture(dashCanvas);
  dashTex.colorSpace = THREE.SRGBColorSpace;

  const dashHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.022, 6), carbonMat);
  dashHousing.rotation.x = Math.PI / 2 - 0.52;
  dashHousing.scale.set(1.35, 1, 0.68);
  dashHousing.position.set(0, 0.068, 0.125);
  steerAssembly.add(dashHousing);

  const dashScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.195, 0.098),
    new THREE.MeshBasicMaterial({ map: dashTex })
  );
  dashScreen.position.set(0, 0.064, 0.112);
  dashScreen.rotation.y = Math.PI;
  dashScreen.rotation.x = 0.52;
  steerAssembly.add(dashScreen);

  // 第一人稱安全帽視野錨點 (精準對準風鏡與 OLED 儀表上方開闊道路視野)
  const cockpitCamAnchor = new THREE.Object3D();
  cockpitCamAnchor.position.set(0, 1.24, 0.04);
  const cockpitLookAnchor = new THREE.Object3D();
  cockpitLookAnchor.position.set(0, 1.12, 18.0);
  leanPivot.add(cockpitCamAnchor);
  leanPivot.add(cockpitLookAnchor);

  // 6. 有機流線連身防摔皮衣騎士 + AGV 風格電鍍鏡片破風安全帽 (支援動態側掛磨膝 Hang-off！)
  const rider = buildArticulatedRacingRider(paintMat, accentMat, carbonMat, chromeMat);
  leanPivot.add(rider.group);

  return {
    root,
    pitchPivot,
    leanPivot,
    frontWheel,
    rearWheel,
    steerAssembly,
    paintMat,
    accentMat,
    tailLightMat,
    brakeGlow,
    dashCtx,
    dashTex,
    cockpitCamAnchor,
    cockpitLookAnchor,
    rider,
  };
}

function buildForgedSportWheel(majorR, tubeR, isFront, tireMat, rimMat, rotorMat, caliperMat) {
  const g = new THREE.Group();

  // 真實圓弧胎肩半熱熔賽車胎 (TorusGeometry 壓彎時圓弧胎邊自然貼地！)
  const tire = new THREE.Mesh(new THREE.TorusGeometry(majorR, tubeR, 30, 68), tireMat);
  tire.rotation.y = Math.PI / 2;
  tire.scale.set(1, 1, isFront ? 0.82 : 1.06);
  g.add(tire);

  // 鋁合金內輪圈桶身 (遮蔽胎內中空並呈現深凹金屬輪圈質感)
  const barrelW = isFront ? 0.105 : 0.168;
  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(majorR - tubeR * 0.42, majorR - tubeR * 0.42, barrelW, 36, 1, true),
    rimMat
  );
  barrel.rotation.z = Math.PI / 2;
  g.add(barrel);

  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, barrelW + 0.03, 18), rimMat);
  hub.rotation.z = Math.PI / 2;
  g.add(hub);

  // 10 輻 Marchesini Y 型鍛造輪框肋條
  const spokeLen = majorR - tubeR * 0.42 - 0.035;
  for (let i = 0; i < 5; i++) {
    const baseAngle = (i / 5) * Math.PI * 2;
    for (const splay of [-0.16, 0.16]) {
      const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.013, spokeLen, 8), rimMat);
      const midR = 0.042 + spokeLen * 0.48;
      const a = baseAngle + splay;
      spoke.position.set(0, Math.cos(a) * midR, Math.sin(a) * midR);
      spoke.rotation.x = a + splay * 0.8;
      g.add(spoke);
    }
  }

  // 打孔通風浮動碟盤 (前輪雙碟、後輪單碟)
  const rotorRadius = isFront ? 0.162 : 0.125;
  const sides = isFront ? [-1, 1] : [1];
  for (const side of sides) {
    const disc = new THREE.Mesh(new THREE.CircleGeometry(rotorRadius, 36), rotorMat);
    disc.rotation.y = Math.PI / 2;
    disc.position.x = side * (barrelW * 0.5 + 0.012);
    g.add(disc);
  }

  // 後輪金色齒盤
  if (!isFront) {
    const sprocket = new THREE.Mesh(new THREE.RingGeometry(0.055, 0.118, 28), caliperMat);
    sprocket.rotation.y = Math.PI / 2;
    sprocket.position.x = -(barrelW * 0.5 + 0.014);
    g.add(sprocket);
  }

  return g;
}

function buildArticulatedRacingRider(paintMat, accentMat, carbonMat, iridiumVisorMat) {
  const group = new THREE.Group();
  group.position.set(0, 0.78, -0.28);

  const leatherMat = new THREE.MeshPhysicalMaterial({
    color: 0x161922,
    roughness: 0.48,
    metalness: 0.1,
    clearcoat: 0.35,
  });

  // 臀部與骨盆樞紐 (支援壓彎內移側掛 Hip Shift)
  const hipGroup = new THREE.Group();
  group.add(hipGroup);

  const pelvis = new THREE.Mesh(new THREE.CapsuleGeometry(0.115, 0.08, 12, 20), leatherMat);
  pelvis.rotation.z = Math.PI / 2;
  pelvis.position.set(0, 0.04, -0.04);
  hipGroup.add(pelvis);

  // 流線前傾軀幹 + MotoGP 空氣力學背枕駝峰 (Speed Hump)
  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.06, -0.02);
  torsoPivot.rotation.x = 0.76; // 戰鬥趴車姿勢
  hipGroup.add(torsoPivot);

  const torsoGeo = createLoftedShell([
    { z: 0.02, y: 0.0, w: 0.13, h: 0.095, topPower: 0.88 },
    { z: 0.01, y: 0.18, w: 0.155, h: 0.112, topPower: 0.85 },
    { z: 0.0, y: 0.36, w: 0.182, h: 0.118, topPower: 0.85 },
    { z: 0.01, y: 0.46, w: 0.115, h: 0.082, topPower: 0.95 },
  ], 22, 26, true);
  // createLoftedShell 沿 Z 延伸，轉為沿軀幹 +Y 脊椎延伸
  torsoGeo.rotateX(-Math.PI / 2);
  torsoPivot.add(new THREE.Mesh(torsoGeo, leatherMat));

  // 背部廠隊塗裝空氣力學駝峰
  const humpGeo = createLoftedShell([
    { z: 0.10, y: -0.08, w: 0.055, h: 0.025 },
    { z: 0.25, y: -0.105, w: 0.085, h: 0.058 },
    { z: 0.41, y: -0.09, w: 0.072, h: 0.046 },
  ], 16, 20, true);
  humpGeo.rotateX(-Math.PI / 2);
  torsoPivot.add(new THREE.Mesh(humpGeo, paintMat));

  // 雙肩鈦合金防摔護塊與雙臂握把姿勢
  for (const side of [-1, 1]) {
    const shoulderCap = new THREE.Mesh(new THREE.SphereGeometry(0.062, 16, 14), paintMat);
    shoulderCap.position.set(side * 0.175, 0.38, 0.02);
    torsoPivot.add(shoulderCap);

    const upperArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.046, 0.21, 10, 16), leatherMat);
    upperArm.position.set(side * 0.20, 0.31, 0.14);
    upperArm.rotation.x = 1.05;
    upperArm.rotation.z = side * -0.18;
    torsoPivot.add(upperArm);

    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.040, 0.22, 10, 16), accentMat);
    forearm.position.set(side * 0.21, 0.25, 0.34);
    forearm.rotation.x = 1.38;
    forearm.rotation.z = side * 0.08;
    torsoPivot.add(forearm);
  }

  // AGV Pista GP RR 風格破風鴨尾全罩安全帽 + 電鍍反射鏡片
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.48, 0.05);
  headPivot.rotation.x = -0.64; // 抬頭注視彎道出彎點
  torsoPivot.add(headPivot);

  const helmetGeo = createLoftedShell([
    { z: 0.155, y: -0.02, w: 0.068, h: 0.058, topPower: 0.95 }, // 破風尖下巴
    { z: 0.06, y: 0.025, w: 0.118, h: 0.125, topPower: 0.90 },   // 鏡片臉頰
    { z: -0.05, y: 0.035, w: 0.122, h: 0.132, topPower: 0.88 },  // 頭頂圓弧
    { z: -0.17, y: 0.025, w: 0.082, h: 0.082, topPower: 0.82 },  // 空氣力學大鴨尾擾流器
  ], 24, 28, true);
  headPivot.add(new THREE.Mesh(helmetGeo, paintMat));

  const visor = new THREE.Mesh(
    new THREE.SphereGeometry(0.123, 24, 16, -0.95, 1.9, 0.95, 0.72),
    iridiumVisorMat
  );
  visor.rotation.x = Math.PI / 2;
  visor.position.set(0, 0.03, 0.035);
  headPivot.add(visor);

  // 左右大腿、磨膝滑塊 (Knee Sliders) 與車靴 (壓彎時內側膝蓋外開磨膝！)
  const leftLegPivot = new THREE.Group();
  const rightLegPivot = new THREE.Group();
  hipGroup.add(leftLegPivot, rightLegPivot);

  [(1), (-1)].forEach((side, idx) => {
    const legPiv = idx === 0 ? leftLegPivot : rightLegPivot;
    // 注意車頭朝 +Z 時：+X 為騎士左腿，-X 為騎士右腿！
    legPiv.position.set(side * 0.105, 0.02, 0.0);

    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.23, 10, 16), leatherMat);
    thigh.position.set(side * 0.035, -0.07, 0.14);
    thigh.rotation.x = 1.15;
    thigh.rotation.y = side * 0.14;
    legPiv.add(thigh);

    // 膝蓋磨塊
    const kneeSlider = new THREE.Mesh(new THREE.SphereGeometry(0.034, 12, 10), carbonMat);
    kneeSlider.scale.set(0.5, 0.85, 1.15);
    kneeSlider.position.set(side * 0.095, -0.14, 0.26);
    legPiv.add(kneeSlider);

    const calf = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.22, 10, 16), leatherMat);
    calf.position.set(side * 0.055, -0.24, 0.13);
    calf.rotation.x = -0.68;
    legPiv.add(calf);

    const boot = new THREE.Mesh(new THREE.CapsuleGeometry(0.038, 0.11, 8, 14), leatherMat);
    boot.position.set(side * 0.058, -0.34, 0.06);
    boot.rotation.x = 1.35;
    legPiv.add(boot);
  });

  return {
    group,
    hipGroup,
    torsoPivot,
    headPivot,
    leftLegPivot,
    rightLegPivot,
  };
}
