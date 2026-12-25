// OSRM 真實台灣 OpenStreetMap 道路路徑規劃、全台任意地名搜尋 (Nominatim + OSRM 道路中心吸附) 與 Leaflet 國土街道雷達

const L = window.L;
const EARTH_R = 6378137.0;

export class TaiwanRealNavigation {
  constructor(minimapElementId, cesiumWorld) {
    this.cesiumWorld = cesiumWorld;
    this.routeCoords = []; // [[lon, lat], ...]
    this.destName = '';
    this.navVisible = true;

    // 初始化左下角真實台灣街道 Leaflet 導航雷達 (內政部國土測繪中心台灣通用電子地圖 EMAP)
    this.map = L.map(minimapElementId, {
      zoomControl: false,
      attributionControl: false,
      dragging: false,
      scrollWheelZoom: false,
      doubleClickZoom: false,
      boxZoom: false,
      keyboard: false,
    }).setView([25.03305, 121.55820], 15);

    L.tileLayer('https://wmts.nlsc.gov.tw/wmts/EMAP/default/GoogleMapsCompatible/{z}/{y}/{x}', {
      maxZoom: 18,
    }).addTo(this.map);

    this.routePolyline = L.polyline([], {
      color: '#06b6d4',
      weight: 4,
      opacity: 0.9,
    }).addTo(this.map);

    const arrowIcon = L.divIcon({
      className: 'rider-radar-icon',
      html: `<div id="radar-arrow" style="width:18px;height:18px;display:flex;align-items:center;justify-content:center;">
               <svg width="18" height="18" viewBox="0 0 24 24">
                 <polygon points="12,2 21,21 12,16 3,21" fill="#f59e0b" stroke="#0f172a" stroke-width="2"/>
               </svg>
             </div>`,
      iconSize: [18, 18],
      iconAnchor: [9, 9],
    });
    this.riderMarker = L.marker([25.03305, 121.55820], { icon: arrowIcon }).addTo(this.map);
  }

  updateMinimap(lon, lat, headingDeg) {
    this.riderMarker.setLatLng([lat, lon]);
    this.map.setView([lat, lon], this.map.getZoom(), { animate: false });
    const arrowEl = document.getElementById('radar-arrow');
    if (arrowEl) {
      arrowEl.style.transform = `rotate(${headingDeg}deg)`;
    }
  }

  // 呼叫 OSRM 計算真實台灣公路幾何曲線 (沿真實彎道鋪設 3D 導航光帶並回傳起始道路切線方位角！)
  async planRealRoadRoute(startLon, startLat, endLon, endLat, destName = '前方目的地') {
    this.destName = destName;
    try {
      const url = `https://router.project-osrm.org/route/v1/driving/${startLon},${startLat};${endLon},${endLat}?overview=full&geometries=geojson`;
      const res = await fetch(url);
      const data = await res.json();
      if (data.code === 'Ok' && data.routes?.[0]?.geometry?.coordinates?.length >= 2) {
        this.routeCoords = data.routes[0].geometry.coordinates;
        const distKm = (data.routes[0].distance / 1000).toFixed(1);

        // 更新 Leaflet 2D 路線與 Cesium 3D 貼地導航光帶
        const latLngs = this.routeCoords.map(([ln, lt]) => [lt, ln]);
        this.routePolyline.setLatLngs(latLngs);
        this.cesiumWorld.setNavigationRoute(this.routeCoords);
        this.cesiumWorld.setNavigationVisible(this.navVisible);

        // 取真實道路起點與初始切線方向，讓重機精準停在真實柏油路正中央並朝向車道方向！
        const p0 = this.routeCoords[0];
        const p1 = this.routeCoords[Math.min(2, this.routeCoords.length - 1)];
        const headingDeg = this._bearingDeg(p0[0], p0[1], p1[0], p1[1]);

        return {
          snappedLon: p0[0],
          snappedLat: p0[1],
          headingDeg,
          summaryText: `導航至：${destName}（真實道路全長 ${distKm} km）`,
        };
      }
    } catch (_) {
      // 網路忙碌時維持原起點
    }
    return {
      snappedLon: startLon,
      snappedLat: startLat,
      headingDeg: null,
      summaryText: `自由巡航模式：${destName}`,
    };
  }

  // 全台灣任意地點/路名搜尋 (Nominatim 台灣地理編碼 + OSRM 最近真實可騎乘道路中心點自動吸附！)
  async searchTaiwanPlace(query) {
    const q = (query || '').trim();
    if (!q) return null;

    const nomUrl = `https://nominatim.openstreetmap.org/search?countrycodes=tw&format=json&limit=1&accept-language=zh-TW&q=${encodeURIComponent(q)}`;
    const res = await fetch(nomUrl);
    const items = await res.json();
    if (!items || items.length === 0) {
      throw new Error(`找不到台灣地點「${q}」，請嘗試輸入更明確的路名或地標`);
    }

    let lat = parseFloat(items[0].lat);
    let lon = parseFloat(items[0].lon);
    const displayName = items[0].display_name.split(',')[0] || q;

    // 透過 OSRM nearest 將座標精準吸附到最近的可行駛柏油道路上 (避免掉在建築屋頂或湖面中央！)
    try {
      const nearRes = await fetch(`https://router.project-osrm.org/nearest/v1/driving/${lon},${lat}?number=1`);
      const nearData = await nearRes.json();
      if (nearData.code === 'Ok' && nearData.waypoints?.[0]?.location) {
        lon = nearData.waypoints[0].location[0];
        lat = nearData.waypoints[0].location[1];
      }
    } catch (_) {}

    // 自動往北或順路延伸 4 公里規劃一段真實道路導航
    const destLat = lat + 0.028;
    const destLon = lon + 0.012;
    const routeInfo = await this.planRealRoadRoute(lon, lat, destLon, destLat, `${displayName} 延伸巡航段`);

    return {
      name: displayName,
      lon: routeInfo.snappedLon,
      lat: routeInfo.snappedLat,
      headingDeg: routeInfo.headingDeg ?? 0,
      summaryText: routeInfo.summaryText,
    };
  }

  toggleNavRibbon() {
    this.navVisible = !this.navVisible;
    this.cesiumWorld.setNavigationVisible(this.navVisible);
    return this.navVisible;
  }

  // 查詢離重機最近的 OSRM 真實道路點與順向角度 (用於「R 鍵回正路面」與「溫和山道循跡輔助」)
  findNearestRouteSegment(lon, lat) {
    if (!this.routeCoords || this.routeCoords.length < 2) return null;
    const cosLat = Math.max(0.2, Math.cos((lat * Math.PI) / 180));

    let bestDistSq = Infinity;
    let bestLon = lon;
    let bestLat = lat;
    let bestSegIdx = 0;

    for (let i = 0; i < this.routeCoords.length - 1; i++) {
      const [x0, y0] = this.routeCoords[i];
      const [x1, y1] = this.routeCoords[i + 1];

      const vx = (x1 - x0) * cosLat;
      const vy = y1 - y0;
      const wx = (lon - x0) * cosLat;
      const wy = lat - y0;
      const lenSq = vx * vx + vy * vy;
      let t = lenSq > 1e-12 ? (wx * vx + wy * vy) / lenSq : 0;
      t = Math.max(0, Math.min(1, t));

      const px = x0 + (x1 - x0) * t;
      const py = y0 + (y1 - y0) * t;
      const dx = ((lon - px) * cosLat * Math.PI * EARTH_R) / 180;
      const dy = ((lat - py) * Math.PI * EARTH_R) / 180;
      const dSq = dx * dx + dy * dy;

      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestLon = px;
        bestLat = py;
        bestSegIdx = i;
      }
    }

    const lookIdx = Math.min(this.routeCoords.length - 1, bestSegIdx + 2);
    const [nx, ny] = this.routeCoords[lookIdx];
    const roadBearingDeg = this._bearingDeg(bestLon, bestLat, nx, ny);

    return {
      lon: bestLon,
      lat: bestLat,
      distMeters: Math.sqrt(bestDistSq),
      bearingDeg: roadBearingDeg,
    };
  }

  // 溫和山道彎道循跡輔助：當玩家在真實山道高速行駛且未按左右鍵時，若距離導航道路中心 28m 內，輕柔協助壓彎順應道路曲率
  computeGentleSteerAssist(lon, lat, currentHeadingRad) {
    const seg = this.findNearestRouteSegment(lon, lat);
    if (!seg || seg.distMeters > 32) return 0;

    // 計算前方 18 公尺目標導引點方位角
    const targetRad = (seg.bearingDeg * Math.PI) / 180;
    let diff = targetRad - currentHeadingRad;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;

    // 若玩家正在掉頭逆向 (> 95°) 則不強拉
    if (Math.abs(diff) > 1.65) return 0;

    return Math.max(-0.68, Math.min(0.68, diff * 1.45));
  }

  _bearingDeg(lon1, lat1, lon2, lat2) {
    const toRad = Math.PI / 180;
    const dLon = (lon2 - lon1) * toRad;
    const p1 = lat1 * toRad;
    const p2 = lat2 * toRad;
    const y = Math.sin(dLon) * Math.cos(p2);
    const x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dLon);
    return (((Math.atan2(y, x) * 180) / Math.PI) + 360) % 360;
  }
}
