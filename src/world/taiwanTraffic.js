import * as THREE from 'three';

// 台灣公路真實感 AI 車流：小黃計程車、經典藍色發財車 (小貨車)、遊覽客運、環島重機車友
export class TaiwanTrafficSystem {
  constructor(scene, roadNetwork) {
    this.roadNetwork = roadNetwork;
    this.vehicles = [];
    this.group = new THREE.Group();
    this.group.name = 'TaiwanTraffic';

    this.headlightMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
    this.taillightMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });

    this._spawnTraffic();
    scene.add(this.group);
  }

  _spawnTraffic() {
    const types = ['taxi', 'blueTruck', 'rider', 'sedan', 'bus'];
    // 環島主線雙向車流 44 輛 + 武嶺高山線 12 輛
    this._populateRoute('loop', 44, types);
    this._populateRoute('wuling', 12, ['rider', 'blueTruck', 'taxi', 'sedan']);
  }

  _populateRoute(routeId, count, types) {
    const route = this.roadNetwork.routes[routeId];
    for (let i = 0; i < count; i++) {
      const type = types[i % types.length];
      const dir = i % 2 === 0 ? 1 : -1; // +1 順向右側車道, -1 對向車道
      const u = (i / count + Math.random() * 0.015) % 1;
      const laneOffset = dir * (type === 'rider' ? 4.4 : 3.2);
      const speed =
        type === 'rider' ? 21 + (i % 5) * 2.2 :
        type === 'bus' ? 14.5 :
        type === 'blueTruck' ? 15.5 : 18.5;

      const mesh = this._createVehicleMesh(type);
      this.group.add(mesh);

      this.vehicles.push({
        routeId,
        type,
        dir,
        u,
        laneOffset,
        speed,
        mesh,
        halfRadius: type === 'bus' ? 3.6 : type === 'rider' ? 1.1 : 2.1,
      });
    }
  }

  _createVehicleMesh(type) {
    const g = new THREE.Group();
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.8 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.15, metalness: 0.85 });

    if (type === 'taxi') {
      // 台灣經典小黃計程車
      const yellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.3, metalness: 0.35 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.75, 4.3), yellowMat);
      body.position.y = 0.62;
      body.castShadow = true;
      g.add(body);

      const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.62, 2.2), glassMat);
      cabin.position.set(0, 1.22, -0.15);
      g.add(cabin);

      const roofTop = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.08, 1.8), yellowMat);
      roofTop.position.set(0, 1.55, -0.15);
      g.add(roofTop);

      // 車頂發光「TAXI 計程車」燈殼
      const sign = new THREE.Mesh(
        new THREE.BoxGeometry(0.62, 0.22, 0.28),
        new THREE.MeshBasicMaterial({ color: 0xfef08a })
      );
      sign.position.set(0, 1.7, 0.05);
      g.add(sign);
      this._addCarLightsAndWheels(g, wheelMat, 0.9, 1.35, 2.16);
    } else if (type === 'blueTruck') {
      // 台灣國民神車：中華藍色發財車 (小貨車)！
      const blueMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.45, metalness: 0.25 });
      const bedMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.6, metalness: 0.4 });

      const cab = new THREE.Mesh(new THREE.BoxGeometry(1.72, 1.55, 1.45), blueMat);
      cab.position.set(0, 1.05, 1.15);
      cab.castShadow = true;
      g.add(cab);

      const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.65, 0.12), glassMat);
      windshield.position.set(0, 1.35, 1.86);
      g.add(windshield);

      const cargoBed = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.58, 2.55), blueMat);
      cargoBed.position.set(0, 0.76, -0.85);
      cargoBed.castShadow = true;
      g.add(cargoBed);

      const cargoLoad = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.65, 1.9), bedMat);
      cargoLoad.position.set(0, 1.2, -0.85);
      g.add(cargoLoad);

      this._addCarLightsAndWheels(g, wheelMat, 0.85, 1.25, 1.92);
    } else if (type === 'bus') {
      // 台灣環島遊覽客運巴士
      const busMat = new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.35 });
      const stripeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(2.5, 2.7, 9.2), busMat);
      body.position.y = 1.75;
      body.castShadow = true;
      g.add(body);

      const winBand = new THREE.Mesh(new THREE.BoxGeometry(2.54, 1.05, 8.8), glassMat);
      winBand.position.y = 2.25;
      g.add(winBand);

      const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.53, 0.35, 9.22), stripeMat);
      stripe.position.y = 1.25;
      g.add(stripe);

      this._addCarLightsAndWheels(g, wheelMat, 1.22, 2.8, 4.62);
    } else if (type === 'rider') {
      // 環島重機車友
      const bikeMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.3, metalness: 0.6 });
      const suitMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.68, 1.95), bikeMat);
      body.position.y = 0.65;
      g.add(body);
      const rider = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.78, 0.65), suitMat);
      rider.position.set(0, 1.22, -0.1);
      rider.rotation.x = 0.35;
      g.add(rider);
      const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 10), bikeMat);
      helmet.position.set(0, 1.65, 0.12);
      g.add(helmet);
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.1), this.headlightMat);
      hl.position.set(0, 0.85, 0.98);
      g.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.1), this.taillightMat);
      tl.position.set(0, 0.92, -0.98);
      g.add(tl);
    } else {
      // 白色休旅轎車
      const carMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.3, metalness: 0.5 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.82, 4.4), carMat);
      body.position.y = 0.66;
      body.castShadow = true;
      g.add(body);
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.66, 2.45), glassMat);
      cabin.position.set(0, 1.32, -0.2);
      g.add(cabin);
      this._addCarLightsAndWheels(g, wheelMat, 0.92, 1.38, 2.21);
    }

    return g;
  }

  _addCarLightsAndWheels(g, wheelMat, wx, wz, lightZ) {
    const wheelGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.24, 10);
    wheelGeo.rotateZ(Math.PI / 2);
    for (const sx of [-wx, wx]) {
      for (const sz of [-wz, wz]) {
        const w = new THREE.Mesh(wheelGeo, wheelMat);
        w.position.set(sx, 0.34, sz);
        g.add(w);
      }
    }
    for (const sx of [-wx * 0.68, wx * 0.68]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.08), this.headlightMat);
      hl.position.set(sx, 0.68, lightZ);
      g.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.16, 0.08), this.taillightMat);
      tl.position.set(sx, 0.72, -lightZ);
      g.add(tl);
    }
  }

  update(dt) {
    for (const v of this.vehicles) {
      const route = this.roadNetwork.routes[v.routeId];
      const du = (v.speed * dt * v.dir) / route.totalLength;
      v.u += du;

      if (route.closed) {
        v.u = ((v.u % 1) + 1) % 1;
      } else {
        if (v.u > 0.985) { v.u = 0.985; v.dir = -1; v.laneOffset = -Math.abs(v.laneOffset); }
        if (v.u < 0.015) { v.u = 0.015; v.dir = 1; v.laneOffset = Math.abs(v.laneOffset); }
      }

      const samples = route.samples;
      const fIdx = v.u * (route.closed ? samples.length : samples.length - 1);
      const i0 = Math.floor(fIdx) % samples.length;
      const i1 = route.closed ? (i0 + 1) % samples.length : Math.min(samples.length - 1, i0 + 1);
      const frac = fIdx - Math.floor(fIdx);

      const s0 = samples[i0];
      const s1 = samples[i1];

      const px = s0.pos.x + (s1.pos.x - s0.pos.x) * frac + s0.right.x * v.laneOffset;
      const py = s0.pos.y + (s1.pos.y - s0.pos.y) * frac + 0.08;
      const pz = s0.pos.z + (s1.pos.z - s0.pos.z) * frac + s0.right.z * v.laneOffset;

      const tx = (s0.tangent.x + (s1.tangent.x - s0.tangent.x) * frac) * v.dir;
      const ty = (s0.tangent.y + (s1.tangent.y - s0.tangent.y) * frac) * v.dir;
      const tz = (s0.tangent.z + (s1.tangent.z - s0.tangent.z) * frac) * v.dir;

      v.mesh.position.set(px, py, pz);
      const yaw = Math.atan2(tx, tz);
      const pitch = -Math.asin(Math.max(-0.4, Math.min(0.4, ty)));
      v.mesh.rotation.set(pitch, yaw, 0, 'YXZ');
    }
  }
}
