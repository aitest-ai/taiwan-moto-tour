import * as THREE from 'three';
import { worldYToRealMeters } from './world/taiwanGeo.js';
import { RoadNetwork, LANDMARKS } from './world/roadNetwork.js';
import { buildTaiwanTerrainAndOcean } from './world/terrainBuilder.js';
import { buildTaiwanLandmarks } from './world/taiwanLandmarks.js';
import { buildTaiwanScenery } from './world/taiwanScenery.js';
import { TaiwanTrafficSystem } from './world/taiwanTraffic.js';
import { HeavyMotorcycle } from './vehicle/motorcycle.js';
import { TaiwanAtmosphere } from './systems/atmosphere.js';
import { MotoAudioEngine } from './systems/audioEngine.js';
import { TaiwanMapAndPassport } from './systems/minimapAndPassport.js';

class TaiwanMotoTourGame {
  constructor() {
    this.container = document.getElementById('canvas-container');
    this.started = false;
    this.paused = false;

    // 建立 WebGLRenderer (保留繪圖緩衝以支援一鍵打卡拍紀念明信片)
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      64,
      window.innerWidth / window.innerHeight,
      0.12,
      24000
    );

    // 1. 建立台灣環島公路網、真實 DEM 地形與海洋雲海、13大地標、街景與台灣車流
    this.roadNetwork = new RoadNetwork();
    const { roadMat } = this.roadNetwork.buildRoadMeshes(this.scene);
    const { oceanUniforms } = buildTaiwanTerrainAndOcean(this.scene, this.roadNetwork);
    this.landmarksObj = buildTaiwanLandmarks(this.scene, this.roadNetwork);
    this.sceneryObj = buildTaiwanScenery(this.scene, this.roadNetwork);
    this.traffic = new TaiwanTrafficSystem(this.scene, this.roadNetwork);

    // 2. 建立日夜天氣大氣系統、重機物理與音效、台灣 GPS 雷達護照
    this.atmosphere = new TaiwanAtmosphere(this.scene, roadMat, oceanUniforms);
    this.bike = new HeavyMotorcycle(this.scene, this.roadNetwork);
    this.audio = new MotoAudioEngine();
    this.passport = new TaiwanMapAndPassport(this.roadNetwork, (lm) => {
      this.teleportToLandmark(lm);
      this.closeModals();
    });

    // 預設放置於台北 101 信義區起點
    this.currentRegion = '台北市・信義商圈';
    this.teleportToLandmark(LANDMARKS[0], false);

    // 輸入狀態
    this.input = {
      throttle: false,
      brake: false,
      left: false,
      right: false,
      boost: false,
    };

    this.toastTimer = 0;
    this.clock = new THREE.Clock();
    this.elapsed = 0;

    this._initUI();
    this._bindEvents();
    this._animate();
  }

  _initUI() {
    const select = document.getElementById('start-landmark-select');
    LANDMARKS.forEach((lm, idx) => {
      const opt = document.createElement('option');
      opt.value = lm.id;
      opt.textContent = `${idx + 1}. ${lm.name}（${lm.highway}｜海拔 ${lm.realElev}m）`;
      select.appendChild(opt);
    });

    select.addEventListener('change', () => {
      const lm = LANDMARKS.find((l) => l.id === select.value);
      if (lm) this.teleportToLandmark(lm, false);
    });

    // 塗裝選擇按鈕
    document.querySelectorAll('.livery-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.livery-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.bike.setLiveryColor(btn.dataset.color);
      });
    });

    // 發動引擎開始環島
    document.getElementById('btn-start-ride').addEventListener('click', () => {
      const lm = LANDMARKS.find((l) => l.id === select.value) || LANDMARKS[0];
      this.audio.init();
      this.started = true;
      document.getElementById('start-overlay').classList.remove('active');
      document.querySelectorAll('.hud-hidden').forEach((el) => el.classList.remove('hud-hidden'));
      this.teleportToLandmark(lm, true);
    });

    // 頂部快捷功能鈕
    document.getElementById('btn-camera').addEventListener('click', () => this._toggleCamera());
    document.getElementById('btn-time').addEventListener('click', () => this._cycleTime());
    document.getElementById('btn-weather').addEventListener('click', () => this._cycleWeather());
    document.getElementById('btn-audio').addEventListener('click', () => {
      this.audio.init();
      const muted = this.audio.toggleMute();
      document.getElementById('btn-audio').textContent = muted ? '🔇 靜音' : '🔊 音效';
    });
    document.getElementById('btn-passport').addEventListener('click', () => this.openMapModal());
    document.getElementById('minimap-canvas').addEventListener('click', () => this.openMapModal());
    document.getElementById('btn-photo').addEventListener('click', () => this.capturePostcard());
    document.getElementById('btn-reset-road').addEventListener('click', () => this.bike.recenterOnRoad());

    document.getElementById('btn-close-map').addEventListener('click', () => this.closeModals());
    document.getElementById('btn-close-photo').addEventListener('click', () => this.closeModals());
    document.getElementById('btn-resume-from-photo').addEventListener('click', () => this.closeModals());
  }

  _bindEvents() {
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });

    const setKey = (code, pressed) => {
      switch (code) {
        case 'KeyW':
        case 'ArrowUp':
          this.input.throttle = pressed;
          break;
        case 'KeyS':
        case 'ArrowDown':
          this.input.brake = pressed;
          break;
        case 'KeyA':
        case 'ArrowLeft':
          this.input.left = pressed;
          break;
        case 'KeyD':
        case 'ArrowRight':
          this.input.right = pressed;
          break;
        case 'ShiftLeft':
        case 'ShiftRight':
          this.input.boost = pressed;
          break;
      }
    };

    window.addEventListener('keydown', (e) => {
      if (!this.started) return;
      setKey(e.code, true);

      if (e.repeat) return;
      if (e.code === 'KeyC') this._toggleCamera();
      else if (e.code === 'KeyT') this._cycleTime();
      else if (e.code === 'KeyG') this._cycleWeather();
      else if (e.code === 'KeyR') this.bike.recenterOnRoad();
      else if (e.code === 'KeyM') {
        const modal = document.getElementById('map-modal');
        if (modal.classList.contains('hidden')) this.openMapModal();
        else this.closeModals();
      } else if (e.code === 'KeyP') {
        this.capturePostcard();
      } else if (e.code === 'KeyH') {
        this.audio.init();
        this.audio.honk();
        this.bike.flashHighBeam();
      } else if (e.code === 'Escape') {
        this.closeModals();
      }
    });

    window.addEventListener('keyup', (e) => setKey(e.code, false));

    // 行動裝置觸控按鈕支援
    document.querySelectorAll('.touch-btn').forEach((btn) => {
      const code = btn.dataset.key;
      const onDown = (ev) => { ev.preventDefault(); setKey(code, true); };
      const onUp = (ev) => { ev.preventDefault(); setKey(code, false); };
      btn.addEventListener('pointerdown', onDown);
      btn.addEventListener('pointerup', onUp);
      btn.addEventListener('pointerleave', onUp);
      btn.addEventListener('pointercancel', onUp);
    });
  }

  _toggleCamera() {
    const mode = this.bike.toggleCameraMode();
    document.getElementById('btn-camera').textContent =
      mode === 'cockpit' ? '視角：第一人稱龍頭' : '視角：第三人稱追焦';
  }

  _cycleTime() {
    const p = this.atmosphere.cycleTimePreset();
    document.getElementById('btn-time').textContent = `時段：${p.label}`;
  }

  _cycleWeather() {
    const w = this.atmosphere.cycleWeather();
    document.getElementById('btn-weather').textContent = `天氣：${w.label}`;
  }

  teleportToLandmark(lm, checkIn = true) {
    if (!lm?.roadPos) return;
    // 稍微退後 18m 面向地標，讓玩家一傳送就能迎面飽覽台北101/武嶺亭/牌樓/燈塔美景！
    const spawnPos = lm.roadPos.clone().addScaledVector(lm.roadTangent, -18);
    const near = this.roadNetwork.getNearestSample(spawnPos.x, spawnPos.z, lm.routeId);
    if (near) {
      this.bike.placeAt(near.point, near.tangent, 2.8);
    } else {
      this.bike.placeAt(lm.roadPos, lm.roadTangent, 2.8);
    }
    this.currentRegion = lm.name;

    if (checkIn) {
      this.passport.markVisited(lm.id);
      this.showLandmarkToast(lm);
      this._updateStampCounter();
    }
  }

  showLandmarkToast(lm) {
    document.getElementById('toast-title').textContent = `📍 抵達：${lm.name}`;
    document.getElementById('toast-desc').textContent = lm.desc;
    document.getElementById('landmark-toast').classList.remove('hidden');
    this.toastTimer = 5.5;
  }

  _updateStampCounter() {
    document.getElementById('hud-stamps').textContent = `${this.passport.visitedIds.size} / ${LANDMARKS.length}`;
  }

  openMapModal() {
    this.paused = true;
    this.passport.renderPassportCards(
      document.getElementById('landmark-list'),
      this.bike.position,
      this.bike.yaw
    );
    document.getElementById('map-modal').classList.remove('hidden');
  }

  capturePostcard() {
    this.audio.playShutter();
    // 立即先算繪一幀最新畫面以供擷取
    this.renderer.render(this.scene, this.camera);
    const alt = Math.max(2, worldYToRealMeters(this.bike.position.y));
    const url = this.passport.createPostcardDataURL(
      this.renderer.domElement,
      this.currentRegion,
      alt,
      this.bike.odometerKm,
      this.passport.visitedIds.size
    );
    document.getElementById('postcard-img').src = url;
    document.getElementById('btn-download-photo').href = url;
    this.paused = true;
    document.getElementById('photo-modal').classList.remove('hidden');
  }

  closeModals() {
    document.getElementById('map-modal').classList.add('hidden');
    document.getElementById('photo-modal').classList.add('hidden');
    this.paused = false;
  }

  _checkLandmarksAndJunctions() {
    // 1. 檢查是否接近任一台灣地標 (半徑 58m 內自動蓋章打卡！)
    let nearestAhead = null;
    let nearestDist = Infinity;

    for (const lm of LANDMARKS) {
      if (!lm.roadPos) continue;
      const d = this.bike.position.distanceTo(lm.roadPos);
      if (d < 58) {
        if (this.passport.markVisited(lm.id)) {
          this.showLandmarkToast(lm);
          this._updateStampCounter();
        }
      } else if (d < nearestDist) {
        nearestDist = d;
        nearestAhead = lm;
      }
    }

    if (nearestAhead) {
      const realKm = ((nearestDist * 42) / 1000).toFixed(1);
      document.getElementById('hud-next-landmark').textContent =
        `鄰近地標：${nearestAhead.name} (約 ${realKm} km)`;
    }

    // 2. 太魯閣中橫路口 & 西螺大橋路口：提示可轉入台8/台14甲攻頂合歡山武嶺！
    const tarokoLM = LANDMARKS.find((l) => l.id === 'taroko');
    const xiluoLM = LANDMARKS.find((l) => l.id === 'xiluo');
    const promptEl = document.getElementById('junction-prompt');

    const dTaroko = tarokoLM?.roadPos ? this.bike.position.distanceTo(tarokoLM.roadPos) : 9999;
    const dXiluo = xiluoLM?.roadPos ? this.bike.position.distanceTo(xiluoLM.roadPos) : 9999;

    if (dTaroko < 95) {
      promptEl.textContent = '⛰️ 太魯閣岔路：直行【台11花東海岸】｜右轉穿過牌樓【台8/台14甲 直攻合歡山武嶺 3275m】';
      promptEl.classList.remove('hidden');
    } else if (dXiluo < 95) {
      promptEl.textContent = '🌉 西螺大橋岔路：直行【台61西濱風車落日大道】｜右轉東行【台14 埔里攻頂合歡山武嶺】';
      promptEl.classList.remove('hidden');
    } else {
      promptEl.classList.add('hidden');
    }
  }

  _updateHUD(nearRoad) {
    const speedKmh = Math.round(this.bike.getSpeedKmh());
    document.getElementById('hud-speed').textContent = String(speedKmh);
    document.getElementById('hud-gear').textContent = this.bike.gear === 0 ? 'N' : String(this.bike.gear);

    const rpmPct = Math.min(100, (this.bike.rpm / 14000) * 100);
    document.getElementById('hud-rpm-fill').style.width = `${rpmPct}%`;

    const leanDegSigned = THREE.MathUtils.radToDeg(this.bike.leanAngle);
    document.getElementById('hud-lean-deg').textContent = `${Math.round(Math.abs(leanDegSigned))}°`;
    document.getElementById('lean-indicator').style.transform = `rotate(${leanDegSigned}deg)`;

    const realAlt = Math.max(2, worldYToRealMeters(this.bike.position.y));
    document.getElementById('hud-altitude').textContent = `${realAlt} m`;
    document.getElementById('hud-clock').textContent = this.atmosphere.getFormattedClock();
    document.getElementById('hud-odometer').textContent = this.bike.odometerKm.toFixed(1);

    if (nearRoad?.sample) {
      this.currentRegion = nearRoad.sample.region;
      document.getElementById('hud-region-name').textContent = nearRoad.sample.region;
      const badge = document.getElementById('hud-highway-shield');
      badge.textContent = nearRoad.sample.highway;
      badge.className = `tw-highway-badge ${nearRoad.sample.badgeColor}`;
    }

    // 指南針方位 (+Z 為南, -Z 為北, +X 為東, -X 為西)
    const fwdX = Math.sin(this.bike.yaw);
    const fwdZ = Math.cos(this.bike.yaw);
    const degFromNorth = ((Math.atan2(fwdX, -fwdZ) * 180) / Math.PI + 360) % 360;
    const dirs = ['北 N', '東北 NE', '東 E', '東南 SE', '南 S', '西南 SW', '西 W', '西北 NW'];
    document.getElementById('hud-compass').textContent = dirs[Math.round(degFromNorth / 45) % 8];

    this.passport.updateMinimap(this.bike.position, this.bike.yaw);
  }

  _animate() {
    requestAnimationFrame(() => this._animate());

    const dt = Math.min(0.05, this.clock.getDelta());
    this.elapsed += dt;

    if (!this.started) {
      // 開場畫面：環繞台北 101 與愛車的電影級預覽運鏡
      this.atmosphere.update(dt, this.elapsed, this.bike.position);
      this.landmarksObj.update(dt, this.elapsed, this.atmosphere.nightFactor);
      const orbitAngle = this.elapsed * 0.25;
      this.camera.position.set(
        this.bike.position.x + Math.cos(orbitAngle) * 7.5,
        this.bike.position.y + 3.2,
        this.bike.position.z + Math.sin(orbitAngle) * 7.5
      );
      this.camera.up.set(0, 1, 0);
      this.camera.lookAt(this.bike.position.x, this.bike.position.y + 1.8, this.bike.position.z);
      this.renderer.render(this.scene, this.camera);
      return;
    }

    if (!this.paused) {
      this.traffic.update(dt);
      const nearRoad = this.bike.update(dt, this.input, this.traffic, this.atmosphere.nightFactor);
      this.bike.updateCamera(this.camera, dt);

      this.atmosphere.update(dt, this.elapsed, this.bike.position);
      this.landmarksObj.update(dt, this.elapsed, this.atmosphere.nightFactor);
      this.sceneryObj.update(this.atmosphere.nightFactor);
      this.audio.update(this.bike.rpm, this.bike.getSpeedKmh(), this.input.throttle);

      this._checkLandmarksAndJunctions();
      this._updateHUD(nearRoad);

      if (this.toastTimer > 0) {
        this.toastTimer -= dt;
        if (this.toastTimer <= 0) {
          document.getElementById('landmark-toast').classList.add('hidden');
        }
      }
    }

    this.renderer.render(this.scene, this.camera);
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.__taiwanMotoGame = new TaiwanMotoTourGame();
});
