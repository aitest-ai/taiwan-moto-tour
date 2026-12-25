import * as THREE from 'three';
import { ROAD_HALF_WIDTH } from './roadNetwork.js';
import { createSignTexture } from './taiwanLandmarks.js';

// 建立台灣省道指標路牌、山路橘色反射鏡、紅綠燈、路燈、台灣透天厝騎樓街屋、24H超商、加油站與全島生態林相
export function buildTaiwanScenery(scene, roadNetwork) {
  const group = new THREE.Group();
  group.name = 'TaiwanStreetscapeAndFlora';

  const streetLampBulbs = [];
  const neonSigns = [];

  // 1. 台灣特色公路綠底指示牌與山路橘色凸面反射鏡
  group.add(buildHighwaySignsAndMirrors(roadNetwork));

  // 2. 台灣透天厝騎樓街景、7-11/全家風格超商、中油風格加油站與直式霓虹招牌
  group.add(buildTaiwanTownStreets(roadNetwork, neonSigns));

  // 3. 省道彎臂路燈與台灣三色紅綠燈桿
  group.add(buildStreetLightsAndSignals(roadNetwork, streetLampBulbs));

  // 4. 全島台灣植物生態 (墾丁花東椰子檳榔樹、平地榕樹樟樹、合歡山紅檜冷杉針葉林)
  group.add(buildTaiwanFlora(roadNetwork));

  scene.add(group);

  return {
    group,
    update(nightFactor) {
      for (const mat of streetLampBulbs) {
        mat.color.setHex(nightFactor > 0.25 ? 0xffdfa0 : 0x64748b);
      }
      for (const mat of neonSigns) {
        mat.emissiveIntensity = 0.35 + nightFactor * 1.25;
      }
    },
  };
}

function buildHighwaySignsAndMirrors(roadNetwork) {
  const g = new THREE.Group();
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.7, roughness: 0.35 });
  const orangeHoodMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.4 });
  const mirrorFaceMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.95, roughness: 0.08 });

  // 精選關鍵路段設立台灣標準省道綠底白字龍門架 / 路側牌
  const signDefs = [
    { route: 'loop', u: 0.015, title: '基隆 18  九份 32', sub: '↑ 環島1號線・北部濱海', badge: '台2', badgeBg: '#1d4ed8' },
    { route: 'loop', u: 0.145, title: '坪林 15  宜蘭 38', sub: '↑ 北宜公路・九彎十八拐', badge: '台9', badgeBg: '#1d4ed8' },
    { route: 'loop', u: 0.285, title: '東澳 14  清水斷崖', sub: '↑ 蘇花景觀公路・注意落石', badge: '台9', badgeBg: '#1d4ed8' },
    { route: 'loop', u: 0.368, title: '↑ 花蓮 台11  ↗ 武嶺 台14甲', sub: '前方太魯閣峽谷岔路 (右轉攻頂3275m)', badge: '台8', badgeBg: '#dc2626' },
    { route: 'loop', u: 0.455, title: '豐濱北回歸線・台東', sub: '↑ 花東海岸蔚藍公路', badge: '台11', badgeBg: '#1d4ed8' },
    { route: 'loop', u: 0.545, title: '太麻里多良車站 8', sub: '↑ 南迴山海景觀大道', badge: '台9', badgeBg: '#1d4ed8' },
    { route: 'loop', u: 0.618, title: '鵝鑾鼻燈塔・墾丁', sub: '↑ 台灣最南端國家公園', badge: '台26', badgeBg: '#1d4ed8' },
    { route: 'loop', u: 0.725, title: '高雄港都・台南安平', sub: '↑ 西部濱海公路北上', badge: '台17', badgeBg: '#1d4ed8' },
    { route: 'loop', u: 0.798, title: '↑ 西濱台61  ↗ 埔里武嶺 台14', sub: '西螺大橋環島交會點', badge: '台1', badgeBg: '#1d4ed8' },
    { route: 'loop', u: 0.875, title: '通霄落日大道・白沙屯', sub: '↑ 西濱快速公路', badge: '台61', badgeBg: '#dc2626' },
    { route: 'loop', u: 0.958, title: '淡水情人橋・台北 15', sub: '↑ 即將完成環島壯遊一圈！', badge: '環島1', badgeBg: '#854d0e' },
    { route: 'wuling', u: 0.12, title: '天祥 18  合歡山武嶺 56', sub: '↑ 中橫峽谷爬升路段', badge: '台8', badgeBg: '#1d4ed8' },
    { route: 'wuling', u: 0.42, title: '合歡山・武嶺 3275M', sub: '↑ 台灣公路最高點雲海段', badge: '台14甲', badgeBg: '#1d4ed8' },
    { route: 'wuling', u: 0.68, title: '清境農場・埔里・西螺', sub: '↑ 下坡連續彎路請減速', badge: '台14', badgeBg: '#1d4ed8' },
  ];

  for (const sd of signDefs) {
    const route = roadNetwork.routes[sd.route];
    const idx = Math.min(route.samples.length - 1, Math.floor(sd.u * route.samples.length));
    const s = route.samples[idx];
    const yaw = Math.atan2(s.tangent.x, s.tangent.z);

    const gantry = new THREE.Group();
    gantry.position.copy(s.pos);
    gantry.rotation.y = yaw;

    const span = ROAD_HALF_WIDTH + 1.3;
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 7.2, 8), poleMat);
      post.position.set(side * span, 3.6, 0);
      gantry.add(post);
    }
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, span * 2 + 0.4, 8), poleMat);
    bar.rotation.z = Math.PI / 2;
    bar.position.y = 6.7;
    gantry.add(bar);

    const tex = createSignTexture(sd.title, sd.sub, {
      bg: '#0b6e4f',
      fg: '#ffffff',
      border: '#ffffff',
      badge: sd.badge,
      badgeBg: sd.badgeBg,
      width: 640,
      height: 200,
    });
    const signMat = new THREE.MeshBasicMaterial({ map: tex });
    // 面向順時針來車 (-Z 方向看過來，因此朝向 -tangent 即 rotation.y = PI)
    const board = new THREE.Mesh(new THREE.BoxGeometry(9.6, 2.7, 0.22), signMat);
    board.position.set(0, 6.7, 0);
    gantry.add(board);

    g.add(gantry);
  }

  // 山路彎道特產：紅白相間鐵桿 + 橘色帽沿凸面反射鏡！
  const mirrorPoleGeo = new THREE.CylinderGeometry(0.08, 0.08, 3.2, 6);
  const hoodGeo = new THREE.CylinderGeometry(0.52, 0.52, 0.18, 12);
  hoodGeo.rotateX(Math.PI / 2);
  const faceGeo = new THREE.CylinderGeometry(0.44, 0.44, 0.21, 12);
  faceGeo.rotateX(Math.PI / 2);

  const mirrorTransforms = [];
  const dummy = new THREE.Object3D();

  for (const routeKey of Object.keys(roadNetwork.routes)) {
    const samples = roadNetwork.routes[routeKey].samples;
    for (let i = 4; i < samples.length - 4; i += 9) {
      const s = samples[i];
      if (s.biome !== 'mountain' && s.biome !== 'jiufen' && s.biome !== 'alpine') continue;
      const yaw = Math.atan2(-s.tangent.x, -s.tangent.z);
      dummy.position.set(
        s.pos.x + s.right.x * (ROAD_HALF_WIDTH + 1.0),
        s.pos.y + 1.6,
        s.pos.z + s.right.z * (ROAD_HALF_WIDTH + 1.0)
      );
      dummy.rotation.set(0, yaw - 0.35, 0);
      dummy.updateMatrix();
      mirrorTransforms.push(dummy.matrix.clone());
    }
  }

  if (mirrorTransforms.length > 0) {
    const poles = new THREE.InstancedMesh(mirrorPoleGeo, poleMat, mirrorTransforms.length);
    const hoods = new THREE.InstancedMesh(hoodGeo, orangeHoodMat, mirrorTransforms.length);
    const faces = new THREE.InstancedMesh(faceGeo, mirrorFaceMat, mirrorTransforms.length);
    const topOffset = new THREE.Matrix4().makeTranslation(0, 1.5, 0);

    mirrorTransforms.forEach((m, idx) => {
      poles.setMatrixAt(idx, m);
      const hm = m.clone().multiply(topOffset);
      hoods.setMatrixAt(idx, hm);
      faces.setMatrixAt(idx, hm);
    });
    g.add(poles, hoods, faces);
  }

  return g;
}

function buildTaiwanTownStreets(roadNetwork, neonSigns) {
  const g = new THREE.Group();

  // 台灣透天厝立面貼圖 (磁磚牆 + 鐵窗冷氣 + 騎樓)
  const facadeCanvas = document.createElement('canvas');
  facadeCanvas.width = 256;
  facadeCanvas.height = 512;
  const ctx = facadeCanvas.getContext('2d');
  ctx.fillStyle = '#d6cfc7';
  ctx.fillRect(0, 0, 256, 512);
  // 一樓台灣經典深暗騎樓開口
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(18, 390, 220, 122);
  ctx.fillStyle = '#fde68a';
  ctx.fillRect(36, 420, 184, 78);
  // 二至四樓鋁窗與鐵窗橫格
  for (let floor = 0; floor < 3; floor++) {
    const y = 40 + floor * 115;
    ctx.fillStyle = '#334155';
    ctx.fillRect(32, y, 82, 68);
    ctx.fillRect(142, y, 82, 68);
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 4;
    ctx.strokeRect(32, y, 82, 68);
    ctx.strokeRect(142, y, 82, 68);
    // 分離式冷氣室外機小白盒
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(116, y + 36, 22, 18);
  }
  const facadeTex = new THREE.CanvasTexture(facadeCanvas);
  facadeTex.colorSpace = THREE.SRGBColorSpace;

  const shophouseMat = new THREE.MeshStandardMaterial({
    map: facadeTex,
    roughness: 0.75,
  });

  // 台灣街頭經典直式發光招牌組
  const shopTexts = [
    { t: '24H 超商', bg: '#15803d', fg: '#ffffff', bd: '#ea580c' },
    { t: '台灣牛肉麵', bg: '#991b1b', fg: '#fef08a', bd: '#f59e0b' },
    { t: '機車行・輪胎', bg: '#1d4ed8', fg: '#ffffff', bd: '#facc15' },
    { t: '現撈海產熱炒', bg: '#be123c', fg: '#fde047', bd: '#ffffff' },
    { t: '珍珠奶茶手搖', bg: '#0f766e', fg: '#fef9c3', bd: '#2dd4bf' },
    { t: '環島驛站咖啡', bg: '#78350f', fg: '#fde68a', bd: '#f59e0b' },
  ];

  const signMaterials = shopTexts.map((st) => {
    const tex = createSignTexture(st.t, '', {
      bg: st.bg,
      fg: st.fg,
      border: st.bd,
      width: 256,
      height: 110,
    });
    const m = new THREE.MeshStandardMaterial({
      map: tex,
      emissive: new THREE.Color(st.bg),
      emissiveMap: tex,
      emissiveIntensity: 0.6,
    });
    neonSigns.push(m);
    return m;
  });

  // 台灣中油 CPC 風格藍白紅加油站頂棚材質
  const cpcTex = createSignTexture('台灣環島加油站', '98 / 95 無鉛汽油・重機休息站', {
    bg: '#1e3a8a',
    fg: '#ffffff',
    border: '#dc2626',
  });
  const cpcMat = new THREE.MeshStandardMaterial({
    map: cpcTex,
    emissive: 0x1e3a8a,
    emissiveMap: cpcTex,
    emissiveIntensity: 0.5,
  });
  neonSigns.push(cpcMat);

  const samples = roadNetwork.routes.loop.samples;
  for (let i = 0; i < samples.length; i += 7) {
    const s = samples[i];
    const isUrban = s.biome === 'urban' || s.biome === 'town' || s.biome === 'harbor';
    if (!isUrban || s.isBridge || s.gallery) continue;

    const yaw = Math.atan2(s.tangent.x, s.tangent.z);
    for (const side of [-1, 1]) {
      // 沿海港灣海側留空看海！
      if (s.biome === 'harbor' && side === -1) continue;

      const lateral = side * (ROAD_HALF_WIDTH + 9.2);
      const bx = s.pos.x + s.right.x * lateral;
      const bz = s.pos.z + s.right.z * lateral;

      // 確認不壓到其他岔路
      const check = roadNetwork.getNearestSample(bx, bz);
      if (check && check.dist < ROAD_HALF_WIDTH + 5.5) continue;

      const groundY = roadNetwork.getCarvedTerrainHeight(bx, bz);

      // 每隔一段設置一座台灣加油站或 24H 便利超商休息點
      if (i % 49 === 0 && side === 1) {
        const station = new THREE.Group();
        station.position.set(bx, groundY, bz);
        station.rotation.y = yaw;
        const canopy = new THREE.Mesh(new THREE.BoxGeometry(11, 1.4, 14), cpcMat);
        canopy.position.y = 6.2;
        station.add(canopy);
        const pillarMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc });
        for (const [px, pz] of [[-4, -5], [4, -5], [-4, 5], [4, 5]]) {
          const p = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 6.2, 8), pillarMat);
          p.position.set(px, 3.1, pz);
          station.add(p);
        }
        g.add(station);
        continue;
      }

      const h = s.biome === 'urban' ? 16 + (i % 4) * 5 : 11 + (i % 3) * 3.2;
      const house = new THREE.Mesh(new THREE.BoxGeometry(8.5, h, 10.5), shophouseMat);
      house.position.set(bx, groundY + h * 0.5 - 0.3, bz);
      house.rotation.y = yaw + (side > 0 ? -Math.PI / 2 : Math.PI / 2);
      house.castShadow = true;
      house.receiveShadow = true;
      g.add(house);

      // 懸掛伸出式台灣招牌
      const signMat = signMaterials[(i + (side > 0 ? 1 : 3)) % signMaterials.length];
      const signMesh = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.35, 0.32), signMat);
      const signLat = side * (ROAD_HALF_WIDTH + 3.6);
      signMesh.position.set(
        s.pos.x + s.right.x * signLat,
        groundY + 5.6 + (i % 3) * 1.4,
        s.pos.z + s.right.z * signLat
      );
      signMesh.rotation.y = yaw;
      g.add(signMesh);
    }
  }

  return g;
}

function buildStreetLightsAndSignals(roadNetwork, streetLampBulbs) {
  const g = new THREE.Group();
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.6, roughness: 0.4 });
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffdfa0 });
  streetLampBulbs.push(bulbMat);

  const poleGeo = new THREE.CylinderGeometry(0.12, 0.16, 7.6, 6);
  const bulbGeo = new THREE.BoxGeometry(1.4, 0.22, 0.45);

  const poleMatrices = [];
  const bulbMatrices = [];
  const dummy = new THREE.Object3D();

  const samples = roadNetwork.routes.loop.samples;
  for (let i = 0; i < samples.length; i += 6) {
    const s = samples[i];
    if (s.biome === 'cliff' || s.gallery) continue;
    const yaw = Math.atan2(s.tangent.x, s.tangent.z);
    const side = i % 12 === 0 ? 1 : -1;
    const lat = side * (ROAD_HALF_WIDTH + 1.2);

    dummy.position.set(
      s.pos.x + s.right.x * lat,
      s.pos.y + 3.8,
      s.pos.z + s.right.z * lat
    );
    dummy.rotation.set(0, yaw, 0);
    dummy.updateMatrix();
    poleMatrices.push(dummy.matrix.clone());

    const inwardLat = side * (ROAD_HALF_WIDTH - 0.3);
    dummy.position.set(
      s.pos.x + s.right.x * inwardLat,
      s.pos.y + 7.5,
      s.pos.z + s.right.z * inwardLat
    );
    dummy.updateMatrix();
    bulbMatrices.push(dummy.matrix.clone());
  }

  if (poleMatrices.length > 0) {
    const pInst = new THREE.InstancedMesh(poleGeo, poleMat, poleMatrices.length);
    const bInst = new THREE.InstancedMesh(bulbGeo, bulbMat, bulbMatrices.length);
    poleMatrices.forEach((m, idx) => pInst.setMatrixAt(idx, m));
    bulbMatrices.forEach((m, idx) => bInst.setMatrixAt(idx, m));
    g.add(pInst, bInst);
  }

  return g;
}

function buildTaiwanFlora(roadNetwork) {
  const g = new THREE.Group();

  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.9 });
  const palmLeafMat = new THREE.MeshStandardMaterial({ color: 0x2e7d32, roughness: 0.75 });
  const banyanLeafMat = new THREE.MeshStandardMaterial({ color: 0x1b5e20, roughness: 0.85 });
  const alpineFirMat = new THREE.MeshStandardMaterial({ color: 0x0f3d2e, roughness: 0.88 });

  const trunkGeo = new THREE.CylinderGeometry(0.22, 0.36, 5.2, 6);
  const banyanCrownGeo = new THREE.DodecahedronGeometry(3.1, 1);
  const palmCrownGeo = new THREE.ConeGeometry(2.8, 2.2, 6);
  const firCrownGeo = new THREE.ConeGeometry(2.5, 8.5, 7);

  const banyanTrunks = [], banyanCrowns = [];
  const palmTrunks = [], palmCrowns = [];
  const firTrunks = [], firCrowns = [];
  const dummy = new THREE.Object3D();

  for (const routeKey of Object.keys(roadNetwork.routes)) {
    const samples = roadNetwork.routes[routeKey].samples;
    for (let i = 0; i < samples.length; i += 2) {
      const s = samples[i];
      if (s.isBridge || s.gallery || s.biome === 'urban') continue;

      const count = s.biome === 'mountain' || s.biome === 'alpine' ? 3 : 2;
      for (let c = 0; c < count; c++) {
        const hash = Math.sin(i * 19.37 + c * 73.13 + (routeKey === 'wuling' ? 7 : 0));
        const side = c % 2 === 0 ? 1 : -1;
        // 海岸線海側不種高樹以免擋住無敵太平洋/台灣海峽海景！
        if ((s.biome === 'cliff' || s.biome === 'coast' || s.biome === 'wind') && side === -1) continue;

        const dist = ROAD_HALF_WIDTH + 6.5 + Math.abs(hash) * 26;
        const tx = s.pos.x + s.right.x * side * dist + s.tangent.x * hash * 5;
        const tz = s.pos.z + s.right.z * side * dist + s.tangent.z * hash * 5;

        const near = roadNetwork.getNearestSample(tx, tz);
        if (near && near.dist < ROAD_HALF_WIDTH + 4.5) continue;

        const ty = roadNetwork.getCarvedTerrainHeight(tx, tz);
        if (ty < 1.2) continue;

        const scale = 0.8 + Math.abs(hash) * 0.65;

        if (s.biome === 'tropical' || s.biome === 'eastvalley' || s.biome === 'coast') {
          // 墾丁與花東椰子樹 / 檳榔樹
          dummy.position.set(tx, ty + 3.2 * scale, tz);
          dummy.rotation.set(hash * 0.14, hash * 3.1, hash * 0.12);
          dummy.scale.set(0.75 * scale, 1.35 * scale, 0.75 * scale);
          dummy.updateMatrix();
          palmTrunks.push(dummy.matrix.clone());

          dummy.position.set(tx, ty + 6.4 * scale, tz);
          dummy.scale.set(1.15 * scale, 0.7 * scale, 1.15 * scale);
          dummy.updateMatrix();
          palmCrowns.push(dummy.matrix.clone());
        } else if (s.biome === 'alpine' || (routeKey === 'wuling' && s.pos.y > 160)) {
          // 合歡山與中橫紅檜、台灣冷杉針葉林
          dummy.position.set(tx, ty + 2.2 * scale, tz);
          dummy.rotation.set(0, hash * 3.1, 0);
          dummy.scale.set(scale, scale, scale);
          dummy.updateMatrix();
          firTrunks.push(dummy.matrix.clone());

          dummy.position.set(tx, ty + 6.5 * scale, tz);
          dummy.updateMatrix();
          firCrowns.push(dummy.matrix.clone());
        } else {
          // 台灣闊葉榕樹、樟樹林
          dummy.position.set(tx, ty + 2.3 * scale, tz);
          dummy.rotation.set(0, hash * 3.1, 0);
          dummy.scale.set(scale, scale, scale);
          dummy.updateMatrix();
          banyanTrunks.push(dummy.matrix.clone());

          dummy.position.set(tx, ty + 5.6 * scale, tz);
          dummy.updateMatrix();
          banyanCrowns.push(dummy.matrix.clone());
        }
      }
    }
  }

  const addPair = (trunks, crowns, crownGeo, crownMat) => {
    if (trunks.length === 0) return;
    const tInst = new THREE.InstancedMesh(trunkGeo, trunkMat, trunks.length);
    const cInst = new THREE.InstancedMesh(crownGeo, crownMat, crowns.length);
    trunks.forEach((m, idx) => tInst.setMatrixAt(idx, m));
    crowns.forEach((m, idx) => cInst.setMatrixAt(idx, m));
    cInst.castShadow = true;
    g.add(tInst, cInst);
  };

  addPair(banyanTrunks, banyanCrowns, banyanCrownGeo, banyanLeafMat);
  addPair(palmTrunks, palmCrowns, palmCrownGeo, palmLeafMat);
  addPair(firTrunks, firCrowns, firCrownGeo, alpineFirMat);

  return g;
}
