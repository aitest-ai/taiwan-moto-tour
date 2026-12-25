// CesiumJS 1:1 真實台灣 3D 世界引擎
// 支援：
// 1. Google Photorealistic 3D Tiles (透過 Cesium Ion Token `eyJ...` Asset 2275207 或 Google Maps API Key `AIza...`)
// 2. 免金鑰真實台灣底圖：內政部國土測繪中心 (NLSC) 台灣高解析正射航拍 (PHOTO2) + AWS Terrarium 真實 1:1 台灣 DEM 3D 地形圖磚

const Cesium = window.Cesium;

// AWS Terrarium DEM 圖磚快取與同步高程查詢 (海拔 = R*256 + G + B/256 - 32768 公尺)
class TerrariumDEMCache {
  constructor() {
    this.tiles = new Map();
    this.inflight = new Map();
    this.canvas = document.createElement('canvas');
    this.canvas.width = 256;
    this.canvas.height = 256;
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });
  }

  lonLatToTileXY(lonDeg, latDeg, z) {
    const n = Math.pow(2, z);
    const latRad = (latDeg * Math.PI) / 180;
    const xFloat = ((lonDeg + 180) / 360) * n;
    const yFloat = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
    return {
      tx: Math.floor(xFloat),
      ty: Math.floor(yFloat),
      px: Math.min(255, Math.max(0, Math.floor((xFloat - Math.floor(xFloat)) * 256))),
      py: Math.min(255, Math.max(0, Math.floor((yFloat - Math.floor(yFloat)) * 256))),
    };
  }

  async fetchTile(z, x, y) {
    const key = `${z}/${x}/${y}`;
    if (this.tiles.has(key)) return this.tiles.get(key);
    if (this.inflight.has(key)) return this.inflight.get(key);

    const url = `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`;
    const promise = new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        this.ctx.drawImage(img, 0, 0, 256, 256);
        const data = this.ctx.getImageData(0, 0, 256, 256).data;
        const heights = new Float32Array(256 * 256);
        for (let i = 0; i < 65536; i++) {
          const r = data[i * 4];
          const g = data[i * 4 + 1];
          const b = data[i * 4 + 2];
          heights[i] = Math.max(-20, r * 256 + g + b / 256 - 32768);
        }
        if (this.tiles.size > 180) {
          const oldest = this.tiles.keys().next().value;
          this.tiles.delete(oldest);
        }
        this.tiles.set(key, heights);
        this.inflight.delete(key);
        resolve(heights);
      };
      img.onerror = () => {
        const flat = new Float32Array(65536);
        this.inflight.delete(key);
        resolve(flat);
      };
      img.src = url;
    });

    this.inflight.set(key, promise);
    return promise;
  }

  // 同步查詢目前已快取的真實台灣 DEM 海拔高度 (並自動背景預載 Z13 高精度約 19m 網格)
  sampleElevationSync(lonDeg, latDeg, fallback = 15) {
    for (const z of [13, 12, 10]) {
      const { tx, ty, px, py } = this.lonLatToTileXY(lonDeg, latDeg, z);
      const key = `${z}/${tx}/${ty}`;
      const tile = this.tiles.get(key);
      if (tile) {
        return tile[py * 256 + px];
      }
      if (z === 13) {
        this.fetchTile(13, tx, ty);
      }
    }
    return fallback;
  }

  async preloadAround(lonDeg, latDeg) {
    const { tx, ty } = this.lonLatToTileXY(lonDeg, latDeg, 13);
    const jobs = [];
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        jobs.push(this.fetchTile(13, tx + dx, ty + dy));
      }
    }
    await Promise.all(jobs);
    return this.sampleElevationSync(lonDeg, latDeg, 15);
  }
}

export class CesiumTaiwanWorld {
  constructor(containerId) {
    this.demCache = new TerrariumDEMCache();
    this.mode = 'nlsc_dem'; // 'nlsc_dem' | 'google_3dtiles'
    this.googleTileset = null;
    this.navEntity = null;

    // 建立免金鑰真實台灣 AWS Terrarium 3D 地形 Provider
    this.terrariumTerrain = new Cesium.CustomHeightmapTerrainProvider({
      width: 32,
      height: 32,
      tilingScheme: new Cesium.WebMercatorTilingScheme(),
      callback: async (x, y, level) => {
        if (level < 5) return new Float32Array(32 * 32);
        const srcZ = Math.min(level, 13);
        const shift = level - srcZ;
        const scale = 1 << shift;
        const srcX = x >> shift;
        const srcY = y >> shift;
        const subX = x - (srcX << shift);
        const subY = y - (srcY << shift);

        const tile = await this.demCache.fetchTile(srcZ, srcX, srcY);
        const out = new Float32Array(32 * 32);
        const u0 = (subX / scale) * 255;
        const v0 = (subY / scale) * 255;
        const span = 255 / scale;

        for (let row = 0; row < 32; row++) {
          const py = Math.min(255, Math.floor(v0 + (row / 31) * span));
          for (let col = 0; col < 32; col++) {
            const px = Math.min(255, Math.floor(u0 + (col / 31) * span));
            out[row * 32 + col] = tile[py * 256 + px];
          }
        }
        return out;
      },
    });

    // 內政部國土測繪中心 (NLSC) 台灣高解析正射航拍影像
    const nlscPhoto = new Cesium.UrlTemplateImageryProvider({
      url: 'https://wmts.nlsc.gov.tw/wmts/PHOTO2/default/GoogleMapsCompatible/{z}/{y}/{x}',
      maximumLevel: 19,
      credit: new Cesium.Credit('內政部國土測繪中心 NLSC 正射航拍 / Esri / OpenStreetMap'),
    });

    // 全球衛星備援底圖 (台灣外海無縫銜接)
    const esriWorld = new Cesium.UrlTemplateImageryProvider({
      url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      maximumLevel: 18,
    });

    const isMobile = window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0 || window.innerWidth < 900;
    this.isMobile = isMobile;

    this.viewer = new Cesium.Viewer(containerId, {
      useDefaultRenderLoop: false, // 由我們的主迴圈與 Three.js 同步算繪，零延遲零抖動！
      baseLayer: new Cesium.ImageryLayer(esriWorld),
      terrainProvider: this.terrariumTerrain,
      animation: false,
      timeline: false,
      baseLayerPicker: false,
      geocoder: false,
      homeButton: false,
      sceneModePicker: false,
      navigationHelpButton: false,
      fullscreenButton: false,
      infoBox: false,
      selectionIndicator: false,
      shadows: false,
      skyBox: false, // 關閉黑色外太空星空盒，避免地平線下方出現純黑背景！
      msaaSamples: isMobile ? 1 : 4,
      contextOptions: {
        webgl: {
          preserveDrawingBuffer: true,
        },
      },
    });

    // 疊加台灣國土測繪高解析正射影像與台灣中文路名透明圖層
    this.viewer.imageryLayers.addImageryProvider(nlscPhoto);
    const nlscLabels = new Cesium.UrlTemplateImageryProvider({
      url: 'https://wmts.nlsc.gov.tw/wmts/EMAP2/default/GoogleMapsCompatible/{z}/{y}/{x}',
      maximumLevel: 18,
    });
    const labelLayer = this.viewer.imageryLayers.addImageryProvider(nlscLabels);
    labelLayer.alpha = 0.68;

    const scene = this.viewer.scene;
    scene.backgroundColor = Cesium.Color.fromCssColorString('#87ceeb'); // 自然台灣天空藍底色，徹底杜絕黑畫面！
    scene.skyAtmosphere.show = true;
    scene.fog.enabled = true;
    scene.fog.density = 0.00015;
    scene.globe.enableLighting = false; // 確保底圖在任何時段皆明亮清晰不發黑
    scene.globe.depthTestAgainstTerrain = true;
    scene.globe.maximumScreenSpaceError = isMobile ? 3.0 : 1.8;
    scene.postProcessStages.fxaa.enabled = true;

    this.setTimeOfDay(16.2); // 預設台灣下午斜射暖陽立體光影
  }

  setTimeOfDay(hourLocalTaiwan) {
    // 台灣 UTC+8 轉 UTC JulianDate，並同步更新背景天空色調
    const utcHour = (hourLocalTaiwan - 8 + 24) % 24;
    const h = Math.floor(utcHour);
    const m = Math.floor((utcHour - h) * 60);
    const iso = `2026-07-15T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00Z`;
    this.viewer.clock.currentTime = Cesium.JulianDate.fromIso8601(iso);

    let skyHex = '#7ec0ee';
    if (hourLocalTaiwan >= 19 || hourLocalTaiwan < 5.5) skyHex = '#0b1329';
    else if (hourLocalTaiwan >= 17.2 || hourLocalTaiwan < 6.8) skyHex = '#e8986b';
    this.viewer.scene.backgroundColor = Cesium.Color.fromCssColorString(skyHex);
  }

  // 一鍵熱切換至 Google Photorealistic 3D Tiles (自動辨識 Cesium Ion Token `eyJ...` 或 Google Maps API Key `AIza...`)
  async enableGooglePhotorealistic3DTiles(rawToken) {
    const token = (rawToken || '').trim();
    if (!token) throw new Error('請輸入有效的金鑰字串');

    if (this.googleTileset) {
      this.viewer.scene.primitives.remove(this.googleTileset);
      this.googleTileset = null;
    }

    const tileOpts = {
      showCreditsOnScreen: true,
      // 手機版適度放寬 SSE 讓 3D 街景載入速度快 3 倍且不爆顯存！
      maximumScreenSpaceError: this.isMobile ? 14 : 7,
      cacheBytes: this.isMobile ? 256 * 1024 * 1024 : 512 * 1024 * 1024,
      maximumCacheOverflowBytes: this.isMobile ? 128 * 1024 * 1024 : 512 * 1024 * 1024,
      dynamicScreenSpaceError: true,
      dynamicScreenSpaceErrorDensity: 0.00278,
      dynamicScreenSpaceErrorFactor: 4.0,
      skipLevelOfDetail: true,
      immediatelyLoadDesiredLevelOfDetail: false,
    };

    let tileset;
    if (token.startsWith('AIza')) {
      tileset = await Cesium.Cesium3DTileset.fromUrl(
        `https://tile.googleapis.com/v1/3dtiles/root.json?key=${encodeURIComponent(token)}`,
        tileOpts
      );
    } else {
      Cesium.Ion.defaultAccessToken = token;
      tileset = await Cesium.Cesium3DTileset.fromIonAssetId(2275207, tileOpts);
    }

    this.viewer.scene.primitives.add(tileset);
    this.googleTileset = tileset;
    this.mode = 'google_3dtiles';

    // 重要：在首批 3D 圖磚尚未繪製出來前先保留底層國土航拍地球，避免手機網路載入前出現空白；一旦圖磚就緒再隱藏底層橢球避免重疊！
    this.viewer.scene.globe.show = true;
    const checkTilesVisible = () => {
      if (!this.googleTileset) return;
      const stats = this.googleTileset._statistics;
      if ((stats && stats.numberOfTilesWithContentReady > 2) || this.googleTileset.tilesLoaded) {
        this.viewer.scene.globe.show = false;
      } else {
        setTimeout(checkTilesVisible, 400);
      }
    };
    setTimeout(checkTilesVisible, 600);

    return this.mode;
  }

  // 在真實台灣道路上繪製半透明發光導航光帶
  setNavigationRoute(coordsLonLat, currentGroundHeight = 20) {
    if (this.navEntity) {
      this.viewer.entities.remove(this.navEntity);
      this.navEntity = null;
    }
    if (!coordsLonLat || coordsLonLat.length < 2) return;

    if (this.mode === 'nlsc_dem') {
      const degreesArray = [];
      for (const [lon, lat] of coordsLonLat) {
        degreesArray.push(lon, lat);
      }
      this.navEntity = this.viewer.entities.add({
        polyline: {
          positions: Cesium.Cartesian3.fromDegreesArray(degreesArray),
          width: 7,
          clampToGround: true,
          material: new Cesium.PolylineGlowMaterialProperty({
            glowPower: 0.28,
            color: Cesium.Color.fromCssColorString('#00f0ff').withAlpha(0.82),
          }),
        },
      });
    } else {
      // Google 3D Tiles 模式 (globe.show = false)：以真實高程 + 台灣大地水準面補償建立懸浮 3D 全息導航光帶，並搭配半透 depthFailMaterial
      const degHeights = [];
      for (const [lon, lat] of coordsLonLat) {
        const demH = this.demCache.sampleElevationSync(lon, lat, 18);
        degHeights.push(lon, lat, demH + 20.8);
      }
      const glowMat = new Cesium.PolylineGlowMaterialProperty({
        glowPower: 0.28,
        color: Cesium.Color.fromCssColorString('#00f0ff').withAlpha(0.82),
      });
      const failMat = new Cesium.PolylineGlowMaterialProperty({
        glowPower: 0.3,
        color: Cesium.Color.fromCssColorString('#00f0ff').withAlpha(0.28),
      });
      this.navEntity = this.viewer.entities.add({
        polyline: {
          positions: Cesium.Cartesian3.fromDegreesArrayHeights(degHeights),
          width: 7,
          material: glowMat,
          depthFailMaterial: failMat,
        },
      });
    }
  }

  setNavigationVisible(visible) {
    if (this.navEntity) this.navEntity.show = visible;
  }

  // 精確查詢某經緯度下的真實路面高度 (防止重機飛上行道樹/隧道頂，同時若落於 3D 圖磚地底則立即自動上浮脫困！)
  sampleRoadSurfaceHeight(lonDeg, latDeg, currentHeight, settleWindow = false) {
    if (this.mode === 'google_3dtiles' && this.googleTileset) {
      // 若手機網路尚在下載首批 3D 實景圖磚，先維持預設高度，避免誤踩到底下相差 20m 的橢球面
      const stats = this.googleTileset._statistics;
      if (!stats || stats.numberOfTilesWithContentReady === 0) {
        return currentHeight;
      }

      const scene = this.viewer.scene;
      const exclude = this.navEntity ? [this.navEntity] : [];

      // 第一階段：從輪胎上方 +3.1m 向下發射短射線 (低於 4.5m 樹冠、5.5m 路牌龍門架與隧道天花板)
      const originNear = Cesium.Cartesian3.fromDegrees(lonDeg, latDeg, currentHeight + 3.1);
      const up = Cesium.Ellipsoid.WGS84.geodeticSurfaceNormal(originNear, new Cesium.Cartesian3());
      const down = Cesium.Cartesian3.negate(up, new Cesium.Cartesian3());
      const nearHit = scene.pickFromRay(new Cesium.Ray(originNear, down), exclude);

      if (nearHit && nearHit.position) {
        const carto = Cesium.Cartographic.fromCartesian(nearHit.position);
        if (carto && Number.isFinite(carto.height)) {
          const dh = carto.height - currentHeight;
          // 輪胎下方確實有路面！平滑貼合路面起伏
          if (dh > -12.0 && dh <= 3.1) {
            return carto.height;
          }
        }
      }

      // 第二階段 (地底脫困機制！)：若輪胎下方完全沒打中任何 3D 圖磚，代表重機目前位於新載入的 Google 3D 路面「地底下」！
      // 立即改從上方 +65m (或 sampleHeight) 向下探測真實地面並立刻將重機托上柏油路面！
      const originHigh = Cesium.Cartesian3.fromDegrees(lonDeg, latDeg, currentHeight + 65.0);
      const highHit = scene.pickFromRay(new Cesium.Ray(originHigh, down), exclude);
      if (highHit && highHit.position) {
        const carto = Cesium.Cartographic.fromCartesian(highHit.position);
        if (carto && Number.isFinite(carto.height)) {
          const dh = carto.height - currentHeight;
          if (dh > -30.0 && dh < 64.0) {
            return carto.height;
          }
        }
      }

      const carto = Cesium.Cartographic.fromDegrees(lonDeg, latDeg);
      const sampled = scene.sampleHeight(carto, exclude);
      if (Number.isFinite(sampled) && Math.abs(sampled - currentHeight) < 80.0) {
        return sampled;
      }

      return currentHeight;
    }

    // 免金鑰國土航拍 + Terrarium 真實 DEM 模式
    const carto = Cesium.Cartographic.fromDegrees(lonDeg, latDeg);
    const globeH = this.viewer.scene.globe.getHeight(carto);
    if (Number.isFinite(globeH)) return globeH;
    return this.demCache.sampleElevationSync(lonDeg, latDeg, currentHeight);
  }

  // 非同步高精準貼地 (用於瞬移至新景點時精準鎖定 Google 3D Tiles 街道路面高度)
  async clampSpawnHeightAsync(lonDeg, latDeg, fallbackOrthometricElev = 18) {
    await this.demCache.preloadAround(lonDeg, latDeg);
    const demElev = this.demCache.sampleElevationSync(lonDeg, latDeg, fallbackOrthometricElev);

    if (this.mode === 'google_3dtiles' && this.googleTileset) {
      // 台灣大地水準面 (EGM96 Geoid) 高於 WGS84 橢球面約 +19.5 公尺
      let approxEllipsoidH = demElev + 19.5;
      try {
        const pos = Cesium.Cartesian3.fromDegrees(lonDeg, latDeg, approxEllipsoidH);
        const clamped = await this.viewer.scene.clampToHeightMostDetailed(
          [pos],
          this.navEntity ? [this.navEntity] : []
        );
        if (clamped && clamped[0]) {
          const c = Cesium.Cartographic.fromCartesian(clamped[0]);
          if (c && Number.isFinite(c.height)) {
            return c.height;
          }
        }
      } catch (_) {
        // 若圖磚尚在串流則先使用 DEM + Geoid 高度
      }
      return approxEllipsoidH;
    }

    return demElev;
  }

  // 將 Three.js 局部 ENU 相機位置、方向與垂直視角 100% 像素級同步至 CesiumJS 相機
  syncCameraFromThree(lonDeg, latDeg, heightMeters, threeCamera) {
    const originECEF = Cesium.Cartesian3.fromDegrees(lonDeg, latDeg, heightMeters);
    const enuToEcef = Cesium.Transforms.eastNorthUpToFixedFrame(originECEF);

    // Three.js 座標系: +X = East, +Y = Up, -Z = North (+Z = South)
    const cp = threeCamera.position;
    const camOffsetENU = new Cesium.Cartesian3(cp.x, -cp.z, cp.y);
    const camECEF = Cesium.Matrix4.multiplyByPoint(enuToEcef, camOffsetENU, new Cesium.Cartesian3());

    const dirThree = threeCamera.getWorldDirection(new window.__THREE_VEC3());
    const upThree = new window.__THREE_VEC3(0, 1, 0).applyQuaternion(threeCamera.quaternion).normalize();

    const dirECEF = Cesium.Matrix4.multiplyByPointAsVector(
      enuToEcef,
      new Cesium.Cartesian3(dirThree.x, -dirThree.z, dirThree.y),
      new Cesium.Cartesian3()
    );
    const upECEF = Cesium.Matrix4.multiplyByPointAsVector(
      enuToEcef,
      new Cesium.Cartesian3(upThree.x, -upThree.z, upThree.y),
      new Cesium.Cartesian3()
    );

    Cesium.Cartesian3.normalize(dirECEF, dirECEF);
    Cesium.Cartesian3.normalize(upECEF, upECEF);

    const cam = this.viewer.camera;
    const aspect = threeCamera.aspect;
    const fovyRad = (threeCamera.fov * Math.PI) / 180;
    // 關鍵投影對齊：Cesium 在寬螢幕 (aspect > 1) 時 frustum.fov 定義為水平視角！
    cam.frustum.aspectRatio = aspect;
    cam.frustum.fov = aspect > 1
      ? 2 * Math.atan(Math.tan(fovyRad * 0.5) * aspect)
      : fovyRad;
    cam.frustum.near = 0.2;
    cam.frustum.far = 45000;

    cam.setView({
      destination: camECEF,
      orientation: {
        direction: dirECEF,
        up: upECEF,
      },
    });
  }

  // 轉換為真實台灣海拔公尺顯示 (若為 Google 3D Tiles 橢球高則扣回台灣平均大地水準面 +19.5m)
  toOrthometricAltitude(h) {
    return Math.max(1, Math.round(this.mode === 'google_3dtiles' ? h - 19.5 : h));
  }

  render() {
    this.viewer.resize();
    this.viewer.render();
  }
}
