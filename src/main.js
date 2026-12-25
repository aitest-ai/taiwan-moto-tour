import * as THREE from 'three';
import { CesiumTaiwanWorld } from './world/cesiumWorld.js';
import { TAIWAN_STAGES } from './world/taiwanStages.js';
import { TaiwanRealNavigation } from './world/navigation.js';
import { RealWorldMotoSimulation } from './vehicle/motoSimulation.js';
import { MotoAudioEngine } from './systems/audioEngine.js';
import { resolveBuiltin3DToken } from './config/builtinKey.js';

const STORAGE_KEY = 'tw_moto_3d_api_key_v2';

const TIME_SLOTS = [
  { label: '☀️ 下午暖陽', hour: 16.2 },
  { label: '🌅 黃金夕照', hour: 17.75 },
  { label: '☀️ 晴朗正午', hour: 12.2 },
  { label: '🌄 東岸晨曦', hour: 6.3 },
  { label: '🌙 城市夜騎', hour: 20.5 },
];

class FormosaRealMotoApp {
  constructor() {
    this.started = false;
    this.paused = false;
    this.timeIdx = 0;
    this.toastTimer = 0;

    // 1. 初始化底層 CesiumJS 1:1 真實台灣 3D 世界與上層 Three.js 次世代 PBR 重機
    this.cesiumWorld = new CesiumTaiwanWorld('cesium-container');
    this.motoSim = new RealWorldMotoSimulation('three-container', this.cesiumWorld);
    this.nav = new TaiwanRealNavigation('leaflet-minimap', this.cesiumWorld);
    this.audio = new MotoAudioEngine();

    this.currentStage = TAIWAN_STAGES[0];
    this.input = { throttle: false, brake: false, left: false, right: false, boost: false };

    this.clock = new THREE.Clock();
    this.elapsed = 0;

    this._initUI();
    this._bindControls();
    this._bootSequence();
    this._loop();
  }

  async _bootSequence() {
    await this._restoreSavedApiKey();
    if (this.cesiumWorld.mode !== 'google_3dtiles') {
      await this.loadStage(TAIWAN_STAGES[0], false);
    }
  }

  _initUI() {
    const select = document.getElementById('stage-select');
    const grid = document.getElementById('stages-grid');

    TAIWAN_STAGES.forEach((st, idx) => {
      const opt = document.createElement('option');
      opt.value = st.id;
      opt.textContent = `${idx + 1}. ${st.name}（${st.badge}｜海拔 ${st.elev}m）`;
      select.appendChild(opt);

      const card = document.createElement('div');
      card.className = 'stage-card';
      card.innerHTML = `
        <div>
          <h4>${idx + 1}. ${st.name}</h4>
          <p style="margin-top:5px">${st.desc}</p>
        </div>
        <div class="stage-meta">
          <span>${st.badge}｜海拔 ~${st.elev}m</span>
          <button class="stage-go">瞬移試騎 ▶</button>
        </div>
      `;
      card.querySelector('.stage-go').addEventListener('click', () => {
        select.value = st.id;
        this.loadStage(st, true);
        this.closeModals();
      });
      grid.appendChild(card);
    });

    select.addEventListener('change', () => {
      const st = TAIWAN_STAGES.find((s) => s.id === select.value);
      if (st) this.loadStage(st, false);
    });

    // PBR 車色清漆塗裝切換
    document.querySelectorAll('.livery-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.livery-chip').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.motoSim.setLivery(btn.dataset.color, btn.dataset.accent);
      });
    });

    // 金鑰顯示切換與套用按鈕
    const keyInput = document.getElementById('api-key-input');
    const modalKeyInput = document.getElementById('modal-api-input');

    document.getElementById('btn-toggle-key-vis').addEventListener('click', (e) => {
      const isPw = keyInput.type === 'password';
      keyInput.type = isPw ? 'text' : 'password';
      e.currentTarget.textContent = isPw ? '隱藏' : '顯示';
    });

    document.getElementById('btn-apply-key').addEventListener('click', () => {
      this.apply3DTilesKey(keyInput.value);
    });

    document.getElementById('btn-modal-apply-key').addEventListener('click', () => {
      this.apply3DTilesKey(modalKeyInput.value);
    });

    // 開始騎乘按鈕
    document.getElementById('btn-start-game').addEventListener('click', async () => {
      // 若使用者已在輸入框貼上金鑰但忘了按「套用」，自動幫他套用！
      const typedKey = keyInput.value.trim();
      if (typedKey && this.cesiumWorld.mode !== 'google_3dtiles') {
        await this.apply3DTilesKey(typedKey);
      }

      this.audio.init();
      this.started = true;
      document.getElementById('start-overlay').classList.remove('active');
      document.querySelectorAll('.hud-hidden').forEach((el) => el.classList.remove('hud-hidden'));

      setTimeout(() => this.nav.map.invalidateSize(), 120);
      const st = TAIWAN_STAGES.find((s) => s.id === select.value) || TAIWAN_STAGES[0];
      await this.loadStage(st, true);
    });

    // 頂部功能按鈕
    document.getElementById('btn-cam').addEventListener('click', () => this._toggleCamera());
    document.getElementById('btn-assist').addEventListener('click', () => this._toggleAssist());
    document.getElementById('btn-time').addEventListener('click', () => this._cycleTime());
    document.getElementById('btn-sound').addEventListener('click', () => {
      this.audio.init();
      const muted = this.audio.toggleMute();
      document.getElementById('btn-sound').textContent = muted ? '🔇 靜音' : '🔊 聲浪';
    });
    document.getElementById('btn-stages').addEventListener('click', () => {
      this.paused = true;
      document.getElementById('stages-modal').classList.remove('hidden');
    });
    document.getElementById('btn-snap').addEventListener('click', () => this.captureRealPhoto());
    document.getElementById('btn-reclamp').addEventListener('click', () => this.reclampToRoad());

    document.getElementById('btn-close-stages').addEventListener('click', () => this.closeModals());
    document.getElementById('btn-close-photo').addEventListener('click', () => this.closeModals());
    document.getElementById('btn-continue-ride').addEventListener('click', () => this.closeModals());

    // 全台任意地點即時搜尋
    document.getElementById('search-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const inp = document.getElementById('search-input');
      const q = inp.value.trim();
      if (!q) return;
      this.showToast(`🔍 正在定位台灣真實道路：「${q}」...`);
      try {
        const res = await this.nav.searchTaiwanPlace(q);
        if (res) {
          document.getElementById('hud-badge').textContent = '全台搜尋';
          document.getElementById('hud-location').textContent = res.name;
          document.getElementById('hud-nav-hint').textContent = res.summaryText;
          await this.motoSim.teleportTo(res.lon, res.lat, res.headingDeg, 25);
          this.showToast(`✅ 已抵達真實道路：${res.name}`);
          inp.blur();
        }
      } catch (err) {
        this.showToast(`⚠️ ${err.message}`);
      }
    });
  }

  async _restoreSavedApiKey() {
    // 優先讀取網址 hash 或使用者覆寫設定；若無則自動啟用系統內建隱碼 Google 3D 實景授權 (絕不在 input value 顯示明文)
    let saved = localStorage.getItem(STORAGE_KEY) || '';
    if (window.location.hash.includes('token=')) {
      const params = new URLSearchParams(window.location.hash.replace(/^#/, ''));
      const hashToken = params.get('token');
      if (hashToken) {
        saved = hashToken.trim();
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      }
    }
    if (saved) {
      await this.apply3DTilesKey(saved, false);
    } else {
      const builtin = resolveBuiltin3DToken();
      if (builtin) {
        await this.apply3DTilesKey(builtin, true);
      }
    }
  }

  async apply3DTilesKey(rawKey, isBuiltinHidden = false) {
    const key = (rawKey || '').trim();
    const statusEl = document.getElementById('api-status-msg');
    if (!key) {
      statusEl.textContent = '系統已內建隱碼授權；如需改用自訂金鑰請貼上後再套用';
      return;
    }

    statusEl.classList.remove('error');
    statusEl.textContent = '⏳ 正在連線載入 Google Photorealistic 3D Tiles 台灣全立體建築與山海實景...';

    try {
      await this.cesiumWorld.enableGooglePhotorealistic3DTiles(key);
      if (!isBuiltinHidden) {
        localStorage.setItem(STORAGE_KEY, key);
      }
      // 不將內建隱碼寫入 DOM input value，確保前端畫面與「顯示」按鈕永遠不會外洩明文 Token！
      document.getElementById('api-key-input').value = '';
      document.getElementById('modal-api-input').value = '';

      statusEl.textContent = '✅ 已啟用內建隱碼授權：Google Photorealistic 3D Tiles 全真 1:1 台灣立體街景連線中！';
      document.getElementById('hud-mode-tag').textContent = 'Google 3D 全實景';
      if (!isBuiltinHidden) {
        this.showToast('🌍 已切換至 Google Photorealistic 3D Tiles 全立體台灣街景！');
      }

      // 重新精準貼合 Google 3D Tiles 街道高程與導航路線
      await this.loadStage(this.currentStage, false);
    } catch (err) {
      statusEl.classList.add('error');
      statusEl.textContent = `❌ 金鑰連線異常（${err.message || '請確認網路連線'}），暫以國土測繪航拍 3D 模式運行。`;
    }
  }

  async loadStage(stage, showBanner = true) {
    this.currentStage = stage;
    document.getElementById('hud-badge').textContent = stage.badge;
    document.getElementById('hud-location').textContent = stage.name;
    document.getElementById('hud-nav-hint').textContent = '正在計算 OSRM 真實台灣道路曲線...';

    // 先依預設座標預載地形
    await this.motoSim.teleportTo(stage.lon, stage.lat, stage.heading, stage.elev);

    // 呼叫 OSRM 將重機 100% 精準吸附至該條真實台灣道路中心並對齊車道切線！
    const routeInfo = await this.nav.planRealRoadRoute(
      stage.lon,
      stage.lat,
      stage.destLon,
      stage.destLat,
      stage.destName
    );
    document.getElementById('hud-nav-hint').textContent = routeInfo.summaryText;

    await this.motoSim.teleportTo(
      routeInfo.snappedLon,
      routeInfo.snappedLat,
      routeInfo.headingDeg ?? stage.heading,
      stage.elev
    );

    if (showBanner) {
      this.showToast(`📍 已抵達真實台灣座標：${stage.name}`);
    }
  }

  async reclampToRoad() {
    const seg = this.nav.findNearestRouteSegment(this.motoSim.lon, this.motoSim.lat);
    if (seg && seg.distMeters < 400) {
      await this.motoSim.teleportTo(seg.lon, seg.lat, seg.bearingDeg, this.currentStage.elev);
    } else {
      await this.motoSim.teleportTo(
        this.motoSim.lon,
        this.motoSim.lat,
        this.motoSim.getHeadingDeg(),
        this.currentStage.elev
      );
    }
    this.showToast('🛣️ 已回正至真實道路中央並重新貼合 3D 路面');
  }

  _bindControls() {
    const setKey = (code, down) => {
      switch (code) {
        case 'KeyW':
        case 'ArrowUp':
          this.input.throttle = down;
          break;
        case 'KeyS':
        case 'ArrowDown':
          this.input.brake = down;
          break;
        case 'KeyA':
        case 'ArrowLeft':
          this.input.left = down;
          break;
        case 'KeyD':
        case 'ArrowRight':
          this.input.right = down;
          break;
        case 'ShiftLeft':
        case 'ShiftRight':
          this.input.boost = down;
          break;
      }
    };

    window.addEventListener('keydown', (e) => {
      // 在搜尋框或金鑰輸入框打字時不攔截按鍵
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
      if (!this.started) return;

      setKey(e.code, true);
      if (e.repeat) return;

      if (e.code === 'KeyC') this._toggleCamera();
      else if (e.code === 'KeyG') this._toggleAssist();
      else if (e.code === 'KeyT') this._cycleTime();
      else if (e.code === 'KeyN') {
        const vis = this.nav.toggleNavRibbon();
        this.showToast(vis ? '✨ 已開啟路面 3D 導航光帶' : '已隱藏路面 3D 導航光帶（純淨實景模式）');
      } else if (e.code === 'KeyR') {
        this.reclampToRoad();
      } else if (e.code === 'KeyM') {
        const modal = document.getElementById('stages-modal');
        if (modal.classList.contains('hidden')) {
          this.paused = true;
          modal.classList.remove('hidden');
        } else {
          this.closeModals();
        }
      } else if (e.code === 'KeyP') {
        this.captureRealPhoto();
      } else if (e.code === 'KeyH') {
        this.audio.init();
        this.audio.honk();
      } else if (e.code === 'Escape') {
        this.closeModals();
      }
    });

    window.addEventListener('keyup', (e) => setKey(e.code, false));

    document.querySelectorAll('.pad-btn').forEach((btn) => {
      const code = btn.dataset.key;
      const down = (ev) => { ev.preventDefault(); setKey(code, true); };
      const up = (ev) => { ev.preventDefault(); setKey(code, false); };
      btn.addEventListener('pointerdown', down);
      btn.addEventListener('pointerup', up);
      btn.addEventListener('pointerleave', up);
      btn.addEventListener('pointercancel', up);
    });
  }

  _toggleCamera() {
    const mode = this.motoSim.toggleCameraMode();
    document.getElementById('btn-cam').textContent =
      mode === 'cockpit' ? '🎥 第一人稱龍頭' : '🎥 第三人稱追焦';
  }

  _toggleAssist() {
    this.motoSim.laneAssist = !this.motoSim.laneAssist;
    const btn = document.getElementById('btn-assist');
    btn.textContent = `🧭 循跡輔助：${this.motoSim.laneAssist ? '開' : '關'}`;
    btn.classList.toggle('active-pill', this.motoSim.laneAssist);
  }

  _cycleTime() {
    this.timeIdx = (this.timeIdx + 1) % TIME_SLOTS.length;
    const slot = TIME_SLOTS[this.timeIdx];
    this.cesiumWorld.setTimeOfDay(slot.hour);
    document.getElementById('btn-time').textContent = slot.label;
  }

  showToast(msg) {
    const el = document.getElementById('toast-banner');
    el.textContent = msg;
    el.classList.remove('hidden');
    this.toastTimer = 4.2;
  }

  closeModals() {
    document.getElementById('stages-modal').classList.add('hidden');
    document.getElementById('photo-modal').classList.add('hidden');
    this.paused = false;
  }

  // 疊合底層 Cesium 1:1 台灣實景與上層 Three.js PBR 重機輸出高畫質紀念照
  captureRealPhoto() {
    this.audio.playShutter();
    this.cesiumWorld.render();
    this.motoSim.render();

    const out = document.createElement('canvas');
    out.width = 1280;
    out.height = 720;
    const ctx = out.getContext('2d');

    const cesiumCanvas = this.cesiumWorld.viewer.scene.canvas;
    const threeCanvas = this.motoSim.renderer.domElement;

    ctx.drawImage(cesiumCanvas, 0, 0, 1280, 720);
    ctx.drawImage(threeCanvas, 0, 0, 1280, 720);

    const grad = ctx.createLinearGradient(0, 520, 0, 720);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, 'rgba(5,8,17,0.88)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 520, 1280, 200);

    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 12;
    ctx.strokeRect(16, 16, 1248, 688);

    ctx.fillStyle = '#f59e0b';
    ctx.font = '900 21px "Noto Sans TC", sans-serif';
    ctx.fillText('FORMOSA MOTO TOUR 3D REALITY｜台灣真實地形街景重機環島', 48, 616);

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 38px "Noto Sans TC", sans-serif';
    ctx.fillText(document.getElementById('hud-location').textContent, 48, 666);

    const altText = document.getElementById('hud-alt').textContent;
    const coordText = document.getElementById('hud-coords').textContent;
    ctx.fillStyle = '#93c5fd';
    ctx.font = '700 20px "Chakra Petch", "Noto Sans TC", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`GPS ${coordText}｜海拔 ${altText}｜里程 ${this.motoSim.odometerKm.toFixed(2)} km`, 1232, 664);

    const url = out.toDataURL('image/png');
    document.getElementById('snap-preview').src = url;
    document.getElementById('btn-download-snap').href = url;
    this.paused = true;
    document.getElementById('photo-modal').classList.remove('hidden');
  }

  _updateHUD(telemetry) {
    document.getElementById('hud-speed').textContent = String(Math.round(telemetry.speedKmh));
    document.getElementById('hud-gear').textContent = this.motoSim.gear === 0 ? 'N' : String(this.motoSim.gear);
    document.getElementById('hud-rpm').style.width = `${Math.min(100, (this.motoSim.rpm / 16000) * 100)}%`;

    const leanDegSigned = THREE.MathUtils.radToDeg(this.motoSim.leanRad);
    document.getElementById('hud-lean').textContent = `${Math.round(Math.abs(leanDegSigned))}°`;
    document.getElementById('lean-bar').style.transform = `rotate(${leanDegSigned}deg)`;

    document.getElementById('hud-alt').textContent = `${telemetry.altitude} m`;
    document.getElementById('hud-coords').textContent =
      `${telemetry.lat.toFixed(4)}°N, ${telemetry.lon.toFixed(4)}°E`;

    const dirs = ['北', '東北', '東', '東南', '南', '西南', '西', '西北'];
    const dStr = dirs[Math.round(telemetry.headingDeg / 45) % 8];
    document.getElementById('hud-heading').textContent = `${dStr} ${Math.round(telemetry.headingDeg)}°`;
    document.getElementById('hud-odo').textContent = this.motoSim.odometerKm.toFixed(2);

    if (this.cesiumWorld.mode === 'google_3dtiles') {
      const st = this.cesiumWorld.getTileLoadingStatus();
      document.getElementById('hud-mode-tag').textContent =
        st.loaded ? 'Google 3D 超清就緒' : `3D 街景細化中(${st.pending})`;
    }

    this.nav.updateMinimap(telemetry.lon, telemetry.lat, telemetry.headingDeg);
  }

  _loop() {
    requestAnimationFrame(() => this._loop());
    const dt = Math.min(0.05, this.clock.getDelta());
    this.elapsed += dt;

    if (!this.started) {
      // 首頁背景：隨 Google 3D Tiles 精細圖磚載入即時平滑貼合真實柏油路面，並環景運鏡展示重機與 3D 台北 101 街景
      const h = this.cesiumWorld.sampleRoadSurfaceHeight(
        this.motoSim.lon,
        this.motoSim.lat,
        this.motoSim.groundHeight,
        true
      );
      this.motoSim.groundHeight += (h - this.motoSim.groundHeight) * Math.min(1, dt * 8);

      const angle = this.elapsed * 0.28;
      this.motoSim.camera.position.set(Math.cos(angle) * 4.2, 1.85, Math.sin(angle) * 4.2);
      this.motoSim.camera.up.set(0, 1, 0);
      this.motoSim.camera.lookAt(0, 0.85, 0);
      this.motoSim.camera.updateMatrixWorld(true);
      this.cesiumWorld.syncCameraFromThree(
        this.motoSim.lon,
        this.motoSim.lat,
        this.motoSim.groundHeight,
        this.motoSim.camera
      );
      this.cesiumWorld.render();
      this.motoSim.render();
      return;
    }

    if (!this.paused) {
      const telemetry = this.motoSim.update(dt, this.input, this.nav);
      this.audio.update(this.motoSim.rpm, telemetry.speedKmh, this.input.throttle);
      this._updateHUD(telemetry);

      if (this.toastTimer > 0) {
        this.toastTimer -= dt;
        if (this.toastTimer <= 0) {
          document.getElementById('toast-banner').classList.add('hidden');
        }
      }
    }

    this.cesiumWorld.render();
    this.motoSim.render();
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.__formosaMotoApp = new FormosaRealMotoApp();
});
