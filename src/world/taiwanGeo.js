// 真實台灣經緯度座標系統、海岸線輪廓與數位高程模型 (DEM)
// 將 WGS84 (Lat 21.89°~25.30°N, Lon 120.02°~122.01°E) 映射至 3D 世界座標 (公尺)

export const GEO_ORIGIN = {
  lat: 23.60,
  lon: 121.02,
};

// 體驗比例尺：全島南北約 8.84 km、東西約 4.32 km，環島一圈約 23 km 精華山海公路
export const LAT_SCALE = 2600; // 每緯度對應 3D 公尺 (-Z 為北方)
export const LON_SCALE = 2400; // 每經度對應 3D 公尺 (+X 為東方)
export const ELEV_WORLD_SCALE = 0.14; // 真實海拔 3275m (武嶺) -> 3D 高度約 458m；玉山 3952m -> 約 553m
export const ODOMETER_SCALE = 42.0; // 世界公尺換算真實台灣環島里程比例 (~968 km/圈)

export function latLonToWorld(lat, lon) {
  return {
    x: (lon - GEO_ORIGIN.lon) * LON_SCALE,
    z: -(lat - GEO_ORIGIN.lat) * LAT_SCALE,
  };
}

export function worldToLatLon(x, z) {
  return {
    lat: GEO_ORIGIN.lat - z / LAT_SCALE,
    lon: GEO_ORIGIN.lon + x / LON_SCALE,
  };
}

export function worldYToRealMeters(y) {
  if (y <= 0) return 0;
  return Math.round(y / ELEV_WORLD_SCALE);
}

// 真實台灣本島海岸線多邊形 (順時針 WGS84 經緯度頂點)
export const TAIWAN_COAST_LATLON = [
  [25.295, 121.538], // 富貴角 (台灣極北)
  [25.282, 121.610], // 金山野柳
  [25.155, 121.745], // 基隆和平島
  [25.128, 121.855], // 瑞芳鼻頭角
  [25.008, 122.002], // 三貂角 (台灣極東)
  [24.865, 121.835], // 頭城外澳
  [24.720, 121.832], // 宜蘭蘭陽溪口
  [24.595, 121.868], // 蘇澳南方澳
  [24.445, 121.812], // 東澳烏石鼻
  [24.265, 121.728], // 清水斷崖崇德
  [24.135, 121.655], // 七星潭
  [23.975, 121.622], // 花蓮港
  [23.710, 121.552], // 豐濱磯崎
  [23.465, 121.502], // 長濱八仙洞/北回歸線
  [23.122, 121.405], // 成功三仙台
  [22.920, 121.255], // 都蘭金樽
  [22.755, 121.158], // 台東富岡
  [22.515, 120.972], // 太麻里多良
  [22.335, 120.898], // 大武南興
  [22.125, 120.895], // 牡丹旭海
  [21.902, 120.852], // 鵝鑾鼻燈塔 (台灣極南)
  [21.922, 120.735], // 貓鼻頭/後壁湖
  [22.055, 120.698], // 恆春萬里桐
  [22.240, 120.655], // 枋山楓港
  [22.455, 120.495], // 東港大鵬灣
  [22.615, 120.268], // 高雄旗津西子灣
  [22.785, 120.228], // 永安興達港
  [22.995, 120.148], // 台南安平漁光島
  [23.125, 120.036], // 七股國聖燈塔 (台灣本島極西)
  [23.385, 120.135], // 布袋好美里
  [23.620, 120.148], // 口湖外傘頂洲岸際
  [23.805, 120.195], // 雲林麥寮
  [23.975, 120.318], // 彰化芳苑王功
  [24.088, 120.405], // 鹿港彰濱
  [24.265, 120.505], // 台中港高美濕地
  [24.492, 120.665], // 苗栗通霄白沙屯
  [24.695, 120.848], // 竹南崎頂
  [24.852, 120.928], // 新竹南寮
  [25.042, 121.075], // 桃園觀音新屋
  [25.120, 121.255], // 林口八里
  [25.182, 121.408], // 淡水漁人碼頭
  [25.258, 121.468], // 三芝淺水灣
];

export const TAIWAN_COAST_WORLD = TAIWAN_COAST_LATLON.map(([lat, lon]) => latLonToWorld(lat, lon));

// 離島地標地形 (龜山島、綠島、小琉球)
export const OFFSHORE_ISLANDS = [
  { name: '龜山島', lat: 24.842, lon: 121.952, rx: 240, rz: 165, peakMeters: 401 },
  { name: '綠島', lat: 22.662, lon: 121.488, rx: 320, rz: 280, peakMeters: 281 },
  { name: '小琉球', lat: 22.342, lon: 120.372, rx: 210, rz: 140, peakMeters: 89 },
].map((isl) => ({ ...isl, world: latLonToWorld(isl.lat, isl.lon) }));

// 真實台灣山脈脊線 (中央山脈、雪山山脈、玉山山脈、阿里山山脈、海岸山脈、大屯火山群)
const MOUNTAIN_RIDGES = [
  // 中央山脈北中段
  { p1: [24.58, 121.80], p2: [24.35, 121.44], h1: 1150, h2: 3680, width: 0.22 },
  { p1: [24.35, 121.44], p2: [24.14, 121.28], h1: 3680, h2: 3320, width: 0.24 }, // 南湖 -> 合歡武嶺
  { p1: [24.14, 121.28], p2: [23.52, 121.08], h1: 3320, h2: 3650, width: 0.25 }, // 奇萊 -> 秀姑巒
  { p1: [23.52, 121.08], p2: [22.95, 120.88], h1: 3650, h2: 3220, width: 0.23 }, // 關山
  { p1: [22.95, 120.88], p2: [22.60, 120.75], h1: 3220, h2: 2950, width: 0.20 }, // 北大武山
  { p1: [22.60, 120.75], p2: [22.02, 120.79], h1: 2650, h2: 340, width: 0.16 },  // 南迴 -> 恆春丘陵
  // 雪山山脈 + 北宜山區
  { p1: [24.38, 121.23], p2: [24.72, 121.48], h1: 3820, h2: 2150, width: 0.21 },
  { p1: [24.72, 121.48], p2: [24.98, 121.88], h1: 1900, h2: 760, width: 0.17 },
  // 玉山山脈 + 阿里山山脈
  { p1: [23.72, 120.96], p2: [23.47, 120.95], h1: 2450, h2: 3952, width: 0.19 },
  { p1: [23.47, 120.95], p2: [23.18, 120.72], h1: 3850, h2: 2100, width: 0.20 },
  { p1: [23.62, 120.80], p2: [23.32, 120.66], h1: 2150, h2: 1650, width: 0.18 },
  // 花東海岸山脈 (與中央山脈夾出花東縱谷！)
  { p1: [23.88, 121.56], p2: [23.35, 121.41], h1: 680, h2: 1480, width: 0.085 },
  { p1: [23.35, 121.41], p2: [22.84, 121.19], h1: 1480, h2: 1190, width: 0.085 },
  // 清水斷崖海岸峭壁隆起
  { p1: [24.46, 121.79], p2: [24.16, 121.64], h1: 1450, h2: 2150, width: 0.10 },
  // 大屯火山群 / 陽明山
  { p1: [25.16, 121.52], p2: [25.21, 121.60], h1: 1090, h2: 880, width: 0.09 },
  // 基隆九份基隆山丘陵
  { p1: [25.10, 121.82], p2: [25.03, 121.90], h1: 650, h2: 560, width: 0.08 },
];

// 台灣主要盆地與平原 (壓低高度形成真實台北盆地、蘭陽平原、花東縱谷、埔里盆地)
const BASINS = [
  { lat: 25.045, lon: 121.525, rLat: 0.095, rLon: 0.11, targetElev: 14, strength: 0.86 },  // 台北盆地
  { lat: 24.725, lon: 121.765, rLat: 0.105, rLon: 0.095, targetElev: 12, strength: 0.88 }, // 蘭陽平原
  { lat: 23.975, lon: 120.965, rLat: 0.075, rLon: 0.075, targetElev: 440, strength: 0.55 }, // 埔里盆地
  // 花東縱谷走廊
  { lat: 23.82, lon: 121.48, rLat: 0.18, rLon: 0.048, targetElev: 115, strength: 0.76 },
  { lat: 23.45, lon: 121.34, rLat: 0.22, rLon: 0.048, targetElev: 145, strength: 0.76 },
  { lat: 23.08, lon: 121.19, rLat: 0.20, rLon: 0.050, targetElev: 130, strength: 0.75 },
];

// 快速確定性 2D 雜訊 (FBM)
function hash2(x, y) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function valueNoise(x, y) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

export function fbm2(x, y, octaves = 4) {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    sum += amp * (valueNoise(x * freq, y * freq) * 2 - 1);
    freq *= 2.07;
    amp *= 0.5;
  }
  return sum;
}

// 點是否在台灣本島海岸多邊形內 + 到海岸線最短世界距離 (公尺)
export function signedCoastDistanceWorld(x, z) {
  const poly = TAIWAN_COAST_WORLD;
  let inside = false;
  let minDistSq = Infinity;

  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x, zi = poly[i].z;
    const xj = poly[j].x, zj = poly[j].z;

    const intersect = ((zi > z) !== (zj > z)) &&
      (x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-9) + xi);
    if (intersect) inside = !inside;

    // 點到線段距離
    const vx = xj - xi;
    const vz = zj - zi;
    const wx = x - xi;
    const wz = z - zi;
    const lenSq = vx * vx + vz * vz;
    let t = lenSq > 0 ? (wx * vx + wz * vz) / lenSq : 0;
    t = Math.max(0, Math.min(1, t));
    const dx = x - (xi + t * vx);
    const dz = z - (zi + t * vz);
    const dSq = dx * dx + dz * dz;
    if (dSq < minDistSq) minDistSq = dSq;
  }

  const dist = Math.sqrt(minDistSq);
  return inside ? dist : -dist;
}

function pointToSegmentParam(lat, lon, p1, p2) {
  const vx = p2[1] - p1[1];
  const vy = p2[0] - p1[0];
  const wx = lon - p1[1];
  const wy = lat - p1[0];
  const lenSq = vx * vx + vy * vy;
  let t = lenSq > 0 ? (wx * vx + wy * vy) / lenSq : 0;
  t = Math.max(0, Math.min(1, t));
  const dLon = (lon - (p1[1] + t * vx)) * 0.92;
  const dLat = lat - (p1[0] + t * vy);
  return { t, distDeg: Math.sqrt(dLon * dLon + dLat * dLat) };
}

// 計算未鋪路前的台灣自然地形 3D 高度 (單位：世界公尺，海平面 Y = 0)
export function getNaturalTaiwanHeight(x, z) {
  // 先檢查離島 (龜山島、綠島、小琉球)
  for (const isl of OFFSHORE_ISLANDS) {
    const dx = (x - isl.world.x) / isl.rx;
    const dz = (z - isl.world.z) / isl.rz;
    const r2 = dx * dx + dz * dz;
    if (r2 < 1.35) {
      const falloff = Math.max(0, 1 - r2);
      const ridge = Math.pow(falloff, 1.35) * isl.peakMeters * ELEV_WORLD_SCALE;
      const detail = fbm2(x * 0.012, z * 0.012, 3) * 8 * falloff;
      return Math.max(-14, ridge + detail - (1 - falloff) * 10);
    }
  }

  const coastDist = signedCoastDistanceWorld(x, z);
  if (coastDist < -550) {
    return -28; // 外海深海床
  }

  const { lat, lon } = worldToLatLon(x, z);

  // 海洋至沙灘/礁岩過渡
  if (coastDist <= 0) {
    const t = Math.max(0, 1 + coastDist / 550);
    return -26 * (1 - t * t) - 0.6;
  }

  // 台灣陸地基底平原高度 (真實海拔 ~8~35m)
  let realElev = 12 + Math.min(1, coastDist / 380) * 28;

  // 疊加各大山脈脊線
  for (const r of MOUNTAIN_RIDGES) {
    const { t, distDeg } = pointToSegmentParam(lat, lon, r.p1, r.p2);
    if (distDeg < r.width * 2.4) {
      const u = distDeg / r.width;
      const profile = Math.exp(-u * u * 1.45);
      const peakH = r.h1 + (r.h2 - r.h1) * t;
      realElev = Math.max(realElev, realElev * 0.25 + peakH * profile);
    }
  }

  // 疊加真實山脊皺褶細節 (FBM)
  const mountainFactor = Math.min(1, Math.max(0, (realElev - 80) / 1400));
  const detailNoise = fbm2(x * 0.0022, z * 0.0022, 4);
  const fineNoise = fbm2(x * 0.0085, z * 0.0085, 3);
  realElev += detailNoise * (35 + 480 * mountainFactor) + fineNoise * (8 + 110 * mountainFactor);

  // 盆地與縱谷壓平修正
  for (const b of BASINS) {
    const dLat = (lat - b.lat) / b.rLat;
    const dLon = (lon - b.lon) / b.rLon;
    const d2 = dLat * dLat + dLon * dLon;
    if (d2 < 1.6) {
      const w = Math.exp(-d2 * 1.9) * b.strength;
      realElev = realElev * (1 - w) + b.targetElev * w;
    }
  }

  // 海岸邊緣收斂：東部蘇花/清水斷崖維持陡峭懸崖，西部嘉南海岸平緩沙洲
  const isEastCliff = lon > 121.52 && lat > 24.08 && lat < 24.62;
  const edgeWidth = isEastCliff ? 52 : 210;
  const coastBlend = Math.min(1, coastDist / edgeWidth);
  const smoothCoast = coastBlend * coastBlend * (3 - 2 * coastBlend);
  realElev = realElev * smoothCoast + 1.5 * (1 - smoothCoast);

  return Math.max(0.35, realElev * ELEV_WORLD_SCALE);
}
