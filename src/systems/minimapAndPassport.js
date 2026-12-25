import { TAIWAN_COAST_WORLD, OFFSHORE_ISLANDS } from '../world/taiwanGeo.js';
import { LANDMARKS } from '../world/roadNetwork.js';

// 繪製台灣本島與離島即時 GPS 導航雷達 + 全島互動集章地圖 + 環島打卡紀念明信片合成
export class TaiwanMapAndPassport {
  constructor(roadNetwork, onTeleportLandmark) {
    this.roadNetwork = roadNetwork;
    this.onTeleportLandmark = onTeleportLandmark;
    this.visitedIds = new Set();

    this.miniCanvas = document.getElementById('minimap-canvas');
    this.miniCtx = this.miniCanvas.getContext('2d');

    this.bigCanvas = document.getElementById('big-map-canvas');
    this.bigCtx = this.bigCanvas.getContext('2d');

    // 世界座標範圍映射至畫布
    this.bounds = {
      minX: -2650,
      maxX: 2650,
      minZ: -4650,
      maxZ: 4650,
    };

    this._bindBigMapClicks();
  }

  worldToCanvas(x, z, w, h) {
    const pad = 16;
    const u = (x - this.bounds.minX) / (this.bounds.maxX - this.bounds.minX);
    const v = (z - this.bounds.minZ) / (this.bounds.maxZ - this.bounds.minZ);
    return {
      cx: pad + u * (w - pad * 2),
      cy: pad + v * (h - pad * 2),
    };
  }

  _bindBigMapClicks() {
    this.bigCanvas.addEventListener('click', (e) => {
      const rect = this.bigCanvas.getBoundingClientRect();
      const scaleX = this.bigCanvas.width / rect.width;
      const scaleY = this.bigCanvas.height / rect.height;
      const mx = (e.clientX - rect.left) * scaleX;
      const my = (e.clientY - rect.top) * scaleY;

      let clicked = null;
      let minDist = 20;
      for (const lm of LANDMARKS) {
        const { cx, cy } = this.worldToCanvas(lm.roadPos.x, lm.roadPos.z, this.bigCanvas.width, this.bigCanvas.height);
        const d = Math.hypot(mx - cx, my - cy);
        if (d < minDist) {
          minDist = d;
          clicked = lm;
        }
      }
      if (clicked && this.onTeleportLandmark) {
        this.onTeleportLandmark(clicked);
      }
    });
  }

  markVisited(id) {
    const isNew = !this.visitedIds.has(id);
    this.visitedIds.add(id);
    return isNew;
  }

  renderMap(canvas, ctx, bikePos, bikeYaw, showLabels = false) {
    const w = canvas.width;
    const h = canvas.height;

    // 海洋深藍漸層背景
    const seaGrad = ctx.createLinearGradient(0, 0, w, h);
    seaGrad.addColorStop(0, '#071b2e');
    seaGrad.addColorStop(1, '#0b2944');
    ctx.fillStyle = seaGrad;
    ctx.fillRect(0, 0, w, h);

    // 經緯網格線
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.09)';
    ctx.lineWidth = 1;
    for (let x = 35; x < w; x += 45) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    for (let y = 35; y < h; y += 45) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }

    // 台灣本島海岸輪廓
    ctx.beginPath();
    TAIWAN_COAST_WORLD.forEach((pt, idx) => {
      const { cx, cy } = this.worldToCanvas(pt.x, pt.z, w, h);
      if (idx === 0) ctx.moveTo(cx, cy);
      else ctx.lineTo(cx, cy);
    });
    ctx.closePath();
    ctx.fillStyle = '#183d2c';
    ctx.fill();
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // 中央山脈脊線示意陰影
    ctx.beginPath();
    const spine = [
      [1400, -2400], [650, -1400], [180, 200], [-420, 1900], [-450, 3600],
    ];
    spine.forEach(([sx, sz], idx) => {
      const { cx, cy } = this.worldToCanvas(sx, sz, w, h);
      if (idx === 0) ctx.moveTo(cx, cy);
      else ctx.lineTo(cx, cy);
    });
    ctx.strokeStyle = 'rgba(167, 243, 208, 0.18)';
    ctx.lineWidth = showLabels ? 16 : 9;
    ctx.lineCap = 'round';
    ctx.stroke();

    // 離島 (龜山島、綠島、小琉球)
    for (const isl of OFFSHORE_ISLANDS) {
      const { cx, cy } = this.worldToCanvas(isl.world.x, isl.world.z, w, h);
      ctx.beginPath();
      ctx.arc(cx, cy, showLabels ? 4 : 2.5, 0, Math.PI * 2);
      ctx.fillStyle = '#2dd4bf';
      ctx.fill();
    }

    // 繪製環島 1 號線公路網 & 中橫武嶺高山線
    this._drawRoutePath(ctx, w, h, 'loop', '#f59e0b', showLabels ? 2.6 : 1.8);
    this._drawRoutePath(ctx, w, h, 'wuling', '#38bdf8', showLabels ? 2.4 : 1.6);

    // 13 大台灣打卡地標點
    for (const lm of LANDMARKS) {
      if (!lm.roadPos) continue;
      const { cx, cy } = this.worldToCanvas(lm.roadPos.x, lm.roadPos.z, w, h);
      const visited = this.visitedIds.has(lm.id);

      ctx.beginPath();
      ctx.arc(cx, cy, showLabels ? 5.5 : 3.5, 0, Math.PI * 2);
      ctx.fillStyle = visited ? '#4ade80' : '#fb7185';
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      if (showLabels) {
        ctx.fillStyle = visited ? '#bbf7d0' : '#f1f5f9';
        ctx.font = '700 11px "Noto Sans TC", sans-serif';
        const alignLeft = lm.lon < 120.85;
        ctx.textAlign = alignLeft ? 'right' : 'left';
        const shortName = lm.name.split('・')[0];
        ctx.fillText(shortName, cx + (alignLeft ? -9 : 9), cy + 4);
      }
    }

    // 玩家重機即時座標與車頭航向箭頭
    if (bikePos) {
      const { cx, cy } = this.worldToCanvas(bikePos.x, bikePos.z, w, h);

      // 雷達脈衝光圈
      ctx.beginPath();
      ctx.arc(cx, cy, showLabels ? 12 : 9, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(250, 204, 21, 0.26)';
      ctx.fill();

      ctx.save();
      ctx.translate(cx, cy);
      // 世界座標 +X 向右, +Z 向下; 車頭方向 (sin(yaw), cos(yaw)) -> 螢幕角度 atan2(sin(yaw), -cos(yaw))?
      // 注意畫布 +Y 向下對應 +Z，+X 向右對應 +X！所以螢幕方向向量就是 (dx = sin(yaw), dy = cos(yaw))！
      const screenAngle = Math.atan2(Math.sin(bikeYaw), Math.cos(bikeYaw));
      ctx.rotate(-screenAngle + Math.PI);
      // 直接使用向量繪製更精確零誤差：
      ctx.restore();

      const dirX = Math.sin(bikeYaw);
      const dirY = Math.cos(bikeYaw);
      const perpX = -dirY;
      const perpY = dirX;
      const sz = showLabels ? 9 : 7;

      ctx.beginPath();
      ctx.moveTo(cx + dirX * sz * 1.3, cy + dirY * sz * 1.3);
      ctx.lineTo(cx - dirX * sz * 0.8 + perpX * sz * 0.75, cy - dirY * sz * 0.8 + perpY * sz * 0.75);
      ctx.lineTo(cx - dirX * sz * 0.4, cy - dirY * sz * 0.4);
      ctx.lineTo(cx - dirX * sz * 0.8 - perpX * sz * 0.75, cy - dirY * sz * 0.8 - perpY * sz * 0.75);
      ctx.closePath();
      ctx.fillStyle = '#fde047';
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }

  _drawRoutePath(ctx, w, h, routeId, strokeColor, lineWidth) {
    const route = this.roadNetwork.routes[routeId];
    if (!route) return;
    ctx.beginPath();
    const step = 6;
    for (let i = 0; i < route.samples.length; i += step) {
      const s = route.samples[i];
      const { cx, cy } = this.worldToCanvas(s.pos.x, s.pos.z, w, h);
      if (i === 0) ctx.moveTo(cx, cy);
      else ctx.lineTo(cx, cy);
    }
    if (route.closed) ctx.closePath();
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }

  updateMinimap(bikePos, bikeYaw) {
    this.renderMap(this.miniCanvas, this.miniCtx, bikePos, bikeYaw, false);
  }

  renderPassportCards(container, bikePos, bikeYaw) {
    this.renderMap(this.bigCanvas, this.bigCtx, bikePos, bikeYaw, true);
    container.innerHTML = '';

    for (const lm of LANDMARKS) {
      const visited = this.visitedIds.has(lm.id);
      const card = document.createElement('div');
      card.className = `lm-card ${visited ? 'visited' : ''}`;
      card.innerHTML = `
        <div>
          <div class="lm-card-top">
            <h4>${lm.name}</h4>
            <span class="lm-stamp">${visited ? '✓ 已蓋章' : '未抵達'}</span>
          </div>
          <p style="margin-top:5px">${lm.desc}</p>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center">
          <span style="font-size:0.72rem;color:#93c5fd">${lm.highway}｜海拔 ${lm.realElev}m</span>
          <button class="lm-teleport-btn">立即騎乘此段 ▶</button>
        </div>
      `;
      card.querySelector('.lm-teleport-btn').addEventListener('click', () => {
        if (this.onTeleportLandmark) this.onTeleportLandmark(lm);
      });
      container.appendChild(card);
    }
  }

  // 擷取目前 3D 遊戲畫面合成「台灣重機環島打卡明信片」
  createPostcardDataURL(rendererCanvas, regionText, altitudeMeters, odometerKm, stampCount) {
    const out = document.createElement('canvas');
    out.width = 1280;
    out.height = 720;
    const ctx = out.getContext('2d');

    // 繪製 3D 實景畫面
    ctx.drawImage(rendererCanvas, 0, 0, out.width, out.height);

    // 底部電影級暗角漸層與明信片白邊框
    const grad = ctx.createLinearGradient(0, 500, 0, 720);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, 'rgba(6,11,20,0.88)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 500, 1280, 220);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 14;
    ctx.strokeRect(18, 18, 1244, 684);

    // 左下台灣地標資訊
    ctx.fillStyle = '#fbbf24';
    ctx.font = '900 22px "Noto Sans TC", sans-serif';
    ctx.fillText('FORMOSA GRAND MOTO TOUR｜台灣重機環島誌 3D', 52, 615);

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 42px "Noto Sans TC", sans-serif';
    ctx.fillText(regionText, 52, 666);

    // 右下紅色環島紀念郵戳章
    ctx.save();
    ctx.translate(1110, 622);
    ctx.rotate(-0.12);
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 4;
    ctx.strokeRect(-115, -48, 230, 96);
    ctx.fillStyle = 'rgba(220, 38, 38, 0.2)';
    ctx.fillRect(-115, -48, 230, 96);
    ctx.fillStyle = '#fecaca';
    ctx.font = '900 22px "Noto Sans TC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('台灣環島紀念認證', 0, -12);
    ctx.font = '700 17px "Chakra Petch", "Noto Sans TC", sans-serif';
    ctx.fillText(`海拔 ${altitudeMeters}m｜集章 ${stampCount}/13`, 0, 16);
    ctx.fillText(`累積里程 ${odometerKm.toFixed(1)} km`, 0, 38);
    ctx.restore();

    return out.toDataURL('image/png');
  }
}
