import * as THREE from 'three';

export const TIME_PRESETS = [
  { id: 'sunset',  label: '黃金夕陽', hour: 17.35 },
  { id: 'night',   label: '璀璨夜景', hour: 20.5 },
  { id: 'sunrise', label: '東岸日出', hour: 5.85 },
  { id: 'noon',    label: '晴朗正午', hour: 12.5 },
];

export const WEATHER_PRESETS = [
  { id: 'clear', label: '晴朗',     fogDensity: 0.00034, roadRoughness: 0.78, rain: false },
  { id: 'mist',  label: '山嵐薄霧', fogDensity: 0.00115, roadRoughness: 0.70, rain: false },
  { id: 'rain',  label: '午後陣雨', fogDensity: 0.00095, roadRoughness: 0.24, rain: true  },
];

export class TaiwanAtmosphere {
  constructor(scene, roadMat, oceanUniforms) {
    this.scene = scene;
    this.roadMat = roadMat;
    this.oceanUniforms = oceanUniforms;

    this.timePresetIdx = 0; // 預設黃金夕陽 (通霄落日與淡水夕照最美時段！)
    this.weatherIdx = 0;
    this.timeHours = TIME_PRESETS[0].hour;
    this.autoAdvanceTime = true;
    this.nightFactor = 0;

    // 霧氣
    this.fog = new THREE.FogExp2(0xd99b72, WEATHER_PRESETS[0].fogDensity);
    scene.fog = this.fog;

    // 半球環境光與追隨主角的太陽光陰影
    this.hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x3f4e3c, 0.85);
    scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffedd5, 2.2);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 420;
    const d = 95;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    scene.add(this.sunLight);
    scene.add(this.sunLight.target);

    // 漸層大氣天球與太陽圓盤 Shader
    this.skyUniforms = {
      uZenith: { value: new THREE.Color(0x1d4ed8) },
      uHorizon: { value: new THREE.Color(0xf97316) },
      uSunDir: { value: new THREE.Vector3(-0.8, 0.2, 0.3).normalize() },
      uSunColor: { value: new THREE.Color(0xfff7ed) },
      uNight: { value: 0 },
    };

    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: this.skyUniforms,
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        uniform vec3 uZenith;
        uniform vec3 uHorizon;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform float uNight;
        varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          float h = clamp(d.y, 0.0, 1.0);
          vec3 sky = mix(uHorizon, uZenith, pow(h, 0.55));

          // 太陽日暈與落日圓盤
          float sunAmt = max(dot(d, uSunDir), 0.0);
          sky += uSunColor * pow(sunAmt, 14.0) * 0.42 * (1.0 - uNight * 0.85);
          sky += uSunColor * smoothstep(0.9982, 0.9995, sunAmt) * 1.6 * (1.0 - uNight);

          // 夜間台灣高山滿天星斗
          if (uNight > 0.15 && d.y > 0.05) {
            vec2 starUv = floor(d.xz / (d.y + 0.35) * 260.0);
            float n = fract(sin(dot(starUv, vec2(12.9898, 78.233))) * 43758.5453);
            float star = step(0.994, n) * uNight * smoothstep(0.05, 0.35, d.y);
            sky += vec3(star * 0.95);
          }

          gl_FragColor = vec4(sky, 1.0);
        }
      `,
    });

    this.skyDome = new THREE.Mesh(new THREE.SphereGeometry(16000, 32, 20), skyMat);
    scene.add(this.skyDome);

    // 台灣午後陣雨立體雨絲粒子系統
    this.rainSystem = this._buildRainParticles();
    this.rainSystem.visible = false;
    scene.add(this.rainSystem);
  }

  _buildRainParticles() {
    const count = 2200;
    const positions = new Float32Array(count * 2 * 3);
    for (let i = 0; i < count; i++) {
      const x = (Math.random() - 0.5) * 90;
      const y = Math.random() * 42;
      const z = (Math.random() - 0.5) * 90;
      const idx = i * 6;
      positions[idx] = x;
      positions[idx + 1] = y;
      positions[idx + 2] = z;
      positions[idx + 3] = x + 0.25;
      positions[idx + 4] = y - 1.45;
      positions[idx + 5] = z + 0.25;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.LineBasicMaterial({
      color: 0xcbd5e1,
      transparent: true,
      opacity: 0.48,
    });
    return new THREE.LineSegments(geo, mat);
  }

  cycleTimePreset() {
    this.timePresetIdx = (this.timePresetIdx + 1) % TIME_PRESETS.length;
    this.timeHours = TIME_PRESETS[this.timePresetIdx].hour;
    return TIME_PRESETS[this.timePresetIdx];
  }

  cycleWeather() {
    this.weatherIdx = (this.weatherIdx + 1) % WEATHER_PRESETS.length;
    const w = WEATHER_PRESETS[this.weatherIdx];
    this.fog.density = w.fogDensity;
    if (this.roadMat) {
      // 雨天柏油路面濕潤反光效果！
      this.roadMat.roughness = w.roadRoughness;
      this.roadMat.metalness = w.rain ? 0.38 : 0.08;
    }
    this.rainSystem.visible = w.rain;
    return w;
  }

  getFormattedClock() {
    const totalMins = Math.floor(((this.timeHours % 24) + 24) % 24 * 60);
    const hh = String(Math.floor(totalMins / 60)).padStart(2, '0');
    const mm = String(totalMins % 60).padStart(2, '0');
    return `${hh}:${mm}`;
  }

  update(dt, elapsed, focusPos) {
    if (this.autoAdvanceTime) {
      // 緩慢推進日夜流轉 (現實 1 分鐘約遊戲內 24 分鐘)
      this.timeHours = (this.timeHours + dt * 0.0065) % 24;
    }

    // 計算太陽東昇 (+X 太平洋東岸日出！) -> 正午天頂 -> 西沉 (-X 台灣海峽通霄落日！)
    const dayAngle = ((this.timeHours - 6.0) / 12.0) * Math.PI; // 06:00=0(東), 12:00=PI/2(頂), 18:00=PI(西)
    const sunX = Math.cos(dayAngle);
    const sunY = Math.sin(dayAngle);
    const sunZ = 0.22;
    const sunDir = new THREE.Vector3(sunX, sunY, sunZ).normalize();

    this.nightFactor = THREE.MathUtils.clamp((-sunY + 0.12) / 0.38, 0, 1);
    const twilight = THREE.MathUtils.clamp(1 - Math.abs(sunY) / 0.36, 0, 1);
    const isRain = WEATHER_PRESETS[this.weatherIdx].rain;

    // 天空與霧氣色彩插值
    const zenithDay = new THREE.Color(isRain ? 0x334155 : 0x1d4ed8);
    const zenithSunset = new THREE.Color(0x1e293b);
    const zenithNight = new THREE.Color(0x030712);

    const horizonDay = new THREE.Color(isRain ? 0x64748b : 0x7dd3fc);
    const horizonSunset = new THREE.Color(0xf97316);
    const horizonNight = new THREE.Color(0x0f172a);

    const zenith = zenithDay.clone().lerp(zenithSunset, twilight * 0.7).lerp(zenithNight, this.nightFactor);
    const horizon = horizonDay.clone().lerp(horizonSunset, twilight * (isRain ? 0.35 : 0.95)).lerp(horizonNight, this.nightFactor);
    const sunCol = new THREE.Color(0xffffff).lerp(new THREE.Color(0xfb923c), twilight);

    this.skyUniforms.uZenith.value.copy(zenith);
    this.skyUniforms.uHorizon.value.copy(horizon);
    this.skyUniforms.uSunDir.value.copy(sunDir);
    this.skyUniforms.uSunColor.value.copy(sunCol);
    this.skyUniforms.uNight.value = this.nightFactor;

    this.fog.color.copy(horizon);

    // 主光與陰影盒跟隨騎士位置
    this.skyDome.position.copy(focusPos);
    const lightDir = sunY >= -0.05 ? sunDir : new THREE.Vector3(-sunDir.x, 0.45, -sunDir.z).normalize();
    this.sunLight.position.copy(focusPos).addScaledVector(lightDir, 180);
    this.sunLight.target.position.copy(focusPos);
    this.sunLight.color.copy(this.nightFactor > 0.6 ? new THREE.Color(0x93c5fd) : sunCol);
    this.sunLight.intensity = isRain
      ? 0.75 * (1 - this.nightFactor * 0.7)
      : (2.35 * (1 - this.nightFactor * 0.85));

    this.hemiLight.intensity = (isRain ? 0.55 : 0.88) * (1 - this.nightFactor * 0.62) + 0.18;

    // 同步海洋波光太陽方向
    if (this.oceanUniforms) {
      this.oceanUniforms.uTime.value = elapsed;
      this.oceanUniforms.uSunDir.value.copy(lightDir);
      this.oceanUniforms.uSunColor.value.copy(this.sunLight.color);
    }

    // 更新午後陣雨粒子落下動畫
    if (this.rainSystem.visible) {
      this.rainSystem.position.set(focusPos.x, focusPos.y, focusPos.z);
      const attr = this.rainSystem.geometry.attributes.position;
      const fall = dt * 36;
      for (let i = 0; i < attr.count; i += 2) {
        let y0 = attr.getY(i) - fall;
        if (y0 < -4) y0 += 44;
        attr.setY(i, y0);
        attr.setY(i + 1, y0 - 1.45);
      }
      attr.needsUpdate = true;
    }
  }
}
