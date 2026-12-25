import * as THREE from 'three';
import { ROAD_HALF_WIDTH, SHOULDER_WIDTH } from '../world/roadNetwork.js';
import { ODOMETER_SCALE } from '../world/taiwanGeo.js';

export class HeavyMotorcycle {
  constructor(scene, roadNetwork) {
    this.scene = scene;
    this.roadNetwork = roadNetwork;

    // 物理狀態
    this.position = new THREE.Vector3();
    this.yaw = 0;           // 世界航向角 (local +Z 為車頭前進方向)
    this.pitch = 0;         // 坡度仰角
    this.pitchSuspension = 0; // 煞車前叉下沉 / 加速後仰
    this.speed = 0;         // 世界速度 (m/s)
    this.leanAngle = 0;     // 壓車傾角 (rad, 負值=左壓, 正值=右壓)
    this.steerAngle = 0;    // 龍頭轉角
    this.wheelSpin = 0;

    // 動力與變速箱狀態
    this.gear = 0;          // 0 = N, 1..6
    this.rpm = 1250;
    this.odometerKm = 0;
    this.highBeamFlash = 0;

    // 視角模式: 'chase' (第三人稱追焦) | 'cockpit' (第一人稱龍頭儀表)
    this.cameraMode = 'chase';
    this.camPos = new THREE.Vector3();
    this.camLook = new THREE.Vector3();
    this.camUp = new THREE.Vector3(0, 1, 0);
    this.camInitialized = false;

    // 建立精細 3D 公升級跑旅重機模型
    this.root = new THREE.Group();
    this.root.name = 'PlayerHeavyMotorcycle';

    this.pitchPivot = new THREE.Group();
    this.leanPivot = new THREE.Group();
    this.root.add(this.pitchPivot);
    this.pitchPivot.add(this.leanPivot);

    this._buildBikeGeometry();
    scene.add(this.root);
  }

  _buildBikeGeometry() {
    this.paintMat = new THREE.MeshStandardMaterial({
      color: 0xe11d48,
      roughness: 0.22,
      metalness: 0.65,
    });
    const carbonMat = new THREE.MeshStandardMaterial({
      color: 0x18181b,
      roughness: 0.42,
      metalness: 0.35,
    });
    const alloyMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.25,
      metalness: 0.85,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.25,
      metalness: 0.88,
    });
    const tireMat = new THREE.MeshStandardMaterial({
      color: 0x141417,
      roughness: 0.85,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.1,
      metalness: 0.2,
      transparent: true,
      opacity: 0.52,
    });

    // 1. 前後輪組 (含金色碟盤、輪框、卡鉗)
    this.frontWheelGroup = this._createWheel(0.32, 0.13, tireMat, alloyMat, goldMat);
    this.frontWheelGroup.position.set(0, 0.32, 0.74);
    this.leanPivot.add(this.frontWheelGroup);

    this.rearWheelGroup = this._createWheel(0.33, 0.19, tireMat, alloyMat, goldMat);
    this.rearWheelGroup.position.set(0, 0.33, -0.72);
    this.leanPivot.add(this.rearWheelGroup);

    // 2. 鋁合金主車架、後搖臂與雙出鈦合金排氣管
    const swingarm = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.11, 0.66), alloyMat);
    swingarm.position.set(0, 0.36, -0.42);
    this.leanPivot.add(swingarm);

    const engineBlock = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.38, 0.48), carbonMat);
    engineBlock.position.set(0, 0.48, 0.02);
    engineBlock.castShadow = true;
    this.leanPivot.add(engineBlock);

    for (const side of [-1, 1]) {
      const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.042, 0.68, 12), alloyMat);
      exhaust.rotation.x = Math.PI / 2 - 0.24;
      exhaust.position.set(side * 0.19, 0.42, -0.48);
      this.leanPivot.add(exhaust);
    }

    // 3. 流線整流罩、肌肉油箱與上揚跑車車尾
    const tank = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 0.56), this.paintMat);
    tank.position.set(0, 0.82, 0.08);
    tank.rotation.x = -0.12;
    tank.castShadow = true;
    this.leanPivot.add(tank);

    const frontFairing = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.36, 0.52), this.paintMat);
    frontFairing.position.set(0, 0.78, 0.48);
    frontFairing.rotation.x = 0.24;
    frontFairing.castShadow = true;
    this.leanPivot.add(frontFairing);

    // 空氣力學定風翼 (MotoGP 風格碳纖維小翅膀)
    for (const side of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.03, 0.18), carbonMat);
      wing.position.set(side * 0.28, 0.74, 0.52);
      wing.rotation.z = side * -0.18;
      this.leanPivot.add(wing);
    }

    // 燻黑風鏡
    const windscreen = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.26, 0.34), glassMat);
    windscreen.position.set(0, 1.03, 0.53);
    windscreen.rotation.x = -0.58;
    this.leanPivot.add(windscreen);

    // 坐墊與上揚車尾
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.1, 0.44), carbonMat);
    seat.position.set(0, 0.74, -0.32);
    this.leanPivot.add(seat);

    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.46), this.paintMat);
    tail.position.set(0, 0.84, -0.68);
    tail.rotation.x = -0.22;
    this.leanPivot.add(tail);

    // 台灣紅牌大型重機白底紅字車牌 (550cc+ 黃/紅牌靈魂細節！)
    const plateCanvas = document.createElement('canvas');
    plateCanvas.width = 128;
    plateCanvas.height = 64;
    const pctx = plateCanvas.getContext('2d');
    pctx.fillStyle = '#dc2626';
    pctx.fillRect(0, 0, 128, 64);
    pctx.strokeStyle = '#ffffff';
    pctx.lineWidth = 4;
    pctx.strokeRect(3, 3, 122, 58);
    pctx.fillStyle = '#ffffff';
    pctx.font = '900 28px "Chakra Petch", sans-serif';
    pctx.textAlign = 'center';
    pctx.textBaseline = 'middle';
    pctx.fillText('TW-888', 64, 34);
    const plateTex = new THREE.CanvasTexture(plateCanvas);
    const plateMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.22, 0.11),
      new THREE.MeshBasicMaterial({ map: plateTex, side: THREE.DoubleSide })
    );
    plateMesh.position.set(0, 0.72, -0.92);
    plateMesh.rotation.y = Math.PI;
    plateMesh.rotation.x = 0.28;
    this.leanPivot.add(plateMesh);

    // 4. 雙鷹眼 LED 頭燈 + 夜間真實投射 SpotLight + 煞車尾燈
    const headlightMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.06, 0.06), headlightMat);
      eye.position.set(side * 0.13, 0.82, 0.74);
      eye.rotation.z = side * 0.15;
      this.leanPivot.add(eye);
    }

    this.headlightSpot = new THREE.SpotLight(0xfffbeb, 4.5, 115, Math.PI / 5.2, 0.45, 1.1);
    this.headlightSpot.position.set(0, 0.86, 0.78);
    this.headlightTarget = new THREE.Object3D();
    this.headlightTarget.position.set(0, 0.25, 28);
    this.leanPivot.add(this.headlightSpot);
    this.leanPivot.add(this.headlightTarget);
    this.headlightSpot.target = this.headlightTarget;

    this.taillightMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    const tailLamp = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.055, 0.05), this.taillightMat);
    tailLamp.position.set(0, 0.89, -0.91);
    this.leanPivot.add(tailLamp);

    // 5. 第一人稱龍頭三角台、金色倒立式前叉、分離把、後照鏡與「即時動態 TFT 彩色液晶儀表」
    this.steerAssembly = new THREE.Group();
    this.steerAssembly.position.set(0, 0.92, 0.38);
    this.leanPivot.add(this.steerAssembly);

    // 金色倒叉前避震
    for (const side of [-1, 1]) {
      const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.024, 0.72, 10), goldMat);
      fork.position.set(side * 0.12, -0.32, 0.19);
      fork.rotation.x = 0.42;
      this.steerAssembly.add(fork);

      // 左右分離把與騎士防摔手套握把
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.26, 8), carbonMat);
      bar.rotation.z = Math.PI / 2;
      bar.rotation.y = side * -0.22;
      bar.position.set(side * 0.21, 0.01, -0.02);
      this.steerAssembly.add(bar);

      const glove = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.07, 0.11), carbonMat);
      glove.position.set(side * 0.25, 0.02, -0.03);
      this.steerAssembly.add(glove);

      // 左右後照鏡
      const mirrorStem = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.18, 6), carbonMat);
      mirrorStem.position.set(side * 0.25, 0.11, 0.12);
      mirrorStem.rotation.z = side * -0.55;
      this.steerAssembly.add(mirrorStem);

      const mirrorHousing = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.075, 0.04), carbonMat);
      mirrorHousing.position.set(side * 0.34, 0.17, 0.13);
      this.steerAssembly.add(mirrorHousing);

      const mirrorGlass = new THREE.Mesh(
        new THREE.PlaneGeometry(0.12, 0.058),
        new THREE.MeshStandardMaterial({ color: 0x93c5fd, metalness: 0.96, roughness: 0.05 })
      );
      mirrorGlass.position.set(side * 0.34, 0.17, 0.108);
      mirrorGlass.rotation.y = Math.PI;
      this.steerAssembly.add(mirrorGlass);
    }

    // 3D 龍頭 TFT 全彩數位液晶儀表板 (第一人稱騎乘時即時跳動時速、轉速與檔位！)
    this.dashCanvas = document.createElement('canvas');
    this.dashCanvas.width = 256;
    this.dashCanvas.height = 128;
    this.dashCtx = this.dashCanvas.getContext('2d');
    this.dashTex = new THREE.CanvasTexture(this.dashCanvas);
    this.dashTex.colorSpace = THREE.SRGBColorSpace;

    const dashBezel = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.03), carbonMat);
    dashBezel.position.set(0, 0.055, 0.09);
    dashBezel.rotation.x = -0.45;
    this.steerAssembly.add(dashBezel);

    const dashScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.195, 0.098),
      new THREE.MeshBasicMaterial({ map: this.dashTex })
    );
    dashScreen.position.set(0, 0.058, 0.073);
    dashScreen.rotation.y = Math.PI;
    dashScreen.rotation.x = 0.45;
    this.steerAssembly.add(dashScreen);

    // 第一人稱安全帽視野錨點
    this.cockpitCamAnchor = new THREE.Object3D();
    this.cockpitCamAnchor.position.set(0, 1.24, -0.06);
    this.cockpitLookAnchor = new THREE.Object3D();
    this.cockpitLookAnchor.position.set(0, 1.08, 14.0);
    this.leanPivot.add(this.cockpitCamAnchor);
    this.leanPivot.add(this.cockpitLookAnchor);

    // 6. 第三人稱防摔皮衣騎士模型 (壓彎時身體會側掛內傾 Hang-off！)
    this.riderGroup = new THREE.Group();
    this.riderGroup.position.set(0, 0.76, -0.25);
    this.leanPivot.add(this.riderGroup);

    const suitDarkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55 });
    const visorMat = new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.1, metalness: 0.9 });

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.52, 0.24), suitDarkMat);
    torso.position.set(0, 0.28, 0.12);
    torso.rotation.x = 0.58;
    torso.castShadow = true;
    this.riderGroup.add(torso);

    const hump = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.28, 0.14), this.paintMat);
    hump.position.set(0, 0.34, 0.02);
    hump.rotation.x = 0.58;
    this.riderGroup.add(hump);

    this.helmetMesh = new THREE.Mesh(new THREE.SphereGeometry(0.155, 16, 14), this.paintMat);
    this.helmetMesh.position.set(0, 0.56, 0.30);
    this.helmetMesh.scale.set(0.92, 1.0, 1.12);
    this.riderGroup.add(this.helmetMesh);

    const visor = new THREE.Mesh(new THREE.SphereGeometry(0.158, 14, 10, -0.9, 1.8, 0.5, 0.9), visorMat);
    visor.position.set(0, 0.56, 0.31);
    this.riderGroup.add(visor);

    for (const side of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.42, 0.16), suitDarkMat);
      leg.position.set(side * 0.19, -0.05, 0.1);
      leg.rotation.x = -0.5;
      this.riderGroup.add(leg);

      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.044, 0.46, 8), suitDarkMat);
      arm.position.set(side * 0.22, 0.26, 0.36);
      arm.rotation.x = 1.15;
      arm.rotation.z = side * 0.12;
      this.riderGroup.add(arm);
    }

    this._updateDashboardCanvas(0, 1250, 'N', 0);
  }

  _createWheel(radius, width, tireMat, alloyMat, goldMat) {
    const g = new THREE.Group();
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 24), tireMat);
    tire.rotation.z = Math.PI / 2;
    tire.castShadow = true;
    g.add(tire);

    const rim = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.68, radius * 0.68, width + 0.01, 12), alloyMat);
    rim.rotation.z = Math.PI / 2;
    g.add(rim);

    const disc = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.5, radius * 0.5, width + 0.025, 16), goldMat);
    disc.rotation.z = Math.PI / 2;
    g.add(disc);
    return g;
  }

  setLiveryColor(hexStr) {
    this.paintMat.color.set(hexStr);
  }

  setCameraMode(mode) {
    this.cameraMode = mode;
    this.riderGroup.visible = mode !== 'cockpit';
  }

  toggleCameraMode() {
    this.setCameraMode(this.cameraMode === 'chase' ? 'cockpit' : 'chase');
    return this.cameraMode;
  }

  // 傳送至指定地標或道路點
  placeAt(pos, tangent, lateralLane = 2.8) {
    const right = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
    this.position.copy(pos).addScaledVector(right, lateralLane);
    this.position.y = pos.y + 0.08;
    this.yaw = Math.atan2(tangent.x, tangent.z);
    this.pitch = -Math.asin(Math.max(-0.4, Math.min(0.4, tangent.y)));
    this.speed = 0;
    this.leanAngle = 0;
    this.steerAngle = 0;
    this.camInitialized = false;
    this._syncTransforms();
  }

  recenterOnRoad() {
    const near = this.roadNetwork.getNearestSample(this.position.x, this.position.z);
    if (!near) return;
    // 判斷目前車頭與道路切線同向或逆向，自動回正至順向車道
    const fwdX = Math.sin(this.yaw);
    const fwdZ = Math.cos(this.yaw);
    const dot = fwdX * near.tangent.x + fwdZ * near.tangent.z;
    const dir = dot >= -0.2 ? 1 : -1;
    const tangent = near.tangent.clone().multiplyScalar(dir);
    this.placeAt(near.point, tangent, 2.8);
  }

  update(dt, input, trafficSystem, nightFactor) {
    const throttle = input.throttle ? 1 : 0;
    const brake = input.brake ? 1 : 0;
    const boost = input.boost ? 1 : 0;
    const steerInput = (input.right ? 1 : 0) - (input.left ? 1 : 0); // -1 左壓, +1 右壓

    // 1. 引擎推進與空氣/坡度阻力計算
    const maxWorldSpeed = boost ? 64 : 50; // 對應時速 ~190 ~ 243 km/h
    const accelForce = boost ? 26 : 19.5;
    const brakeForce = 34;

    if (throttle > 0) {
      const factor = 1 - Math.pow(Math.max(0, this.speed) / maxWorldSpeed, 1.8);
      this.speed += accelForce * Math.max(0.12, factor) * dt;
    }

    if (brake > 0) {
      if (this.speed > 0.4) {
        this.speed = Math.max(0, this.speed - brakeForce * dt);
      } else {
        // 低速輕退車移車
        this.speed = Math.max(-4.5, this.speed - 8 * dt);
      }
    }

    // 自然引擎檔煞與風阻 + 上下坡重力分量
    const drag = 0.22 * this.speed + 0.0045 * this.speed * Math.abs(this.speed);
    const slopeGravity = Math.sin(this.pitch) * 11.5; // 上坡 pitch < 0 (Three.js rotation.x < 0 為抬頭！) -> 見下方校正
    this.speed -= drag * dt;
    this.speed += slopeGravity * dt * 0.35;
    if (!throttle && !brake && Math.abs(this.speed) < 0.18) {
      this.speed = 0;
    }

    // 前叉動態俯仰 (煞車點頭、大油門微抬頭)
    const targetSusp = brake > 0 && this.speed > 2 ? 0.055 : throttle > 0 ? -0.032 * (1 + boost * 0.5) : 0;
    this.pitchSuspension += (targetSusp - this.pitchSuspension) * Math.min(1, dt * 10);
    this.taillightMat.color.setHex(brake > 0 ? 0xff1e1e : 0x991b1b);

    // 2. 擬真重機壓車傾角物理與速度感應轉向
    const absSpeed = Math.abs(this.speed);
    const speedRatio = Math.min(1, absSpeed / 28);
    const maxLeanRad = THREE.MathUtils.degToRad(45) * Math.min(1, absSpeed / 12);
    const targetLean = steerInput * maxLeanRad;
    const leanResponsiveness = 6.2 + (1 - speedRatio) * 2.5;
    this.leanAngle += (targetLean - this.leanAngle) * Math.min(1, dt * leanResponsiveness);

    // 低速靠龍頭轉角轉向、中高速靠傾角向心力過彎
    const lowSpeedSteer = steerInput * (1 - speedRatio * 0.65) * 1.45 * Math.min(1, absSpeed / 3.5);
    const highSpeedBankTurn = (this.leanAngle / THREE.MathUtils.degToRad(45)) * (1.28 - speedRatio * 0.25);
    const turnRate = (lowSpeedSteer * 0.35 + highSpeedBankTurn * 0.92) * (this.speed >= 0 ? 1 : -1);

    // 注意 Three.js 右手座標：車頭朝 +Z 時，左轉 (steerInput < 0) 為 yaw 增加！
    this.yaw -= turnRate * dt;

    this.steerAngle = -steerInput * (0.28 * (1 - speedRatio * 0.72));
    this.steerAssembly.rotation.y = this.steerAngle;

    // 騎士第三人稱壓彎側掛內傾動畫 (Hang-off)
    this.riderGroup.position.x = -this.leanAngle * 0.16;
    this.riderGroup.rotation.z = this.leanAngle * 0.22;

    // 3. 位移更新與公路路面/護欄碰撞貼地
    const fwdX = Math.sin(this.yaw);
    const fwdZ = Math.cos(this.yaw);
    const stepDist = this.speed * dt;

    this.position.x += fwdX * stepDist;
    this.position.z += fwdZ * stepDist;
    this.odometerKm += (Math.abs(stepDist) * ODOMETER_SCALE) / 1000;

    // AI 車流輕微閃避碰撞回饋
    if (trafficSystem) {
      for (const v of trafficSystem.vehicles) {
        const dx = this.position.x - v.mesh.position.x;
        const dz = this.position.z - v.mesh.position.z;
        const minR = v.halfRadius + 0.75;
        const dSq = dx * dx + dz * dz;
        if (dSq < minR * minR && dSq > 1e-4) {
          const d = Math.sqrt(dSq);
          const push = (minR - d) / d;
          this.position.x += dx * push * 0.85;
          this.position.z += dz * push * 0.85;
          this.speed *= 0.72;
        }
      }
    }

    // 道路高度與護欄邊界物理約束
    const near = this.roadNetwork.getNearestSample(this.position.x, this.position.z);
    if (near) {
      const maxAllowedLateral = near.sample.isBridge || near.sample.biome === 'cliff' || near.sample.gallery
        ? ROAD_HALF_WIDTH - 0.35
        : ROAD_HALF_WIDTH + SHOULDER_WIDTH + 3.2;

      if (Math.abs(near.lateralOffset) > maxAllowedLateral) {
        const sign = Math.sign(near.lateralOffset);
        this.position.x = near.point.x + near.right.x * sign * maxAllowedLateral;
        this.position.z = near.point.z + near.right.z * sign * maxAllowedLateral;
        // 順著護欄滑順導正航向，避免卡死或墜海
        const roadYawSame = Math.atan2(near.tangent.x, near.tangent.z);
        const roadYawOpp = Math.atan2(-near.tangent.x, -near.tangent.z);
        const dot = fwdX * near.tangent.x + fwdZ * near.tangent.z;
        const targetYaw = dot >= 0 ? roadYawSame : roadYawOpp;
        let diff = targetYaw - this.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.yaw += diff * Math.min(1, dt * 6.5);
        this.speed *= 0.94;
      }

      // 精確貼合路面高程與坡度
      let groundY;
      if (near.dist <= ROAD_HALF_WIDTH + SHOULDER_WIDTH) {
        groundY = near.point.y + 0.08;
      } else {
        groundY = Math.max(near.point.y - 0.4, this.roadNetwork.getCarvedTerrainHeight(this.position.x, this.position.z) + 0.08);
      }
      this.position.y += (groundY - this.position.y) * Math.min(1, dt * 24);

      const slopeDot = fwdX * near.tangent.x + fwdZ * near.tangent.z;
      const roadSlopeY = near.tangent.y * slopeDot;
      const targetPitch = -Math.asin(Math.max(-0.45, Math.min(0.45, roadSlopeY)));
      this.pitch += (targetPitch - this.pitch) * Math.min(1, dt * 12);
    }

    // 車輪滾動
    this.wheelSpin += (stepDist / 0.32);
    this.frontWheelGroup.rotation.x = this.wheelSpin;
    this.rearWheelGroup.rotation.x = this.wheelSpin;

    // 4. 模擬公升級六速序列式變速箱與轉速曲線
    const speedKmh = this.getSpeedKmh();
    if (speedKmh < 2) {
      this.gear = 0;
      this.rpm = 1250 + throttle * 3500;
    } else {
      const thresholds = [0, 44, 82, 122, 162, 202];
      let g = 1;
      for (let i = 1; i < thresholds.length; i++) {
        if (speedKmh >= thresholds[i]) g = i + 1;
      }
      this.gear = g;
      const gearMin = thresholds[g - 1] * 0.72;
      const gearMax = (thresholds[g] || 255);
      const gearNorm = (speedKmh - gearMin) / Math.max(20, gearMax - gearMin);
      const targetRpm = 3800 + Math.min(1.03, Math.max(0.05, gearNorm)) * 9600 + throttle * 650;
      this.rpm += (targetRpm - this.rpm) * Math.min(1, dt * 14);
    }

    // 頭燈亮度 (夜間、黃昏或進入清水斷崖/太魯閣明隧道自動點亮遠近光燈！)
    if (this.highBeamFlash > 0) this.highBeamFlash = Math.max(0, this.highBeamFlash - dt);
    const inTunnel = Boolean(near?.sample?.gallery);
    const lightOn = nightFactor > 0.2 || inTunnel || this.highBeamFlash > 0;
    this.headlightSpot.intensity = this.highBeamFlash > 0 ? 11.0 : lightOn ? 6.5 : 0.0;

    // 更新 3D 龍頭 TFT 液晶儀表板畫面
    this._updateDashboardCanvas(
      Math.round(speedKmh),
      this.rpm,
      this.gear === 0 ? 'N' : String(this.gear),
      Math.round(THREE.MathUtils.radToDeg(this.leanAngle))
    );

    this._syncTransforms();
    return near;
  }

  flashHighBeam() {
    this.highBeamFlash = 0.35;
  }

  getSpeedKmh() {
    return Math.max(0, this.speed * 3.8);
  }

  getLeanDegrees() {
    return Math.round(Math.abs(THREE.MathUtils.radToDeg(this.leanAngle)));
  }

  _syncTransforms() {
    this.root.position.copy(this.position);
    this.root.rotation.y = this.yaw;
    this.pitchPivot.rotation.x = this.pitch + this.pitchSuspension;
    this.leanPivot.rotation.z = this.leanAngle;
  }

  _updateDashboardCanvas(speedKmh, rpm, gearStr, leanDeg) {
    const ctx = this.dashCtx;
    ctx.fillStyle = '#070b14';
    ctx.fillRect(0, 0, 256, 128);

    // 外框科技線條
    ctx.strokeStyle = '#1e3a8a';
    ctx.lineWidth = 3;
    ctx.strokeRect(4, 4, 248, 120);

    // RPM 轉速條
    const rpmFrac = Math.min(1, rpm / 14000);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(14, 14, 228, 16);
    const grad = ctx.createLinearGradient(14, 0, 242, 0);
    grad.addColorStop(0, '#22d3ee');
    grad.addColorStop(0.65, '#3b82f6');
    grad.addColorStop(0.85, '#f59e0b');
    grad.addColorStop(1, '#ef4444');
    ctx.fillStyle = grad;
    ctx.fillRect(14, 14, 228 * rpmFrac, 16);

    // 檔位方塊
    ctx.fillStyle = '#111827';
    ctx.fillRect(16, 42, 54, 70);
    ctx.strokeStyle = '#334155';
    ctx.strokeRect(16, 42, 54, 70);
    ctx.fillStyle = '#4ade80';
    ctx.font = 'bold 46px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(gearStr, 43, 79);

    // 中央大時速
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 56px "Chakra Petch", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(String(speedKmh), 192, 78);

    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 16px "Chakra Petch", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('km/h', 198, 66);

    // 傾角顯示
    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 16px "Chakra Petch", sans-serif';
    ctx.fillText(`${Math.abs(leanDeg)}°`, 198, 94);

    this.dashTex.needsUpdate = true;
  }

  updateCamera(camera, dt) {
    this.root.updateMatrixWorld(true);

    if (this.cameraMode === 'cockpit') {
      // 第一人稱騎士龍頭安全帽視角：真實感受壓彎地平線傾斜與眼前液晶儀表！
      const anchorWorld = new THREE.Vector3();
      const lookWorld = new THREE.Vector3();
      this.cockpitCamAnchor.getWorldPosition(anchorWorld);
      this.cockpitLookAnchor.getWorldPosition(lookWorld);

      camera.position.copy(anchorWorld);

      // 安全帽隨傾角自然傾斜 72% (保留 28% 騎士頸部水平穩定，兼具真實壓彎感與舒適度)
      const bikeUp = new THREE.Vector3(0, 1, 0).applyQuaternion(
        this.leanPivot.getWorldQuaternion(new THREE.Quaternion())
      );
      const stabilizedUp = new THREE.Vector3(0, 1, 0).lerp(bikeUp, 0.72).normalize();
      camera.up.copy(stabilizedUp);
      camera.lookAt(lookWorld);

      const targetFov = 74 + Math.min(14, this.getSpeedKmh() * 0.055);
      camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 8);
      camera.updateProjectionMatrix();
      this.camInitialized = false;
    } else {
      // 第三人稱動態追焦視角
      const fwdX = Math.sin(this.yaw);
      const fwdZ = Math.cos(this.yaw);
      const speedNorm = Math.min(1, this.getSpeedKmh() / 190);

      const backDist = 4.15 + speedNorm * 0.75;
      const heightOffset = 1.72 - Math.abs(this.leanAngle) * 0.22;
      const lateralSwing = -this.leanAngle * 0.85;
      const rightX = -Math.cos(this.yaw);
      const rightZ = Math.sin(this.yaw);

      const desiredPos = new THREE.Vector3(
        this.position.x - fwdX * backDist + rightX * lateralSwing,
        this.position.y + heightOffset - Math.sin(this.pitch) * 1.4,
        this.position.z - fwdZ * backDist + rightZ * lateralSwing
      );

      const desiredLook = new THREE.Vector3(
        this.position.x + fwdX * 7.5,
        this.position.y + 1.18 + Math.sin(-this.pitch) * 2.2,
        this.position.z + fwdZ * 7.5
      );

      if (!this.camInitialized) {
        this.camPos.copy(desiredPos);
        this.camLook.copy(desiredLook);
        this.camInitialized = true;
      } else {
        this.camPos.lerp(desiredPos, Math.min(1, dt * 11));
        this.camLook.lerp(desiredLook, Math.min(1, dt * 15));
      }

      camera.position.copy(this.camPos);
      // 追焦鏡頭微幅跟隨傾角 18% 增加壓彎臨場感
      const rollUp = new THREE.Vector3(
        rightX * (-this.leanAngle * 0.18),
        1,
        rightZ * (-this.leanAngle * 0.18)
      ).normalize();
      camera.up.copy(rollUp);
      camera.lookAt(this.camLook);

      const targetFov = 62 + speedNorm * 16;
      camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 6);
      camera.updateProjectionMatrix();
    }
  }
}
