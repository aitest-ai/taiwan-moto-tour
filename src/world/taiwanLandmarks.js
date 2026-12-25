import * as THREE from 'three';
import { LANDMARKS, ROAD_HALF_WIDTH } from './roadNetwork.js';
import { OFFSHORE_ISLANDS } from './taiwanGeo.js';

// 建立漢字木牌 / 石碑 / 牌樓匾額 Canvas 貼圖
export function createSignTexture(text, subtext = '', opts = {}) {
  const {
    bg = '#0b6e4f',
    fg = '#ffffff',
    border = '#ffffff',
    width = 512,
    height = 192,
    badge = '',
    badgeBg = '#1d4ed8',
  } = opts;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = border;
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, width - 20, height - 20);

  let textCenterX = width * 0.5;
  if (badge) {
    ctx.fillStyle = badgeBg;
    ctx.fillRect(26, 32, 108, 64);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.strokeRect(26, 32, 108, 64);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 32px "Noto Sans TC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(badge, 80, 64);
    textCenterX = width * 0.58;
  }

  ctx.fillStyle = fg;
  ctx.font = `900 ${subtext ? 44 : 52}px "Noto Sans TC", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, textCenterX, subtext ? height * 0.40 : height * 0.52);

  if (subtext) {
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.font = '700 28px "Noto Sans TC", sans-serif';
    ctx.fillText(subtext, textCenterX, height * 0.74);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildTaiwanLandmarks(scene, roadNetwork) {
  const group = new THREE.Group();
  group.name = 'TaiwanLandmarks';

  const windRotors = [];
  let lighthouseBeam = null;
  const nightEmissiveMaterials = [];

  const getLM = (id) => LANDMARKS.find((l) => l.id === id);

  // 1. 台北 101 摩天大樓與信義商圈建築天際線
  const lm101 = getLM('taipei101');
  if (lm101?.roadPos) {
    const t101 = buildTaipei101(nightEmissiveMaterials);
    const pos = lm101.roadPos.clone().addScaledVector(lm101.roadRight, 42);
    pos.y = roadNetwork.getCarvedTerrainHeight(pos.x, pos.z) - 0.5;
    t101.position.copy(pos);
    group.add(t101);

    // 周邊信義區玻璃帷幕大樓群
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x1e3a5f,
      roughness: 0.25,
      metalness: 0.75,
      emissive: 0x172554,
      emissiveIntensity: 0.4,
    });
    nightEmissiveMaterials.push(glassMat);
    const offsets = [
      [-38, 35, 42], [-45, -45, 55], [46, -65, 48], [62, 50, 38], [-52, 95, 34],
    ];
    for (const [ox, oz, h] of offsets) {
      const bx = lm101.roadPos.x + ox;
      const bz = lm101.roadPos.z + oz;
      const near = roadNetwork.getNearestSample(bx, bz);
      if (near && near.dist < ROAD_HALF_WIDTH + 9) continue;
      const b = new THREE.Mesh(new THREE.BoxGeometry(16, h, 16), glassMat);
      b.position.set(bx, roadNetwork.getCarvedTerrainHeight(bx, bz) + h * 0.5, bz);
      b.castShadow = true;
      group.add(b);
    }
  }

  // 2. 九份山城紅燈籠茶樓階梯群
  const lmJiufen = getLM('jiufen');
  if (lmJiufen?.roadPos) {
    const jf = buildJiufenTeahouses(nightEmissiveMaterials);
    const pos = lmJiufen.roadPos.clone().addScaledVector(lmJiufen.roadRight, 20);
    pos.y = lmJiufen.roadPos.y - 0.2;
    jf.position.copy(pos);
    jf.rotation.y = Math.atan2(-lmJiufen.roadRight.x, -lmJiufen.roadRight.z);
    group.add(jf);
  }

  // 3. 北宜金面大觀・遠眺龜山島觀景打卡台 + 強化龜山島海面龜首地貌
  const lmGuishan = getLM('guishan');
  if (lmGuishan?.roadPos) {
    const deck = buildScenicMonument(
      '北宜公路・金面大觀',
      '遠眺太平洋龜山島觀景台',
      '#78350f'
    );
    const pos = lmGuishan.roadPos.clone().addScaledVector(lmGuishan.roadRight, -(ROAD_HALF_WIDTH + 5.5));
    pos.y = lmGuishan.roadPos.y;
    deck.position.copy(pos);
    deck.rotation.y = Math.atan2(lmGuishan.roadRight.x, lmGuishan.roadRight.z);
    group.add(deck);
  }
  // 龜山島龜首岩峰修飾
  const guishanIsl = OFFSHORE_ISLANDS[0];
  if (guishanIsl) {
    const headRock = new THREE.Mesh(
      new THREE.ConeGeometry(48, 42, 7),
      new THREE.MeshStandardMaterial({ color: 0x2d5a36, roughness: 0.9 })
    );
    headRock.position.set(guishanIsl.world.x + 135, 16, guishanIsl.world.z - 30);
    group.add(headRock);
  }

  // 4. 蘇花公路・清水斷崖石碑觀景台
  const lmQingshui = getLM('qingshui');
  if (lmQingshui?.roadPos) {
    const monument = buildQingshuiMonument();
    const pos = lmQingshui.roadPos.clone()
      .addScaledVector(lmQingshui.roadTangent, -38)
      .addScaledVector(lmQingshui.roadRight, -(ROAD_HALF_WIDTH + 3.8));
    pos.y = lmQingshui.roadPos.y;
    monument.position.copy(pos);
    monument.rotation.y = Math.atan2(lmQingshui.roadTangent.x, lmQingshui.roadTangent.z);
    group.add(monument);
  }

  // 5. 太魯閣國家公園・東西橫貫公路宮殿牌樓 (跨路正上方！)
  const lmTaroko = getLM('taroko');
  if (lmTaroko?.roadPos) {
    const wulingStart = roadNetwork.routes.wuling.samples[2];
    const arch = buildChineseArchway('東西橫貫公路', '太魯閣國家公園 TAROKO', '#b91c1c', '#d97706');
    arch.position.copy(wulingStart.pos);
    arch.rotation.y = Math.atan2(wulingStart.tangent.x, wulingStart.tangent.z);
    group.add(arch);
  }

  // 6. 合歡山・武嶺亭與「武嶺 3275M」經典地標牌樓
  const lmWuling = getLM('wuling');
  if (lmWuling?.roadPos) {
    const wulingPavilion = buildWulingPavilion();
    const pos = lmWuling.roadPos.clone().addScaledVector(lmWuling.roadRight, ROAD_HALF_WIDTH + 7.5);
    pos.y = lmWuling.roadPos.y;
    wulingPavilion.position.copy(pos);
    wulingPavilion.rotation.y = Math.atan2(-lmWuling.roadRight.x, -lmWuling.roadRight.z);
    group.add(wulingPavilion);
  }

  // 7. 花蓮靜浦・北回歸線標碑 (23.5°N 純白日晷高塔)
  const lmTropic = getLM('tropic');
  if (lmTropic?.roadPos) {
    const tower = buildTropicOfCancerTower();
    const pos = lmTropic.roadPos.clone().addScaledVector(lmTropic.roadRight, -(ROAD_HALF_WIDTH + 12));
    pos.y = lmTropic.roadPos.y - 0.3;
    tower.position.copy(pos);
    group.add(tower);
  }

  // 8. 台東太麻里・多良車站經典鮮紅看海欄杆與山腰月台
  const lmDuoliang = getLM('duoliang');
  if (lmDuoliang?.roadPos) {
    const station = buildDuoliangStation();
    const pos = lmDuoliang.roadPos.clone().addScaledVector(lmDuoliang.roadRight, ROAD_HALF_WIDTH + 8);
    pos.y = lmDuoliang.roadPos.y + 3.2;
    station.position.copy(pos);
    station.rotation.y = Math.atan2(lmDuoliang.roadTangent.x, lmDuoliang.roadTangent.z);
    group.add(station);
  }

  // 9. 屏東墾丁・鵝鑾鼻純白燈塔 (附夜間旋轉燈束)
  const lmEluanbi = getLM('eluanbi');
  if (lmEluanbi?.roadPos) {
    const { lighthouse, beam } = buildEluanbiLighthouse();
    lighthouseBeam = beam;
    const pos = lmEluanbi.roadPos.clone().addScaledVector(lmEluanbi.roadRight, -(ROAD_HALF_WIDTH + 22));
    pos.y = Math.max(2.0, roadNetwork.getCarvedTerrainHeight(pos.x, pos.z));
    lighthouse.position.copy(pos);
    group.add(lighthouse);
  }

  // 10. 高雄 85大樓與愛河港灣貨櫃天車
  const lmKh = getLM('kaohsiung85');
  if (lmKh?.roadPos) {
    const tower85 = buildKaohsiung85Tower(nightEmissiveMaterials);
    const pos = lmKh.roadPos.clone().addScaledVector(lmKh.roadRight, 40);
    pos.y = roadNetwork.getCarvedTerrainHeight(pos.x, pos.z) - 0.3;
    tower85.position.copy(pos);
    group.add(tower85);
  }

  // 11. 雲林西螺・傳統台灣媽祖廟大牌樓 (跨路迎賓)
  const lmXiluo = getLM('xiluo');
  if (lmXiluo?.roadPos) {
    const templeArch = buildChineseArchway('西螺福興媽祖', '風調雨順・環島平安', '#dc2626', '#f59e0b');
    const pos = lmXiluo.roadPos.clone().addScaledVector(lmXiluo.roadTangent, -48);
    templeArch.position.copy(pos);
    templeArch.rotation.y = Math.atan2(lmXiluo.roadTangent.x, lmXiluo.roadTangent.z);
    group.add(templeArch);
  }

  // 12. 西濱台61線 (彰化王功 -> 台中高美 -> 苗栗通霄落日大道 -> 桃園觀音) 巨型白色風力發電機群
  const loopSamples = roadNetwork.routes.loop.samples;
  for (let i = 0; i < loopSamples.length; i += 19) {
    const s = loopSamples[i];
    if (s.biome !== 'wind') continue;
    const side = -1; // 西側靠台灣海峽岸際
    const dist = ROAD_HALF_WIDTH + 24 + (i % 3) * 18;
    const wx = s.pos.x + s.right.x * side * dist;
    const wz = s.pos.z + s.right.z * side * dist;
    const wy = Math.max(0.5, roadNetwork.getCarvedTerrainHeight(wx, wz));
    const { turbine, rotor } = buildWindTurbine();
    turbine.position.set(wx, wy, wz);
    turbine.rotation.y = -0.8; // 面向台灣海峽海風
    rotor.rotation.z = i * 0.7;
    windRotors.push(rotor);
    group.add(turbine);
  }

  // 13. 淡水漁人碼頭・純白單塔斜張情人橋
  const lmTamsui = getLM('tamsui');
  if (lmTamsui?.roadPos) {
    const bridge = buildLoversBridge(nightEmissiveMaterials);
    const pos = lmTamsui.roadPos.clone().addScaledVector(lmTamsui.roadRight, -(ROAD_HALF_WIDTH + 24));
    pos.y = 1.5;
    bridge.position.copy(pos);
    bridge.rotation.y = Math.atan2(lmTamsui.roadTangent.x, lmTamsui.roadTangent.z);
    group.add(bridge);
  }

  scene.add(group);

  return {
    group,
    update(dt, time, nightFactor) {
      for (let i = 0; i < windRotors.length; i++) {
        windRotors[i].rotation.z += dt * (1.25 + (i % 3) * 0.15);
      }
      if (lighthouseBeam) {
        lighthouseBeam.rotation.y += dt * 0.95;
        lighthouseBeam.visible = nightFactor > 0.25;
      }
      for (const mat of nightEmissiveMaterials) {
        mat.emissiveIntensity = 0.15 + nightFactor * 1.15;
      }
    },
  };
}

function buildTaipei101(nightMats) {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    roughness: 0.2,
    metalness: 0.78,
    emissive: 0x0c4a6e,
    emissiveIntensity: 0.35,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.35,
    metalness: 0.7,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfbbf24,
    emissiveIntensity: 0.9,
  });
  nightMats.push(bodyMat, glowMat);

  // 裙樓與基座金字塔截角塔身
  const podium = new THREE.Mesh(new THREE.BoxGeometry(34, 16, 34), trimMat);
  podium.position.y = 8;
  g.add(podium);

  const baseTower = new THREE.Mesh(new THREE.CylinderGeometry(11.5, 14.5, 32, 4), bodyMat);
  baseTower.rotation.y = Math.PI / 4;
  baseTower.position.y = 30;
  g.add(baseTower);

  // 經典 8 節倒梯形「竹節」塔樓 (步步高升)
  let curY = 46;
  for (let i = 0; i < 8; i++) {
    const segH = 12.5;
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(12.2, 9.8, segH, 4), bodyMat);
    seg.rotation.y = Math.PI / 4;
    seg.position.y = curY + segH * 0.5;
    seg.castShadow = true;
    g.add(seg);

    // 節間如意雲紋燈帶
    const belt = new THREE.Mesh(new THREE.BoxGeometry(17.6, 1.1, 17.6), glowMat);
    belt.position.y = curY + segH;
    g.add(belt);
    curY += segH;
  }

  // 塔尖與 508m 避雷針尖塔
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 7.2, 14, 4), bodyMat);
  crown.rotation.y = Math.PI / 4;
  crown.position.y = curY + 7;
  g.add(crown);

  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 1.4, 24, 8), glowMat);
  spire.position.y = curY + 25;
  g.add(spire);

  return g;
}

function buildJiufenTeahouses(nightMats) {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.85 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });
  const winMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.8,
  });
  const lanternMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 1.2,
  });
  nightMats.push(winMat, lanternMat);

  // 依山而建的三層阿妹茶樓風格木造樓閣
  for (let tier = 0; tier < 3; tier++) {
    const w = 16 - tier * 2.2;
    const d = 11 - tier * 1.2;
    const h = 4.6;
    const y = tier * 4.8 + h * 0.5;
    const z = -tier * 2.6;

    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), woodMat);
    body.position.set(0, y, z);
    body.castShadow = true;
    g.add(body);

    const winBand = new THREE.Mesh(new THREE.BoxGeometry(w + 0.2, 1.7, d + 0.2), winMat);
    winBand.position.set(0, y + 0.4, z);
    g.add(winBand);

    const roof = new THREE.Mesh(new THREE.ConeGeometry(w * 0.82, 2.2, 4), roofMat);
    roof.rotation.y = Math.PI / 4;
    roof.position.set(0, y + h * 0.5 + 1.0, z);
    g.add(roof);

    // 整排九份紅燈籠
    const lanternGeo = new THREE.SphereGeometry(0.38, 8, 8);
    for (let lx = -w * 0.45; lx <= w * 0.45; lx += 1.8) {
      const lan = new THREE.Mesh(lanternGeo, lanternMat);
      lan.scale.y = 1.3;
      lan.position.set(lx, y + h * 0.45, z + d * 0.55 + 0.4);
      g.add(lan);
    }
  }

  // 直式招牌「九份老街・阿妹茶酒館」
  const signTex = createSignTexture('九份山城', '悲情城市・紅燈籠老街', {
    bg: '#7f1d1d',
    fg: '#fde68a',
    border: '#f59e0b',
  });
  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(7.5, 2.8, 0.35),
    new THREE.MeshBasicMaterial({ map: signTex })
  );
  sign.position.set(0, 17.5, -3);
  g.add(sign);

  return g;
}

function buildQingshuiMonument() {
  const g = new THREE.Group();
  const marbleMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.6 });
  const base = new THREE.Mesh(new THREE.BoxGeometry(6.5, 1.2, 4.5), marbleMat);
  base.position.y = 0.6;
  g.add(base);

  const steleTex = createSignTexture('清水斷崖', '台灣八景・太平洋絕壁', {
    bg: '#cbd5e1',
    fg: '#991b1b',
    border: '#475569',
  });
  const stele = new THREE.Mesh(
    new THREE.BoxGeometry(4.8, 3.2, 0.7),
    new THREE.MeshStandardMaterial({ map: steleTex, roughness: 0.5 })
  );
  stele.position.y = 2.8;
  g.add(stele);
  return g;
}

function buildChineseArchway(title, subtitle, pillarHex, roofHex) {
  const g = new THREE.Group();
  const pillarMat = new THREE.MeshStandardMaterial({ color: pillarHex, roughness: 0.5 });
  const roofMat = new THREE.MeshStandardMaterial({ color: roofHex, roughness: 0.4, metalness: 0.2 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.3 });

  const spanHalf = ROAD_HALF_WIDTH + 1.5;
  for (const x of [-spanHalf, -spanHalf + 2.5, spanHalf - 2.5, spanHalf]) {
    const h = Math.abs(x) < spanHalf - 1 ? 8.8 : 7.4;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, h, 12), pillarMat);
    col.position.set(x, h * 0.5, 0);
    col.castShadow = true;
    g.add(col);
  }

  // 主橫樑與雙面匾額
  const beam = new THREE.Mesh(new THREE.BoxGeometry(spanHalf * 2 + 2.5, 1.6, 1.1), goldMat);
  beam.position.y = 7.6;
  g.add(beam);

  const plaqueTex = createSignTexture(title, subtitle, {
    bg: '#7f1d1d',
    fg: '#fde047',
    border: '#facc15',
  });
  const plaqueMat = new THREE.MeshBasicMaterial({ map: plaqueTex });
  for (const zOff of [0.62, -0.62]) {
    const plaque = new THREE.Mesh(new THREE.PlaneGeometry(10.5, 3.2), plaqueMat);
    plaque.position.set(0, 8.8, zOff);
    if (zOff < 0) plaque.rotation.y = Math.PI;
    g.add(plaque);
  }

  // 燕尾飛簷琉璃瓦屋頂
  const mainRoof = new THREE.Mesh(new THREE.BoxGeometry(spanHalf * 2 + 4.4, 0.9, 3.2), roofMat);
  mainRoof.position.y = 10.6;
  g.add(mainRoof);

  return g;
}

function buildWulingPavilion() {
  const g = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.9 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.75 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x065f46, roughness: 0.55 });

  // 石砌高台階梯
  const platform = new THREE.Mesh(new THREE.BoxGeometry(16, 2.6, 12), stoneMat);
  platform.position.y = 1.3;
  g.add(platform);

  // 武嶺亭四角木亭
  for (const [px, pz] of [[-4.5, -3], [4.5, -3], [-4.5, 3], [4.5, 3]]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 4.5, 8), woodMat);
    post.position.set(px, 4.8, pz);
    g.add(post);
  }
  const roof = new THREE.Mesh(new THREE.ConeGeometry(7.8, 3.2, 4), roofMat);
  roof.rotation.y = Math.PI / 4;
  roof.position.set(0, 8.5, 0);
  g.add(roof);

  // 全台灣騎士必拍「武嶺 標高3275公尺」打卡碑牌！
  const signTex = createSignTexture('武 嶺', '標高 3275 公尺・台灣公路最高點', {
    bg: '#451a03',
    fg: '#fef3c7',
    border: '#d97706',
  });
  const signBoard = new THREE.Mesh(
    new THREE.BoxGeometry(6.2, 2.6, 0.45),
    new THREE.MeshBasicMaterial({ map: signTex })
  );
  signBoard.position.set(0, 4.2, 5.6);
  g.add(signBoard);

  return g;
}

function buildTropicOfCancerTower() {
  const g = new THREE.Group();
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 });

  // 左右兩片高聳純白夾縫塔柱 (象徵夏至正午陽光直射無影)
  for (const side of [-1.1, 1.1]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.5, 28, 3.8), whiteMat);
    pillar.position.set(side, 14, 0);
    pillar.castShadow = true;
    g.add(pillar);
  }

  const plaqueTex = createSignTexture('北回歸線標', 'TROPIC OF CANCER 23.5°N', {
    bg: '#0284c7',
    fg: '#ffffff',
    border: '#e0f2fe',
  });
  const plaque = new THREE.Mesh(
    new THREE.BoxGeometry(6.5, 2.4, 0.5),
    new THREE.MeshBasicMaterial({ map: plaqueTex })
  );
  plaque.position.set(0, 4.2, 2.3);
  g.add(plaque);

  return g;
}

function buildDuoliangStation() {
  const g = new THREE.Group();
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.85 });
  const redRailMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 });

  // 依山鐵道高架月台與鮮紅海景欄杆
  const deck = new THREE.Mesh(new THREE.BoxGeometry(7.5, 1.2, 46), concreteMat);
  deck.position.y = 0;
  g.add(deck);

  for (let z = -22; z <= 22; z += 2.2) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.4, 0.18), redRailMat);
    post.position.set(-3.5, 1.2, z);
    g.add(post);
  }
  const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 45), redRailMat);
  topBar.position.set(-3.5, 1.85, 0);
  g.add(topBar);

  const signTex = createSignTexture('多良車站', '全台灣最美看海車站', {
    bg: '#1e3a8a',
    fg: '#ffffff',
    border: '#ef4444',
  });
  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(0.4, 2.4, 6.8),
    new THREE.MeshBasicMaterial({ map: signTex })
  );
  sign.position.set(-3.2, 3.2, 0);
  g.add(sign);

  return g;
}

function buildEluanbiLighthouse() {
  const lighthouse = new THREE.Group();
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.6 });
  const glowMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });

  // 純白圓形圍牆堡壘與圓柱塔身
  const fortWall = new THREE.Mesh(new THREE.CylinderGeometry(11, 11.5, 3.2, 20), whiteMat);
  fortWall.position.y = 1.6;
  lighthouse.add(fortWall);

  const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 3.9, 22, 20), whiteMat);
  tower.position.y = 11;
  tower.castShadow = true;
  lighthouse.add(tower);

  const gallery = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 3.6, 0.9, 20), darkMat);
  gallery.position.y = 22.2;
  lighthouse.add(gallery);

  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.3, 3.2, 16), glowMat);
  lantern.position.y = 24.1;
  lighthouse.add(lantern);

  const dome = new THREE.Mesh(new THREE.SphereGeometry(2.45, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), darkMat);
  dome.position.y = 25.6;
  lighthouse.add(dome);

  // 夜間旋轉燈束
  const beamPivot = new THREE.Group();
  beamPivot.position.y = 24.1;
  const coneGeo = new THREE.ConeGeometry(16, 95, 16, 1, true);
  coneGeo.rotateZ(Math.PI / 2);
  coneGeo.translate(48, 0, 0);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0.18,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  beamPivot.add(new THREE.Mesh(coneGeo, beamMat));
  lighthouse.add(beamPivot);

  return { lighthouse, beam: beamPivot };
}

function buildKaohsiung85Tower(nightMats) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.25,
    metalness: 0.8,
    emissive: 0x1e3a8a,
    emissiveIntensity: 0.4,
  });
  nightMats.push(mat);

  // 高雄 85 大樓經典「高」字雙柱懸空拱頂造型
  const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(12, 62, 18), mat);
  leftLeg.position.set(-11, 31, 0);
  g.add(leftLeg);

  const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(12, 62, 18), mat);
  rightLeg.position.set(11, 31, 0);
  g.add(rightLeg);

  const centerTower = new THREE.Mesh(new THREE.BoxGeometry(16, 58, 16), mat);
  centerTower.position.set(0, 76, 0);
  g.add(centerTower);

  const crown = new THREE.Mesh(new THREE.ConeGeometry(11.5, 18, 4), mat);
  crown.rotation.y = Math.PI / 4;
  crown.position.set(0, 114, 0);
  g.add(crown);

  return g;
}

function buildWindTurbine() {
  const turbine = new THREE.Group();
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.35, metalness: 0.2 });

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.85, 48, 12), whiteMat);
  mast.position.y = 24;
  mast.castShadow = true;
  turbine.add(mast);

  const nacelle = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.4, 5.2), whiteMat);
  nacelle.position.set(0, 48, 0.8);
  turbine.add(nacelle);

  const rotor = new THREE.Group();
  rotor.position.set(0, 48, 3.6);

  const hub = new THREE.Mesh(new THREE.SphereGeometry(1.2, 10, 10), whiteMat);
  rotor.add(hub);

  const bladeGeo = new THREE.BoxGeometry(1.15, 22, 0.28);
  bladeGeo.translate(0, 11, 0);
  for (let b = 0; b < 3; b++) {
    const blade = new THREE.Mesh(bladeGeo, whiteMat);
    blade.rotation.z = (b * Math.PI * 2) / 3;
    rotor.add(blade);
  }

  turbine.add(rotor);
  return { turbine, rotor };
}

function buildLoversBridge(nightMats) {
  const g = new THREE.Group();
  const whiteMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.3,
    emissive: 0xec4899,
    emissiveIntensity: 0.2,
  });
  nightMats.push(whiteMat);

  // 彎拱白色跨港橋面與斜單塔鋼索
  const deck = new THREE.Mesh(new THREE.BoxGeometry(6, 1.2, 68), whiteMat);
  deck.position.set(0, 6.5, 0);
  g.add(deck);

  const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.5, 38, 10), whiteMat);
  pylon.position.set(0, 18, -14);
  pylon.rotation.x = 0.24;
  g.add(pylon);

  for (let i = 0; i < 6; i++) {
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 34 + i * 3, 6), whiteMat);
    cable.position.set(0, 19, -4 + i * 4.5);
    cable.rotation.x = 0.55 + i * 0.08;
    g.add(cable);
  }

  return g;
}

function buildScenicMonument(title, sub, colorHex) {
  const g = new THREE.Group();
  const deck = new THREE.Mesh(
    new THREE.BoxGeometry(8, 0.6, 5),
    new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85 })
  );
  deck.position.y = 0.3;
  g.add(deck);

  const tex = createSignTexture(title, sub, { bg: colorHex, fg: '#fef3c7', border: '#fbbf24' });
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(5.6, 2.2, 0.3),
    new THREE.MeshBasicMaterial({ map: tex })
  );
  board.position.set(0, 2.2, 0);
  g.add(board);
  return g;
}
