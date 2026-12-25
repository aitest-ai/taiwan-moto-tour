import * as THREE from 'three';
import { worldToLatLon, ELEV_WORLD_SCALE, fbm2 } from './taiwanGeo.js';

// 建立真實台灣本島與離島 3D 高程地形網格 + 太平洋/台灣海峽動態波浪海面 + 合歡山高山雲海
export function buildTaiwanTerrainAndOcean(scene, roadNetwork) {
  const group = new THREE.Group();
  group.name = 'TaiwanTerrainAndOcean';

  // 涵蓋全台灣與外海離島範圍 (X: -3200 ~ +3200, Z: -5200 ~ +5200)
  const width = 6400;
  const depth = 10400;
  const segX = 250;
  const segZ = 390;

  const geo = new THREE.PlaneGeometry(width, depth, segX, segZ);
  geo.rotateX(-Math.PI / 2);

  const posAttr = geo.attributes.position;
  const colors = new Float32Array(posAttr.count * 3);
  const color = new THREE.Color();

  // 第一輪：計算路基切削後的全島高程 Y
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const y = roadNetwork.getCarvedTerrainHeight(x, z);
    posAttr.setY(i, y);
  }

  geo.computeVertexNormals();
  const normAttr = geo.attributes.normal;

  // 第二輪：依據台灣真實海拔高度、坡度與東西部氣候區進行地貌著色
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    const z = posAttr.getZ(i);
    const ny = normAttr.getY(i); // 1.0 為平坦，越小越陡峭
    const slope = 1 - Math.max(0, ny);
    const realElev = y / ELEV_WORLD_SCALE;
    const { lat, lon } = worldToLatLon(x, z);
    const n = fbm2(x * 0.006, z * 0.006, 2);

    if (y < -2.5) {
      // 深海海床 (透過半透明海水呈現近岸珊瑚礁淺藍至外海深藍)
      color.setRGB(0.03, 0.14, 0.24);
    } else if (y < 1.35) {
      // 台灣沙灘與潮間帶礁岩 (東岸礫石灰白、西岸與墾丁金黃沙灘)
      if (lon > 121.55 && lat > 23.6) {
        color.setRGB(0.46, 0.49, 0.52); // 花東礫石灘
      } else {
        color.setRGB(0.76, 0.70, 0.54); // 墾丁/西濱沙灘
      }
    } else if (slope > 0.34 || (lon > 121.56 && lat > 24.12 && lat < 24.52 && realElev > 60)) {
      // 清水斷崖 / 太魯閣灰白大理石峭壁與高山裸岩
      const marble = 0.44 + n * 0.12;
      color.setRGB(marble, marble + 0.02, marble + 0.04);
    } else if (realElev < 95) {
      // 西部嘉南平原、蘭陽平原、花東縱谷翠綠稻田與都會綠地
      const paddy = Math.sin(x * 0.045) * Math.cos(z * 0.045);
      if (paddy > 0.25 && realElev < 55) {
        color.setRGB(0.24 + n * 0.04, 0.52 + n * 0.06, 0.19); // 水稻田嫩綠
      } else {
        color.setRGB(0.17 + n * 0.03, 0.41 + n * 0.05, 0.16);
      }
    } else if (realElev < 1600) {
      // 台灣低中海拔闊葉林、樟楠林與竹林 (濃鬱深翠綠)
      color.setRGB(0.10 + n * 0.03, 0.32 + n * 0.05, 0.13 + n * 0.02);
    } else if (realElev < 2850) {
      // 台灣中高海拔檜木、鐵杉針葉林帶
      color.setRGB(0.08 + n * 0.02, 0.25 + n * 0.04, 0.14 + n * 0.02);
    } else {
      // 合歡山武嶺 / 玉山 3000m+ 高山玉山箭竹草原與板岩稜線
      if (slope > 0.2) {
        color.setRGB(0.38, 0.39, 0.41);
      } else {
        color.setRGB(0.34 + n * 0.05, 0.47 + n * 0.05, 0.22); // 高山箭竹草坡
      }
    }

    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.9,
    metalness: 0.03,
    flatShading: false,
  });

  const terrainMesh = new THREE.Mesh(geo, terrainMat);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  // 太平洋與台灣海峽動態波浪 Shader 海面
  const oceanGeo = new THREE.PlaneGeometry(28000, 28000, 140, 140);
  oceanGeo.rotateX(-Math.PI / 2);

  const oceanUniforms = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(-0.7, 0.35, 0.4).normalize() },
    uSunColor: { value: new THREE.Color(0xffcfa0) },
    uDeepColor: { value: new THREE.Color(0x063966) },
    uShallowColor: { value: new THREE.Color(0x0ea5a6) },
  };

  const oceanMat = new THREE.ShaderMaterial({
    uniforms: oceanUniforms,
    transparent: true,
    vertexShader: `
      uniform float uTime;
      varying vec3 vWorldPos;
      varying float vWave;
      void main() {
        vec3 p = position;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        float w1 = sin(wp.x * 0.035 + uTime * 1.6) * cos(wp.z * 0.028 + uTime * 1.2);
        float w2 = sin((wp.x + wp.z) * 0.08 - uTime * 2.3) * 0.45;
        p.y += (w1 + w2) * 0.42;
        vWave = w1 + w2;
        wp = modelMatrix * vec4(p, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uDeepColor;
      uniform vec3 uShallowColor;
      varying vec3 vWorldPos;
      varying float vWave;
      void main() {
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        // 太平洋東岸 (x > 900) 呈現花蓮清水斷崖著名漸層牛奶土耳其藍！
        float eastCoastMix = smoothstep(400.0, 1700.0, vWorldPos.x) * (1.0 - smoothstep(2300.0, 3800.0, abs(vWorldPos.x)));
        vec3 baseCol = mix(uDeepColor, uShallowColor, clamp(0.28 + eastCoastMix * 0.45 + vWave * 0.12, 0.0, 1.0));

        // 細膩波光法向量與太陽高光反射
        vec3 normal = normalize(vec3(-vWave * 0.16, 1.0, -vWave * 0.14));
        vec3 halfVec = normalize(uSunDir + viewDir);
        float spec = pow(max(dot(normal, halfVec), 0.0), 96.0);
        float fresnel = pow(1.0 - max(dot(viewDir, normal), 0.0), 3.5);

        // 白色浪花紋理
        float foam = smoothstep(0.92, 1.35, vWave) * 0.25;
        vec3 col = baseCol + uSunColor * spec * 1.15 + uSunColor * fresnel * 0.22 + vec3(foam);
        gl_FragColor = vec4(col, 0.88);
      }
    `,
  });

  const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
  oceanMesh.position.y = 0;
  group.add(oceanMesh);

  // 合歡山・中央山脈高空雲海層 (海拔 ~2250m -> 3D 高度 ~315m，騎上武嶺時會衝破壯闊雲海！)
  const cloudSeaGroup = buildAlpineCloudSea();
  group.add(cloudSeaGroup);

  scene.add(group);
  return { group, terrainMesh, oceanMesh, oceanUniforms, cloudSeaGroup };
}

function buildAlpineCloudSea() {
  const cloudGroup = new THREE.Group();
  cloudGroup.name = 'HehuanshanCloudSea';

  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  grad.addColorStop(0, 'rgba(255, 255, 255, 0.62)');
  grad.addColorStop(0.5, 'rgba(241, 245, 249, 0.28)');
  grad.addColorStop(1, 'rgba(241, 245, 249, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  const cloudTex = new THREE.CanvasTexture(canvas);
  const cloudMat = new THREE.MeshLambertMaterial({
    map: cloudTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.78,
    side: THREE.DoubleSide,
  });

  const puffGeo = new THREE.PlaneGeometry(420, 420);
  puffGeo.rotateX(-Math.PI / 2);

  // 環繞合歡山谷與太魯閣大禹嶺山谷鋪設立體雲海層 (Y = 300 ~ 350m，武嶺在 Y = 458m 傲視雲端！)
  for (let i = 0; i < 68; i++) {
    const angle = (i / 68) * Math.PI * 2 + (i % 5) * 0.4;
    const radius = 260 + (i % 9) * 145;
    const cx = 620 + Math.cos(angle) * radius * 0.85;
    const cz = -1400 + Math.sin(angle) * radius * 1.35;
    const puff = new THREE.Mesh(puffGeo, cloudMat);
    puff.position.set(cx, 305 + (i % 6) * 8, cz);
    puff.rotation.y = i * 0.7;
    const s = 0.8 + (i % 4) * 0.35;
    puff.scale.set(s, 1, s);
    cloudGroup.add(puff);
  }

  return cloudGroup;
}
