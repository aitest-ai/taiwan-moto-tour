import * as THREE from 'three';
import {
  latLonToWorld,
  ELEV_WORLD_SCALE,
  getNaturalTaiwanHeight,
} from './taiwanGeo.js';

export const ROAD_HALF_WIDTH = 7.2; // 雙向四線/寬敞省道半寬 (總寬 14.4m，含機車優先道/路肩)
export const SHOULDER_WIDTH = 2.2;

function wp(lat, lon, realElev, meta = {}) {
  const { x, z } = latLonToWorld(lat, lon);
  return {
    lat,
    lon,
    realElev,
    pos: new THREE.Vector3(x, realElev * ELEV_WORLD_SCALE, z),
    ...meta,
  };
}

// 環島主線節點 (順時針環台一圈：台北 -> 基隆九份 -> 北宜 -> 蘇花清水斷崖 -> 太魯閣 -> 花東 -> 多良 -> 鵝鑾鼻 -> 高雄 -> 西螺 -> 通霄 -> 淡水 -> 台北)
const MAIN_LOOP_RAW = [
  wp(25.034, 121.564, 18,  { highway: '環島1號線', badgeColor: 'brown', region: '台北市・信義商圈', biome: 'urban' }),
  wp(25.078, 121.645, 22,  { highway: '台5線', badgeColor: 'blue', region: '新北汐止・基隆河谷', biome: 'town' }),
  wp(25.134, 121.742, 16,  { highway: '台2線', badgeColor: 'blue', region: '基隆港・海洋廣場', biome: 'harbor' }),
  wp(25.114, 121.844, 195, { highway: '102縣道', badgeColor: 'blue', region: '瑞芳・九份山城', biome: 'jiufen' }),
  wp(25.085, 121.915, 45,  { highway: '台2線', badgeColor: 'blue', region: '東北角・陰陽海鼻頭角', biome: 'coast' }),
  wp(25.006, 121.978, 32,  { highway: '台2線', badgeColor: 'blue', region: '貢寮・三貂角極東海岸', biome: 'coast' }),
  wp(24.938, 121.755, 465, { highway: '台9線', badgeColor: 'blue', region: '北宜公路・坪林茶鄉', biome: 'mountain' }),
  wp(24.885, 121.792, 355, { highway: '台9線', badgeColor: 'blue', region: '北宜公路・九彎十八拐', biome: 'mountain' }),
  wp(24.852, 121.812, 125, { highway: '台9線', badgeColor: 'blue', region: '頭城金面大觀・遠眺龜山島', biome: 'coast' }),
  wp(24.725, 121.785, 15,  { highway: '台9線', badgeColor: 'blue', region: '宜蘭・蘭陽平原田園', biome: 'plain' }),
  wp(24.596, 121.845, 28,  { highway: '台9線', badgeColor: 'blue', region: '蘇澳港・蘇花公路起點', biome: 'harbor' }),
  wp(24.455, 121.796, 165, { highway: '台9線', badgeColor: 'blue', region: '蘇花公路・東澳烏石鼻', biome: 'cliff' }),
  wp(24.335, 121.752, 190, { highway: '台9線', badgeColor: 'blue', region: '蘇花公路・和平斷崖', biome: 'cliff' }),
  wp(24.248, 121.712, 168, { highway: '台9線', badgeColor: 'blue', region: '花蓮秀林・清水斷崖明隧道', biome: 'cliff', gallery: true }),
  wp(24.158, 121.622, 78,  { highway: '台9線', badgeColor: 'blue', region: '太魯閣峽谷口・中橫交會處', biome: 'gorge' }),
  wp(23.992, 121.608, 22,  { highway: '台11線', badgeColor: 'blue', region: '花蓮市・七星潭太平洋岸', biome: 'coast' }),
  wp(23.725, 121.540, 38,  { highway: '台11線', badgeColor: 'blue', region: '花蓮豐濱・親不知子海上古道', biome: 'coast' }),
  wp(23.475, 121.490, 44,  { highway: '台11線', badgeColor: 'blue', region: '花蓮靜浦・北回歸線標碑', biome: 'eastvalley' }),
  wp(23.135, 121.388, 32,  { highway: '台11線', badgeColor: 'blue', region: '台東成功・三仙台蔚藍海岸', biome: 'tropical' }),
  wp(22.785, 121.152, 26,  { highway: '台11線', badgeColor: 'blue', region: '台東市・富岡椰林大道', biome: 'tropical' }),
  wp(22.508, 120.962, 62,  { highway: '台9線', badgeColor: 'blue', region: '台東太麻里・多良車站', biome: 'tropical' }),
  wp(22.248, 120.865, 220, { highway: '台9戊線', badgeColor: 'blue', region: '南迴公路・壽卡鐵馬驛站', biome: 'mountain' }),
  wp(22.045, 120.868, 48,  { highway: '台26線', badgeColor: 'blue', region: '滿州佳樂水・太平洋風吹砂', biome: 'tropical' }),
  wp(21.912, 120.846, 26,  { highway: '台26線', badgeColor: 'blue', region: '屏東墾丁・鵝鑾鼻燈塔', biome: 'tropical' }),
  wp(21.956, 120.778, 18,  { highway: '台26線', badgeColor: 'blue', region: '墾丁大街・南灣熱帶海岸', biome: 'town' }),
  wp(22.238, 120.662, 16,  { highway: '台1線', badgeColor: 'blue', region: '屏東枋山・屏鵝海景咖啡公路', biome: 'tropical' }),
  wp(22.465, 120.488, 15,  { highway: '台17線', badgeColor: 'blue', region: '東港林邊・大鵬灣跨海段', biome: 'westcoast' }),
  wp(22.612, 120.298, 14,  { highway: '台17線', badgeColor: 'blue', region: '高雄市・85大樓與愛河灣', biome: 'urban' }),
  wp(22.995, 120.172, 12,  { highway: '台17線', badgeColor: 'blue', region: '台南安平・古都夕照運河', biome: 'town' }),
  wp(23.425, 120.178, 14,  { highway: '台61線', badgeColor: 'red',  region: '嘉義布袋・鹽田濕地快速公路', biome: 'westcoast' }),
  wp(23.812, 120.455, 28,  { highway: '台1線', badgeColor: 'blue', region: '雲林西螺・西螺紅橋與媽祖廟埕', biome: 'bridge' }),
  wp(24.065, 120.425, 18,  { highway: '台61線', badgeColor: 'red',  region: '彰化鹿港・王功芳苑風車海岸', biome: 'wind' }),
  wp(24.312, 120.548, 22,  { highway: '台61線', badgeColor: 'red',  region: '台中清水・高美濕地風車大道', biome: 'wind' }),
  wp(24.515, 120.688, 68,  { highway: '台61線', badgeColor: 'red',  region: '苗栗通霄・新埔落日大道', biome: 'wind' }),
  wp(24.848, 120.942, 18,  { highway: '台15線', badgeColor: 'blue', region: '新竹南寮・十七公里海岸線', biome: 'westcoast' }),
  wp(25.048, 121.115, 20,  { highway: '台61線', badgeColor: 'red',  region: '桃園觀音・草漯沙丘風車群', biome: 'wind' }),
  wp(25.178, 121.418, 16,  { highway: '台2乙線', badgeColor: 'blue', region: '新北淡水・漁人碼頭情人橋', biome: 'harbor' }),
  wp(25.112, 121.495, 20,  { highway: '台2乙線', badgeColor: 'blue', region: '北投關渡・大屯山麓河岸', biome: 'urban' }),
];

// 中橫太魯閣 -> 台14甲合歡山武嶺 (3275m) -> 清境埔里 -> 西螺彰化 高山橫貫支線
const WULING_BRANCH_RAW = [
  wp(24.158, 121.622, 78,   { highway: '台8線', badgeColor: 'blue', region: '太魯閣牌樓・中橫公路起點', biome: 'gorge' }),
  wp(24.176, 121.525, 480,  { highway: '台8線', badgeColor: 'blue', region: '太魯閣・燕子口九曲洞峽谷', biome: 'gorge', gallery: true }),
  wp(24.188, 121.425, 1420, { highway: '台8線', badgeColor: 'blue', region: '中橫公路・慈恩碧綠神木', biome: 'mountain' }),
  wp(24.182, 121.345, 2480, { highway: '台14甲', badgeColor: 'blue', region: '大禹嶺・關原雲海景觀段', biome: 'alpine' }),
  wp(24.158, 121.302, 2980, { highway: '台14甲', badgeColor: 'blue', region: '合歡山莊・松雪樓水晶宮路段', biome: 'alpine' }),
  wp(24.137, 121.276, 3275, { highway: '台14甲', badgeColor: 'blue', region: '合歡山・武嶺亭 (海拔3275m最高點)', biome: 'alpine' }),
  wp(24.105, 121.222, 2650, { highway: '台14甲', badgeColor: 'blue', region: '合歡山昆陽・天堂路稜線', biome: 'alpine' }),
  wp(24.055, 121.158, 1780, { highway: '台14甲', badgeColor: 'blue', region: '南投仁愛・清境農場青青草原', biome: 'mountain' }),
  wp(23.972, 120.958, 495,  { highway: '台14線', badgeColor: 'blue', region: '南投埔里・地理中心山城', biome: 'town' }),
  wp(23.912, 120.695, 165,  { highway: '139縣道', badgeColor: 'blue', region: '彰化南投・八卦山稜線樟樹大道', biome: 'mountain' }),
  wp(23.812, 120.455, 28,   { highway: '台1線', badgeColor: 'blue', region: '雲林西螺・接回環島1號線', biome: 'bridge' }),
];

// 13 大台灣環島必訪打卡地標
export const LANDMARKS = [
  {
    id: 'taipei101',
    name: '台北 101・信義商圈',
    highway: '環島1號線',
    lat: 25.034, lon: 121.564, realElev: 18,
    routeId: 'loop',
    desc: '台灣最具代表性的竹節摩天大樓，從繁華信義區街頭跨上重機，展開熱血環島首站！',
  },
  {
    id: 'jiufen',
    name: '九份山城・東北角陰陽海',
    highway: '102縣道 / 台2線',
    lat: 25.114, lon: 121.844, realElev: 195,
    routeId: 'loop',
    desc: '紅燈籠高掛的迷霧山城茶樓，髮夾彎向下俯瞰基隆山與湛藍太平洋海岸線。',
  },
  {
    id: 'guishan',
    name: '北宜九彎十八拐・遠眺龜山島',
    highway: '台9線 北宜公路',
    lat: 24.852, lon: 121.812, realElev: 125,
    routeId: 'loop',
    desc: '重機騎士聖地北宜公路壓彎出山頭，豁然開朗俯瞰整片蘭陽平原與海上龜山島！',
  },
  {
    id: 'qingshui',
    name: '蘇花公路・清水斷崖',
    highway: '台9線 蘇花海岸',
    lat: 24.248, lon: 121.712, realElev: 168,
    routeId: 'loop',
    desc: '台灣十景之一！近乎垂直的大理石峭壁直插漸層牛奶藍太平洋，穿梭明隧道感受山海震撼。',
  },
  {
    id: 'taroko',
    name: '太魯閣國家公園・東西橫貫公路牌樓',
    highway: '台8線 / 台9線',
    lat: 24.158, lon: 121.622, realElev: 78,
    routeId: 'loop',
    desc: '經典中國宮殿式牌樓與大紅鋼拱峽谷橋，可在此右轉直攻海拔 3275m 合歡山武嶺！',
  },
  {
    id: 'wuling',
    name: '合歡山・武嶺亭 (3275M)',
    highway: '台14甲線',
    lat: 24.137, lon: 121.276, realElev: 3275,
    routeId: 'wuling',
    desc: '台灣公路最高點海拔 3275 公尺！穿越壯闊高山雲海，在武嶺牌樓前留下騎士最高榮耀打卡。',
  },
  {
    id: 'tropic',
    name: '花蓮豐濱・北回歸線標碑',
    highway: '台11線 花東海岸',
    lat: 23.475, lon: 121.490, realElev: 44,
    routeId: 'loop',
    desc: '北緯 23.5 度純白日晷高塔聳立於山海之間，一腳跨越亞熱帶與熱帶季風氣候交界。',
  },
  {
    id: 'duoliang',
    name: '台東太麻里・多良車站',
    highway: '台9線 南迴海岸',
    lat: 22.508, lon: 120.962, realElev: 62,
    routeId: 'loop',
    desc: '全台灣最美看海車站，經典鮮紅欄杆依山傍海，太平洋無敵海景一覽無遺。',
  },
  {
    id: 'eluanbi',
    name: '墾丁・鵝鑾鼻燈塔 (台灣最南端)',
    highway: '台26線 屏鵝公路',
    lat: 21.912, lon: 120.846, realElev: 26,
    routeId: 'loop',
    desc: '被譽為「東亞之光」的純白武裝燈塔，椰林搖曳、巴士海峽與太平洋浪花交會的台灣極南點。',
  },
  {
    id: 'kaohsiung85',
    name: '高雄港都・85大樓與愛河灣',
    highway: '台17線 濱海公路',
    lat: 22.612, lon: 120.298, realElev: 14,
    routeId: 'loop',
    desc: '南台灣海港大城天際線，高字造型摩天大樓與港灣巨型貨櫃起重機輝映夕陽。',
  },
  {
    id: 'xiluo',
    name: '雲林彰化・西螺大橋與媽祖廟牌樓',
    highway: '台1線 縱貫公路',
    lat: 23.812, lon: 120.455, realElev: 28,
    routeId: 'loop',
    desc: '昔日遠東第一大橋！鮮紅華倫式鋼桁架橫跨濁水溪，橋頭傳統廟宇牌樓燈籠充滿台灣人情味。',
  },
  {
    id: 'tongxiao',
    name: '苗栗通霄・新埔落日大道 & 白沙屯風車',
    highway: '台61線 西濱快速公路',
    lat: 24.515, lon: 120.688, realElev: 68,
    routeId: 'loop',
    desc: '全台最美筆直懸日下坡公路直通台灣海峽，成排巨型白色風力發電機迎著海風緩緩轉動。',
  },
  {
    id: 'tamsui',
    name: '淡水漁人碼頭・情人橋',
    highway: '台2乙線 淡金公路',
    lat: 25.178, lon: 121.418, realElev: 16,
    routeId: 'loop',
    desc: '純白單塔斜張風帆跨港大橋與觀音山夕照，環島壯遊最後一哩路即將回到台北起點！',
  },
].map((lm) => ({
  ...lm,
  world: latLonToWorld(lm.lat, lm.lon),
}));

export class RoadNetwork {
  constructor() {
    this.routes = {};
    this.allSamples = [];
    this.grid = new Map();
    this.gridCellSize = 55;

    this._buildRoute('loop', MAIN_LOOP_RAW, true, 1750);
    this._buildRoute('wuling', WULING_BRANCH_RAW, false, 620);
    this._snapLandmarks();
  }

  _buildRoute(id, rawWaypoints, closed, sampleCount) {
    const pts = rawWaypoints.map((w) => w.pos.clone());
    const curve = new THREE.CatmullRomCurve3(pts, closed, 'centripetal', 0.45);
    const totalLength = curve.getLength();
    const samples = [];

    for (let i = 0; i < sampleCount; i++) {
      const u = closed ? i / sampleCount : i / (sampleCount - 1);
      const pos = curve.getPointAt(u);
      const tangent = curve.getTangentAt(u).normalize();
      // 右側水平法向量 (Three.js Y-up: tangent x UP)
      const right = new THREE.Vector3(tangent.z, 0, -tangent.x).normalize();

      // 找最近 metadata waypoint
      const wpCount = rawWaypoints.length;
      const wpFloat = u * (closed ? wpCount : wpCount - 1);
      const wpIdx = Math.floor(wpFloat) % wpCount;
      const nextWpIdx = (wpIdx + 1) % wpCount;
      const meta = rawWaypoints[Math.round(wpFloat) % wpCount];

      // 直接採用台灣真實公路高程曲線 (地形網格會透過 getCarvedTerrainHeight 自動貼合切削路基與峽谷！)
      const targetY = Math.max(1.6, pos.y);
      pos.y = targetY;

      const sample = {
        routeId: id,
        index: i,
        u,
        s: u * totalLength,
        pos,
        tangent,
        right,
        highway: meta.highway,
        badgeColor: meta.badgeColor,
        region: meta.region,
        biome: meta.biome,
        gallery: Boolean(meta.gallery) && (wpIdx === 13 || nextWpIdx === 13 || (id === 'wuling' && wpIdx === 1)),
        isBridge:
          (id === 'loop' && Math.abs(u - 30 / wpCount) < 0.014) || // 西螺大橋
          (id === 'loop' && Math.abs(u - 14 / wpCount) < 0.008),   // 太魯閣峽谷口橋
      };

      samples.push(sample);
      this.allSamples.push(sample);
      this._insertGrid(sample);
    }

    // 二次平滑 Y 高度並重新計算精確切線斜率
    const passY = samples.map((s) => s.pos.y);
    for (let iter = 0; iter < 3; iter++) {
      for (let i = 0; i < samples.length; i++) {
        if (!closed && (i === 0 || i === samples.length - 1)) continue;
        const prev = (i - 1 + samples.length) % samples.length;
        const next = (i + 1) % samples.length;
        passY[i] = (samples[prev].pos.y + samples[i].pos.y * 2 + samples[next].pos.y) * 0.25;
      }
      for (let i = 0; i < samples.length; i++) samples[i].pos.y = passY[i];
    }

    // 確保武嶺支線兩端與主線交會點高度 100% 無縫貼合
    if (id === 'wuling' && this.routes.loop) {
      const startMatch = this.getNearestSample(samples[0].pos.x, samples[0].pos.z, 'loop');
      const endMatch = this.getNearestSample(samples[samples.length - 1].pos.x, samples[samples.length - 1].pos.z, 'loop');
      if (startMatch) {
        const dy0 = startMatch.sample.pos.y - samples[0].pos.y;
        for (let k = 0; k < 24; k++) {
          const w = 1 - k / 24;
          samples[k].pos.y += dy0 * w * w;
        }
      }
      if (endMatch) {
        const dy1 = endMatch.sample.pos.y - samples[samples.length - 1].pos.y;
        for (let k = 0; k < 24; k++) {
          const idx = samples.length - 1 - k;
          const w = 1 - k / 24;
          samples[idx].pos.y += dy1 * w * w;
        }
      }
    }

    for (let i = 0; i < samples.length; i++) {
      const prev = closed ? (i - 1 + samples.length) % samples.length : Math.max(0, i - 1);
      const next = closed ? (i + 1) % samples.length : Math.min(samples.length - 1, i + 1);
      samples[i].tangent.subVectors(samples[next].pos, samples[prev].pos).normalize();
      samples[i].right.set(-samples[i].tangent.z, 0, samples[i].tangent.x).normalize();
    }

    this.routes[id] = { id, curve, closed, totalLength, samples };
  }

  _insertGrid(sample) {
    const gx = Math.floor(sample.pos.x / this.gridCellSize);
    const gz = Math.floor(sample.pos.z / this.gridCellSize);
    const key = `${gx},${gz}`;
    let bucket = this.grid.get(key);
    if (!bucket) {
      bucket = [];
      this.grid.set(key, bucket);
    }
    bucket.push(sample);
  }

  _snapLandmarks() {
    for (const lm of LANDMARKS) {
      const res = this.getNearestSample(lm.world.x, lm.world.z, lm.routeId);
      if (res) {
        lm.roadPos = res.sample.pos.clone();
        lm.roadTangent = res.sample.tangent.clone();
        lm.roadRight = res.sample.right.clone();
        lm.sampleIndex = res.sample.index;
      }
    }
  }

  // 快速查詢離 (x, z) 最近的道路取樣點與橫向偏移
  getNearestSample(x, z, filterRouteId = null, searchRadiusCells = 3) {
    const gx = Math.floor(x / this.gridCellSize);
    const gz = Math.floor(z / this.gridCellSize);
    let best = null;
    let bestDistSq = Infinity;

    for (let dx = -searchRadiusCells; dx <= searchRadiusCells; dx++) {
      for (let dz = -searchRadiusCells; dz <= searchRadiusCells; dz++) {
        const bucket = this.grid.get(`${gx + dx},${gz + dz}`);
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const s = bucket[i];
          if (filterRouteId && s.routeId !== filterRouteId) continue;
          const ddx = x - s.pos.x;
          const ddz = z - s.pos.z;
          const dSq = ddx * ddx + ddz * ddz;
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            best = s;
          }
        }
      }
    }

    // 若超出鄰近格子則全表退回搜尋
    if (!best) {
      for (let i = 0; i < this.allSamples.length; i++) {
        const s = this.allSamples[i];
        if (filterRouteId && s.routeId !== filterRouteId) continue;
        const ddx = x - s.pos.x;
        const ddz = z - s.pos.z;
        const dSq = ddx * ddx + ddz * ddz;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          best = s;
        }
      }
    }

    if (!best) return null;

    // 投影至前後切線進行次取樣插值，確保車輪高度絕對平滑不跳動！
    const route = this.routes[best.routeId];
    const samples = route.samples;
    const prevIdx = route.closed
      ? (best.index - 1 + samples.length) % samples.length
      : Math.max(0, best.index - 1);
    const nextIdx = route.closed
      ? (best.index + 1) % samples.length
      : Math.min(samples.length - 1, best.index + 1);

    const sPrev = samples[prevIdx];
    const sNext = samples[nextIdx];

    const segA = this._projectXZ(x, z, sPrev, best);
    const segB = this._projectXZ(x, z, best, sNext);
    const proj = segA.distSq <= segB.distSq ? segA : segB;

    return {
      sample: best,
      point: proj.point,
      tangent: proj.tangent,
      right: proj.right,
      lateralOffset: proj.lateralOffset,
      dist: Math.sqrt(proj.distSq),
    };
  }

  _projectXZ(x, z, s0, s1) {
    const vx = s1.pos.x - s0.pos.x;
    const vz = s1.pos.z - s0.pos.z;
    const lenSq = vx * vx + vz * vz;
    let t = lenSq > 1e-6 ? ((x - s0.pos.x) * vx + (z - s0.pos.z) * vz) / lenSq : 0;
    t = Math.max(0, Math.min(1, t));

    const px = s0.pos.x + vx * t;
    const py = s0.pos.y + (s1.pos.y - s0.pos.y) * t;
    const pz = s0.pos.z + vz * t;

    const tangent = new THREE.Vector3().lerpVectors(s0.tangent, s1.tangent, t).normalize();
    const right = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();

    const dx = x - px;
    const dz = z - pz;
    const lateralOffset = dx * right.x + dz * right.z;

    return {
      point: new THREE.Vector3(px, py, pz),
      tangent,
      right,
      lateralOffset,
      distSq: dx * dx + dz * dz,
    };
  }

  // 地形路基整平與懸崖切削：確保公路絕不穿模或懸空
  getCarvedTerrainHeight(x, z) {
    const natY = getNaturalTaiwanHeight(x, z);
    const near = this.getNearestSample(x, z, null, 2);
    if (!near || near.sample.isBridge) return natY;

    const dist = near.dist;
    const inner = ROAD_HALF_WIDTH + SHOULDER_WIDTH;
    const outer = inner + 44;

    if (dist >= outer) return natY;

    // 清水斷崖/蘇花海岸特化：山側高聳峭壁、海側陡降至太平洋
    if (near.sample.biome === 'cliff') {
      if (dist <= inner) return near.point.y - 0.14;
      const t = (dist - inner) / (outer - inner);
      const smooth = t * t * (3 - 2 * t);
      // 順時針環島在東岸向南騎時：right (+lateral) 為西側高山峭壁，left (-lateral) 為東側太平洋！
      if (near.lateralOffset > 0) {
        const cliffBoost = near.point.y + Math.min(125, (dist - inner) * 2.35);
        return Math.max(natY, cliffBoost) * smooth + (near.point.y - 0.1) * (1 - smooth);
      } else {
        const seaDrop = -8 * smooth + (near.point.y - 0.35) * (1 - smooth);
        return Math.min(natY, seaDrop);
      }
    }

    if (dist <= inner) {
      return near.point.y - 0.14;
    }

    const t = (dist - inner) / (outer - inner);
    const smooth = t * t * (3 - 2 * t);
    return (near.point.y - 0.14) * (1 - smooth) + natY * smooth;
  }

  // 建立全島柏油路面、台灣雙黃線/白虛線/慢字標線、紐澤西護欄、清水斷崖明隧道與紅鋼拱/桁架橋
  buildRoadMeshes(scene) {
    const group = new THREE.Group();
    group.name = 'TaiwanRoadSystem';

    const asphaltTex = this._createTaiwanAsphaltTexture();
    const roadMat = new THREE.MeshStandardMaterial({
      map: asphaltTex,
      roughness: 0.78,
      metalness: 0.08,
    });

    const shoulderMat = new THREE.MeshStandardMaterial({
      color: 0x4b5563,
      roughness: 0.92,
    });

    const guardRailMat = new THREE.MeshStandardMaterial({
      color: 0xd1d5db,
      roughness: 0.42,
      metalness: 0.65,
    });

    for (const routeKey of Object.keys(this.routes)) {
      const route = this.routes[routeKey];
      group.add(this._buildRibbonMesh(route, ROAD_HALF_WIDTH, 0.08, roadMat, 0.045));
      group.add(this._buildShoulderSkirtMesh(route, ROAD_HALF_WIDTH, SHOULDER_WIDTH, shoulderMat));
      group.add(this._buildGuardrails(route, guardRailMat));
      group.add(this._buildGalleriesAndBridges(route));
    }

    scene.add(group);
    return { group, roadMat };
  }

  _createTaiwanAsphaltTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 1024;
    const ctx = canvas.getContext('2d');

    // 台灣深灰柏油顆粒底色
    ctx.fillStyle = '#2a2e35';
    ctx.fillRect(0, 0, 512, 1024);

    for (let i = 0; i < 16000; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 1024;
      const v = 34 + Math.floor(Math.random() * 28);
      ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
      ctx.fillRect(x, y, 2, 2);
    }

    // 輪胎壓痕微深色帶
    ctx.fillStyle = 'rgba(15, 18, 22, 0.22)';
    ctx.fillRect(95, 0, 75, 1024);
    ctx.fillRect(342, 0, 75, 1024);

    // 兩側台灣省道白實線 (路肩邊線 15cm)
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(24, 0, 10, 1024);
    ctx.fillRect(478, 0, 10, 1024);

    // 中央台灣標準雙黃線
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(247, 0, 7, 1024);
    ctx.fillRect(258, 0, 7, 1024);

    // 雙向汽機車分道白虛線
    ctx.fillStyle = 'rgba(248, 250, 252, 0.88)';
    for (let y = 24; y < 1024; y += 128) {
      ctx.fillRect(136, y, 7, 58);
      ctx.fillRect(369, y, 7, 58);
    }

    // 路面白色「慢」字標線 (台灣省道靈魂標誌！)
    ctx.save();
    ctx.fillStyle = 'rgba(248, 250, 252, 0.78)';
    ctx.font = '900 52px "Noto Sans TC", sans-serif';
    ctx.textAlign = 'center';
    // 右側順向車道
    ctx.save();
    ctx.translate(314, 520);
    ctx.scale(0.85, 1.8);
    ctx.fillText('慢', 0, 0);
    ctx.restore();
    // 左側對向車道 (倒向)
    ctx.save();
    ctx.translate(198, 500);
    ctx.rotate(Math.PI);
    ctx.scale(0.85, 1.8);
    ctx.fillText('慢', 0, 0);
    ctx.restore();
    ctx.restore();

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 8;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _buildRibbonMesh(route, halfWidth, yOffset, material, uvRepeatPerMeter) {
    const samples = route.samples;
    const count = route.closed ? samples.length + 1 : samples.length;
    const positions = new Float32Array(count * 2 * 3);
    const normals = new Float32Array(count * 2 * 3);
    const uvs = new Float32Array(count * 2 * 2);
    const indices = [];

    let accDist = 0;
    for (let i = 0; i < count; i++) {
      const s = samples[i % samples.length];
      if (i > 0) {
        const prev = samples[(i - 1) % samples.length];
        accDist += s.pos.distanceTo(prev.pos);
      }

      const lx = s.pos.x - s.right.x * halfWidth;
      const ly = s.pos.y + yOffset;
      const lz = s.pos.z - s.right.z * halfWidth;

      const rx = s.pos.x + s.right.x * halfWidth;
      const ry = s.pos.y + yOffset;
      const rz = s.pos.z + s.right.z * halfWidth;

      const vIdx = i * 2;
      positions[vIdx * 3] = lx;
      positions[vIdx * 3 + 1] = ly;
      positions[vIdx * 3 + 2] = lz;

      positions[(vIdx + 1) * 3] = rx;
      positions[(vIdx + 1) * 3 + 1] = ry;
      positions[(vIdx + 1) * 3 + 2] = rz;

      normals[vIdx * 3 + 1] = 1;
      normals[(vIdx + 1) * 3 + 1] = 1;

      const vCoord = accDist * uvRepeatPerMeter;
      uvs[vIdx * 2] = 0;
      uvs[vIdx * 2 + 1] = vCoord;
      uvs[(vIdx + 1) * 2] = 1;
      uvs[(vIdx + 1) * 2 + 1] = vCoord;

      if (i < count - 1) {
        const a = vIdx;
        const b = vIdx + 1;
        const c = vIdx + 2;
        const d = vIdx + 3;
        indices.push(a, c, b, b, c, d);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    const mesh = new THREE.Mesh(geo, material);
    mesh.receiveShadow = true;
    return mesh;
  }

  _buildShoulderSkirtMesh(route, roadHalfW, shoulderW, material) {
    const samples = route.samples;
    const count = route.closed ? samples.length + 1 : samples.length;
    const outerW = roadHalfW + shoulderW;
    const positions = new Float32Array(count * 4 * 3);
    const indices = [];

    for (let i = 0; i < count; i++) {
      const s = samples[i % samples.length];
      const base = i * 4;
      const drop = s.isBridge ? 0.65 : 1.85;

      // 左外裙邊、左路緣、右路緣、右外裙邊
      const offsets = [
        [-outerW, -drop],
        [-roadHalfW + 0.1, 0.03],
        [roadHalfW - 0.1, 0.03],
        [outerW, -drop],
      ];

      for (let k = 0; k < 4; k++) {
        const [lat, dy] = offsets[k];
        positions[(base + k) * 3] = s.pos.x + s.right.x * lat;
        positions[(base + k) * 3 + 1] = s.pos.y + dy;
        positions[(base + k) * 3 + 2] = s.pos.z + s.right.z * lat;
      }

      if (i < count - 1) {
        const nBase = (i + 1) * 4;
        // 左路肩斜坡
        indices.push(base + 0, nBase + 0, base + 1, base + 1, nBase + 0, nBase + 1);
        // 右路肩斜坡
        indices.push(base + 2, nBase + 2, base + 3, base + 3, nBase + 2, nBase + 3);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, material);
    mesh.receiveShadow = true;
    return mesh;
  }

  _buildGuardrails(route, material) {
    // 在山路、海岸斷崖、高山、橋樑路段設置台灣省道鋼製 W 型護欄與反光柱
    const samples = route.samples;
    const postMatrices = [];
    const reflectorMatrices = [];
    const dummy = new THREE.Object3D();

    for (let i = 0; i < samples.length; i += 2) {
      const s = samples[i];
      const needRail =
        s.biome === 'cliff' ||
        s.biome === 'mountain' ||
        s.biome === 'alpine' ||
        s.biome === 'gorge' ||
        s.biome === 'jiufen' ||
        s.isBridge;
      if (!needRail) continue;

      const yaw = Math.atan2(s.tangent.x, s.tangent.z);
      const sides = s.biome === 'cliff' ? [-1] : [-1, 1]; // 斷崖海側加強護欄

      for (const side of sides) {
        const offset = side * (ROAD_HALF_WIDTH + 0.55);
        dummy.position.set(
          s.pos.x + s.right.x * offset,
          s.pos.y + 0.48,
          s.pos.z + s.right.z * offset
        );
        dummy.rotation.set(0, yaw, 0);
        dummy.updateMatrix();
        postMatrices.push(dummy.matrix.clone());

        if (i % 4 === 0) {
          dummy.position.y = s.pos.y + 0.78;
          dummy.updateMatrix();
          reflectorMatrices.push(dummy.matrix.clone());
        }
      }
    }

    const railGroup = new THREE.Group();
    if (postMatrices.length > 0) {
      const railGeo = new THREE.BoxGeometry(0.18, 0.75, 13.5);
      const inst = new THREE.InstancedMesh(railGeo, material, postMatrices.length);
      postMatrices.forEach((m, idx) => inst.setMatrixAt(idx, m));
      inst.castShadow = false;
      inst.receiveShadow = true;
      railGroup.add(inst);
    }

    if (reflectorMatrices.length > 0) {
      const refGeo = new THREE.BoxGeometry(0.22, 0.22, 0.22);
      const refMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
      const refInst = new THREE.InstancedMesh(refGeo, refMat, reflectorMatrices.length);
      reflectorMatrices.forEach((m, idx) => refInst.setMatrixAt(idx, m));
      railGroup.add(refInst);
    }

    return railGroup;
  }

  _buildGalleriesAndBridges(route) {
    const group = new THREE.Group();
    const concreteMat = new THREE.MeshStandardMaterial({ color: 0x787f8a, roughness: 0.88 });
    const redSteelMat = new THREE.MeshStandardMaterial({ color: 0xc81e1e, roughness: 0.45, metalness: 0.55 });
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xffb74d });

    const samples = route.samples;
    for (let i = 0; i < samples.length; i++) {
      const s = samples[i];
      const yaw = Math.atan2(s.tangent.x, s.tangent.z);

      // 1. 清水斷崖 / 太魯閣峽谷「明隧道 (Rock-shed Gallery)」：山側實牆、頂部斜頂防落石、海側觀景拱柱！
      if (s.gallery) {
        const seg = new THREE.Group();
        seg.position.copy(s.pos);
        seg.rotation.y = yaw;

        // 頂棚
        const roof = new THREE.Mesh(new THREE.BoxGeometry(ROAD_HALF_WIDTH * 2 + 2.4, 0.85, 14.5), concreteMat);
        roof.position.set(0, 6.4, 0);
        roof.rotation.z = route.id === 'loop' ? 0.08 : -0.06;
        roof.castShadow = true;
        seg.add(roof);

        // 山側擋土牆 (環島主線東岸向南：+X local / right 為西側高山；太魯閣向西：+X 為北側峭壁)
        const wallSide = 1;
        const wall = new THREE.Mesh(new THREE.BoxGeometry(1.2, 6.8, 14.5), concreteMat);
        wall.position.set(wallSide * (ROAD_HALF_WIDTH + 0.8), 3.3, 0);
        seg.add(wall);

        // 海側 / 峽谷側鏤空方柱
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.95, 6.3, 2.2), concreteMat);
        pillar.position.set(-wallSide * (ROAD_HALF_WIDTH + 0.7), 3.1, 0);
        pillar.castShadow = true;
        seg.add(pillar);

        // 隧道頂部暖黃鈉氣燈條
        if (i % 2 === 0) {
          const lamp = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.18, 2.4), lampMat);
          lamp.position.set(0, 5.9, 0);
          seg.add(lamp);
        }

        group.add(seg);
      }

      // 2. 西螺大橋 (經典31孔鮮紅華倫式鋼桁架橋) & 太魯閣紅橋
      if (s.isBridge) {
        const span = new THREE.Group();
        span.position.copy(s.pos);
        span.rotation.y = yaw;

        const w = ROAD_HALF_WIDTH + 0.9;
        const h = 6.8;
        const len = 14.2;

        // 兩側紅色鋼桁架立柱與上弦樑
        for (const side of [-1, 1]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.45, h, 0.55), redSteelMat);
          post.position.set(side * w, h * 0.5, 0);
          span.add(post);

          const topChord = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.5, len), redSteelMat);
          topChord.position.set(side * w, h, 0);
          span.add(topChord);

          const diag = new THREE.Mesh(new THREE.BoxGeometry(0.32, h * 1.15, 0.35), redSteelMat);
          diag.position.set(side * w, h * 0.5, len * 0.25);
          diag.rotation.x = 0.62;
          span.add(diag);
        }

        // 橫向頂部鋼桁連絡樑
        const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(w * 2 + 0.5, 0.45, 0.55), redSteelMat);
        crossBeam.position.set(0, h, 0);
        span.add(crossBeam);

        // 橋墩直達河床
        if (i % 2 === 0) {
          const pier = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.8, 22, 8), concreteMat);
          pier.position.set(0, -11, 0);
          span.add(pier);
        }

        group.add(span);
      }
    }

    return group;
  }
}
