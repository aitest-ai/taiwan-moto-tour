import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildNextGenSuperbike } from './superbikeBuilder.js';

const EARTH_RADIUS_M = 6378137.0;

export class RealWorldMotoSimulation {
  constructor(threeContainerId, cesiumWorld) {
    this.cesiumWorld = cesiumWorld;
    this.container = document.getElementById(threeContainerId);

    // 透明高抗鋸齒 PBR 算繪器 (疊合於 Cesium 1:1 實景上方，並開啟 ACES 電影級色調映射)
    this.renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    this.container.appendChild(this.renderer.domElement);

    // 暴露 Vector3 供 Cesium 相機同步使用
    window.__THREE_VEC3 = THREE.Vector3;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      62,
      window.innerWidth / window.innerHeight,
      0.12,
      800
    );

    // 關鍵畫質升級：PMREM HDRI 真實金屬與清漆環境反射貼圖！
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.035).texture;
    this.scene.environment = envTex;
    pmrem.dispose();

    // 戶外真實太陽方向光與天空漫射補光
    this.hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x334155, 1.15);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff7ed, 2.6);
    this.sunLight.position.set(-25, 38, 18);
    this.scene.add(this.sunLight);

    // 建立流線曲面公升級重機與動態騎士
    this.model = buildNextGenSuperbike();
    this.scene.add(this.model.root);

    // 1:1 真實台灣 WGS84 物理狀態
    this.lon = 121.56185;
    this.lat = 25.03324;
    this.groundHeight = 18.0;
    this.headingRad = Math.PI * 0.5; // 0 = 正北, PI/2 = 正東 (順時針羅盤角)
    this.pitchRad = 0;
    this.suspPitch = 0;
    this.speedMs = 0; // 真實公尺/秒 (100 km/h = 27.78 m/s)
    this.leanRad = 0;
    this.wheelSpin = 0;

    this.gear = 0;
    this.rpm = 1350;
    this.odometerKm = 0;
    this.laneAssist = true;
    this.cameraMode = 'chase'; // 'chase' | 'cockpit'
    this.camPos = new THREE.Vector3();
    this.camLook = new THREE.Vector3();
    this.camReady = false;
    this.settleTimer = 3.5;

    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });
  }

  setLivery(primaryHex, accentHex = '#f8fafc') {
    this.model.paintMat.color.set(primaryHex);
    this.model.accentMat.color.set(accentHex);
  }

  toggleCameraMode() {
    this.cameraMode = this.cameraMode === 'chase' ? 'cockpit' : 'chase';
    this.model.rider.group.visible = this.cameraMode !== 'cockpit';
    this.camReady = false;
    return this.cameraMode;
  }

  async teleportTo(lonDeg, latDeg, headingDeg, fallbackElev = 20) {
    this.lon = lonDeg;
    this.lat = latDeg;
    this.headingRad = THREE.MathUtils.degToRad(headingDeg);
    this.speedMs = 0;
    this.leanRad = 0;
    this.pitchRad = 0;
    this.camReady = false;
    this.settleTimer = 3.8;

    const clampedH = await this.cesiumWorld.clampSpawnHeightAsync(lonDeg, latDeg, fallbackElev);
    this.groundHeight = clampedH;
    this._syncBikeTransforms(0);
  }

  getSpeedKmh() {
    return Math.max(0, this.speedMs * 3.6);
  }

  getHeadingDeg() {
    return ((THREE.MathUtils.radToDeg(this.headingRad) % 360) + 360) % 360;
  }

  update(dt, input, navHelper) {
    const gas = input.throttle ? 1 : 0;
    const brake = input.brake ? 1 : 0;
    const boost = input.boost ? 1 : 0;
    const steer = (input.right ? 1 : 0) - (input.left ? 1 : 0); // -1 左壓, +1 右壓

    // 1. 1:1 公升級仿賽動力物理 (0-100 km/h 約 3.1 秒，極速 299 km/h = 83 m/s)
    const maxSpeedMs = boost ? 83.0 : 62.0; // 一般巡航極速 223 km/h，按住 Shift 全馬力 299 km/h
    const engineAccel = boost ? 16.5 : 11.8;
    const brakingDecel = 22.0;

    if (gas > 0) {
      const powerCurve = 1 - Math.pow(Math.max(0, this.speedMs) / maxSpeedMs, 1.85);
      this.speedMs += engineAccel * Math.max(0.12, powerCurve) * dt;
    }
    if (brake > 0) {
      if (this.speedMs > 0.3) {
        this.speedMs = Math.max(0, this.speedMs - brakingDecel * dt);
      } else {
        this.speedMs = Math.max(-3.0, this.speedMs - 5.0 * dt);
      }
    }

    // 真實風阻、滾動阻力與山路坡度重力
    const aeroDrag = 0.09 * this.speedMs + 0.0022 * this.speedMs * Math.abs(this.speedMs);
    const gradeForce = Math.sin(this.pitchRad) * 9.81 * 0.55;
    this.speedMs -= (aeroDrag + gradeForce) * dt;
    if (!gas && !brake && Math.abs(this.speedMs) < 0.12) this.speedMs = 0;

    // 煞車前叉壓縮點頭 / 加速重心後移微抬頭 + 尾燈煞車高光
    const targetSusp = brake > 0 && this.speedMs > 2 ? 0.052 : gas > 0 ? -0.028 * (1 + boost * 0.5) : 0;
    this.suspPitch += (targetSusp - this.suspPitch) * Math.min(1, dt * 11);
    this.model.tailLightMat.color.setHex(brake > 0 ? 0xff2a55 : 0xb91c1c);
    this.model.brakeGlow.material.opacity = brake > 0 ? 0.95 : 0.42;

    // 2. 逆操舵壓彎傾角物理 + 選配 OSRM 真實山道彎道循跡輔助
    const absV = Math.abs(this.speedMs);
    const vNorm = Math.min(1, absV / 32);
    const maxLean = THREE.MathUtils.degToRad(48) * Math.min(1, absV / 7.5);

    let assistSteer = 0;
    if (this.laneAssist && navHelper && absV > 2.5 && steer === 0) {
      // 當玩家未手動壓車時，溫和協助順著真實台灣山道彎度微傾過彎
      assistSteer = navHelper.computeGentleSteerAssist(this.lon, this.lat, this.headingRad);
    }

    const effectiveSteer = THREE.MathUtils.clamp(steer + assistSteer, -1, 1);
    const targetLean = effectiveSteer * maxLean;
    this.leanRad += (targetLean - this.leanRad) * Math.min(1, dt * (6.5 + (1 - vNorm) * 2.5));

    // 向心過彎角速度 (真實物理 omega = g * tan(lean) / v，並針對低速加入龍頭幾何轉向)
    const lowSpeedYawRate = effectiveSteer * (1 - vNorm * 0.7) * 1.35 * Math.min(1, absV / 2.2);
    const bankYawRate = (this.leanRad / THREE.MathUtils.degToRad(48)) * (1.18 - vNorm * 0.35);
    const totalYawRate = (lowSpeedYawRate * 0.38 + bankYawRate * 0.88) * (this.speedMs >= 0 ? 1 : -1);

    // 羅盤角順時針增加：右壓 (effectiveSteer > 0) -> headingRad 增加！
    this.headingRad += totalYawRate * dt;

    // 龍頭把手微轉角
    this.model.steerAssembly.rotation.y = -effectiveSteer * (0.26 * (1 - vNorm * 0.75));

    // 3. 1:1 真實地球經緯度公尺位移推進
    const stepMeters = this.speedMs * dt;
    const dEast = Math.sin(this.headingRad) * stepMeters;
    const dNorth = Math.cos(this.headingRad) * stepMeters;

    const latRad = THREE.MathUtils.degToRad(this.lat);
    const dLat = (dNorth / EARTH_RADIUS_M) * (180 / Math.PI);
    const dLon = (dEast / (EARTH_RADIUS_M * Math.max(0.2, Math.cos(latRad)))) * (180 / Math.PI);

    this.lat += dLat;
    this.lon += dLon;
    this.odometerKm += Math.abs(stepMeters) / 1000;

    // 4. 雙點採樣 Google 3D Tiles / 國土真實 DEM 路面高度與真實上下坡仰角 (+0.07m 輪胎貼地餘裕避免吃進空拍路面微凸點)
    if (this.settleTimer > 0) this.settleTimer = Math.max(0, this.settleTimer - dt);
    const isSettling = this.settleTimer > 0 || absV < 0.8;
    const sampledCenter = this.cesiumWorld.sampleRoadSurfaceHeight(this.lon, this.lat, this.groundHeight, isSettling) + 0.07;
    // 上浮快速、下沉柔和，避免壓過空拍車體微凸點時劇烈上下震動
    const followRate = sampledCenter > this.groundHeight ? 14 : 6;
    this.groundHeight += (sampledCenter - this.groundHeight) * Math.min(1, dt * followRate);

    // 前輪前方 1.2m 高度差計算真實道路坡度角
    const aheadLat = this.lat + (Math.cos(this.headingRad) * 1.2 / EARTH_RADIUS_M) * (180 / Math.PI);
    const aheadLon = this.lon + (Math.sin(this.headingRad) * 1.2 / (EARTH_RADIUS_M * Math.cos(latRad))) * (180 / Math.PI);
    const sampledAhead = this.cesiumWorld.sampleRoadSurfaceHeight(aheadLon, aheadLat, this.groundHeight, false);
    const dh = THREE.MathUtils.clamp(sampledAhead - this.groundHeight, -0.42, 0.42);
    const targetPitch = Math.atan2(dh, 1.2); // 正值 = 上坡
    this.pitchRad += (targetPitch - this.pitchRad) * Math.min(1, dt * 8);

    // 車輪轉動動畫
    this.wheelSpin += stepMeters / 0.31;
    this.model.frontWheel.rotation.x = this.wheelSpin;
    this.model.rearWheel.rotation.x = this.wheelSpin;

    // 5. 六速密齒比競技變速箱與高轉四缸 16,000 RPM 曲線
    const kmh = this.getSpeedKmh();
    if (kmh < 2) {
      this.gear = 0;
      this.rpm = 1350 + gas * 4200;
    } else {
      const shifts = [0, 58, 104, 148, 192, 238];
      let g = 1;
      for (let i = 1; i < shifts.length; i++) {
        if (kmh >= shifts[i]) g = i + 1;
      }
      this.gear = g;
      const gLow = shifts[g - 1] * 0.7;
      const gHigh = shifts[g] || 302;
      const ratio = (kmh - gLow) / Math.max(25, gHigh - gLow);
      const targetRpm = 4500 + THREE.MathUtils.clamp(ratio, 0.05, 1.02) * 11000 + gas * 550;
      this.rpm += (targetRpm - this.rpm) * Math.min(1, dt * 15);
    }

    // 更新騎士 MotoGP 側掛磨膝姿勢、3D OLED 液晶儀表與同步相機
    const orthoAlt = this.cesiumWorld.toOrthometricAltitude(this.groundHeight);
    this._updateRiderHangOff();
    this._drawOLEDCluster(Math.round(kmh), this.rpm, this.gear === 0 ? 'N' : String(this.gear), orthoAlt);
    this._syncBikeTransforms();
    this._updateThreeAndCesiumCameras(dt);

    return {
      lon: this.lon,
      lat: this.lat,
      altitude: orthoAlt,
      speedKmh: kmh,
      headingDeg: this.getHeadingDeg(),
    };
  }

  _updateRiderHangOff() {
    const r = this.model.rider;
    // leanRad < 0 為左壓, leanRad > 0 為右壓
    // 注意在車體 local +Z 朝前座標系中：車體左方為 +X, 車體右方為 -X！
    const norm = this.leanRad / THREE.MathUtils.degToRad(48); // -1 (左) .. +1 (右)
    const targetHipX = -norm * 0.125; // 左壓 (norm < 0) -> 臀部移向 +X (車身內側左方)！
    r.hipGroup.position.x = targetHipX;
    r.torsoPivot.rotation.z = this.leanRad * 0.26;
    r.headPivot.rotation.y = -norm * 0.24; // 轉頭看向彎心

    // 內側膝蓋外開磨膝 (Knee-down: y<0 繞 +Z 正旋轉會往 +X 左外側打開)
    const leftOpen = Math.max(0, -norm) * 0.48;
    const rightOpen = Math.max(0, norm) * 0.48;
    r.leftLegPivot.rotation.z = leftOpen;
    r.rightLegPivot.rotation.z = -rightOpen;
  }

  _syncBikeTransforms() {
    // Three.js ENU 局部座標：重機永遠位於原點 (0,0,0) 徹底消除地球大座標浮點數抖動！
    // +X = 東, +Y = 上, -Z = 北 (+Z = 南) -> 車頭 local +Z 對應 rotation.y = PI - headingRad
    const bikeYawThree = Math.PI - this.headingRad;
    this.model.root.position.set(0, 0, 0);
    this.model.root.rotation.y = bikeYawThree;

    // 上坡 pitchRad > 0 時車頭抬起 -> local +X 軸負旋轉 (-pitchRad)
    this.model.pitchPivot.rotation.x = -this.pitchRad + this.suspPitch;
    // 右壓 leanRad > 0 -> local +Z 軸正旋轉 (+leanRad)
    this.model.leanPivot.rotation.z = this.leanRad;
  }

  _updateThreeAndCesiumCameras(dt) {
    this.model.root.updateMatrixWorld(true);
    const bikeYawThree = Math.PI - this.headingRad;

    if (this.cameraMode === 'cockpit') {
      const eyePos = new THREE.Vector3();
      const lookPos = new THREE.Vector3();
      this.model.cockpitCamAnchor.getWorldPosition(eyePos);
      this.model.cockpitLookAnchor.getWorldPosition(lookPos);

      this.camera.position.copy(eyePos);
      const bikeUp = new THREE.Vector3(0, 1, 0).applyQuaternion(
        this.model.leanPivot.getWorldQuaternion(new THREE.Quaternion())
      );
      // 70% 跟隨重機壓彎地平線傾斜 + 30% 騎士頸部水平視覺穩定
      this.camera.up.set(0, 1, 0).lerp(bikeUp, 0.70).normalize();
      this.camera.lookAt(lookPos);

      const targetFov = 73 + Math.min(14, this.getSpeedKmh() * 0.05);
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 8);
      this.camera.updateProjectionMatrix();
    } else {
      const fwdX = Math.sin(bikeYawThree);
      const fwdZ = Math.cos(bikeYawThree);
      const rightX = -Math.cos(bikeYawThree);
      const rightZ = Math.sin(bikeYawThree);
      const speedNorm = Math.min(1, this.getSpeedKmh() / 220);

      const distBack = 4.25 + speedNorm * 0.7;
      const camHeight = 1.92 - Math.abs(this.leanRad) * 0.22;
      const swingOut = -this.leanRad * 0.72;

      const desiredPos = new THREE.Vector3(
        -fwdX * distBack + rightX * swingOut,
        camHeight - Math.sin(this.pitchRad) * 1.1,
        -fwdZ * distBack + rightZ * swingOut
      );

      const desiredLook = new THREE.Vector3(
        fwdX * 9.5,
        1.14 + Math.sin(this.pitchRad) * 2.4,
        fwdZ * 9.5
      );

      if (!this.camReady) {
        this.camPos.copy(desiredPos);
        this.camLook.copy(desiredLook);
        this.camReady = true;
      } else {
        this.camPos.lerp(desiredPos, Math.min(1, dt * 12));
        this.camLook.lerp(desiredLook, Math.min(1, dt * 16));
      }

      this.camera.position.copy(this.camPos);
      this.camera.up.set(
        rightX * (-this.leanRad * 0.16),
        1,
        rightZ * (-this.leanRad * 0.16)
      ).normalize();
      this.camera.lookAt(this.camLook);

      const targetFov = 58 + speedNorm * 15;
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 6);
      this.camera.updateProjectionMatrix();
    }

    this.camera.updateMatrixWorld(true);
    // 像素級同步底層 CesiumJS 1:1 台灣實景相機
    this.cesiumWorld.syncCameraFromThree(this.lon, this.lat, this.groundHeight, this.camera);
  }

  _drawOLEDCluster(speedKmh, rpm, gearStr, altMeters) {
    const ctx = this.model.dashCtx;
    ctx.fillStyle = '#060911';
    ctx.fillRect(0, 0, 512, 256);

    ctx.strokeStyle = '#1e3a8a';
    ctx.lineWidth = 4;
    ctx.strokeRect(8, 8, 496, 240);

    // 頂部彎曲賽車轉速光帶
    const rpmFrac = Math.min(1, rpm / 16000);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(24, 24, 464, 28);
    const g = ctx.createLinearGradient(24, 0, 488, 0);
    g.addColorStop(0, '#06b6d4');
    g.addColorStop(0.6, '#3b82f6');
    g.addColorStop(0.82, '#f59e0b');
    g.addColorStop(1, '#ef4444');
    ctx.fillStyle = g;
    ctx.fillRect(24, 24, 464 * rpmFrac, 28);

    // 檔位顯示
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(26, 72, 102, 148);
    ctx.strokeStyle = '#334155';
    ctx.strokeRect(26, 72, 102, 148);
    ctx.fillStyle = '#4ade80';
    ctx.font = '700 94px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(gearStr, 77, 152);

    // 時速讀數
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 112px "Chakra Petch", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(String(speedKmh), 372, 152);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 28px "Chakra Petch", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('km/h', 382, 125);

    // 傾角與真實台灣海拔
    const leanDeg = Math.round(Math.abs(THREE.MathUtils.radToDeg(this.leanRad)));
    ctx.fillStyle = '#fbbf24';
    ctx.font = '700 26px "Chakra Petch", sans-serif';
    ctx.fillText(`LEAN ${leanDeg}°`, 382, 168);

    ctx.fillStyle = '#38bdf8';
    ctx.font = '700 22px "Chakra Petch", sans-serif';
    ctx.fillText(`ALT ${altMeters}m`, 382, 204);

    this.model.dashTex.needsUpdate = true;
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}
