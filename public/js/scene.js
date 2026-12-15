import * as THREE from 'three';
import { EffectComposer } from '/vendor/three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from '/vendor/three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from '/vendor/three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from '/vendor/three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from '/vendor/three/examples/jsm/postprocessing/ShaderPass.js';
import { FXAAShader } from '/vendor/three/examples/jsm/shaders/FXAAShader.js';

const UNIT = new THREE.BoxGeometry(1, 1, 1);
const MATERIALS = new Map();
const _m = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _e = new THREE.Euler();

let seed = 74291;
function random() {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
}
function pick(list) { return list[Math.floor(random() * list.length)]; }

const PALETTES = {
  gold: [0xffd166, 0xffb347, 0xfff1b8, 0xff8c42],
  neon: [0x00fff7, 0xff3dcf, 0x8b5cff, 0x72ff7d],
  aurora: [0x59ffb0, 0x62d9ff, 0xc39aff, 0x4fffe1],
  hearts: [0xff5377, 0xff91ad, 0xffc2d1, 0xffd166],
};

const TREE_STYLES = {
  cyberpunk: { colors: [0x00fff7, 0xff3dcf, 0x8b5cff, 0x72ff7d], glow: 1.8, metal: 0.55, rough: 0.24, star: 0x00fff7 },
  office: { colors: [0xf5f1df, 0xffcf56, 0x89a7c7, 0xdde6ef], glow: 0.25, metal: 0.25, rough: 0.5, star: 0xfff4ce },
  grandma: { colors: [0xc92f3d, 0xffc857, 0x4fb99f, 0xf2835e], glow: 0.4, metal: 0.45, rough: 0.2, star: 0xffcf56 },
  food: { colors: [0xff7a3d, 0xffd23f, 0x8ac926, 0xf15bb5, 0xff70a6], glow: 0.25, metal: 0.1, rough: 0.45, star: 0xffd23f },
  patriots: { colors: [0x2879b9, 0x39a96b, 0xd94750, 0xe9f3f6], glow: 0.65, metal: 0.35, rough: 0.3, star: 0x72d9ff },
};

const GUEST_SPOTS = [
  [-2.25, -1.8], [2.2, -1.4], [-2.35, 0.7], [2.3, 1.25], [-1.6, 3.35], [3.25, 3.15],
];

const TREE = {
  layers: 15,
  baseY: 0.65,
  layerHeight: 0.31,
  radius: 2.08,
  taper: 0.127,
};

function treeRadius(layer) {
  return TREE.radius - layer * TREE.taper;
}

function mat(color, opts = {}) {
  const values = {
    rough: opts.rough ?? 0.82,
    metal: opts.metal ?? 0,
    emissive: opts.emissive ?? 0,
    glow: opts.glow ?? 0,
    transparent: !!opts.transparent,
    opacity: opts.opacity ?? 1,
  };
  const key = `${color}|${values.rough}|${values.metal}|${values.emissive}|${values.glow}|${values.transparent}|${values.opacity}`;
  if (!MATERIALS.has(key)) {
    MATERIALS.set(key, new THREE.MeshStandardMaterial({
      color,
      roughness: values.rough,
      metalness: values.metal,
      emissive: values.emissive,
      emissiveIntensity: values.glow,
      transparent: values.transparent,
      opacity: values.opacity,
      flatShading: true,
    }));
  }
  return MATERIALS.get(key);
}

function boxMesh(w, h, d, material, x, yBottom, z) {
  const mesh = new THREE.Mesh(UNIT, material);
  mesh.scale.set(w, h, d);
  mesh.position.set(x, yBottom + h / 2, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function canvasTexture(width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d'), width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function textPanel(width, height, draw) {
  const texture = canvasTexture(1024, Math.round(1024 * height / width), draw);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({
    map: texture, transparent: true, side: THREE.DoubleSide, toneMapped: false,
  }));
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return mesh;
}

function screenTexture(id = 'archive') {
  const themes = {
    archive: ['#102535', '#07131f', '#9bb6c5'],
    cyberpunk: ['#10164a', '#071329', '#42f5ee'],
    office: ['#f7f4e9', '#dce8ef', '#34738d'],
    grandma: ['#194e52', '#0d333c', '#ffd277'],
    food: ['#653826', '#263f35', '#ffd166'],
    patriots: ['#eef7f8', '#d9edf0', '#2479aa'],
  };
  const [top, bottom, ink] = themes[id] || themes.archive;
  return canvasTexture(1024, 576, (ctx, w, h) => {
    const gradient = ctx.createLinearGradient(0, 0, 0, h);
    gradient.addColorStop(0, top);
    gradient.addColorStop(1, bottom);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = ink;
    ctx.globalAlpha = 0.25;
    ctx.lineWidth = 3;
    for (let i = 0; i < 18; i++) {
      const x = (i * 173) % w;
      const y = (i * 97) % h;
      ctx.beginPath();
      ctx.arc(x, y, 9 + (i % 4) * 5, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    if (id === 'cyberpunk') {
      ctx.strokeStyle = '#ff3dcf';
      for (let y = 70; y < h; y += 72) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y + 20);
        ctx.stroke();
      }
    }
    if (id === 'office') {
      ctx.fillStyle = '#e9bd69';
      for (let i = 0; i < 7; i++) ctx.fillRect(60 + i * 42, h - 65 - i * 17, 24, 40 + i * 17);
      ctx.strokeStyle = '#d95763';
      ctx.beginPath();
      ctx.moveTo(60, 130);
      ctx.lineTo(300, 65);
      ctx.stroke();
    }
    if (id === 'patriots') {
      const dots = ['#2879b9', '#39a96b', '#d94750'];
      for (let i = 0; i < 36; i++) {
        ctx.fillStyle = dots[Math.floor(i / 12)];
        ctx.beginPath();
        ctx.arc(55 + (i % 12) * 22, 70 + Math.floor(i / 12) * 22, 6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#39a96b';
      ctx.fillRect(55, h - 88, 270, 34);
      ctx.fillStyle = '#ffffff';
      ctx.font = '600 19px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('ШКОЛЬНЫЙ ТЕХНОПАРК', 190, h - 64);
    }
    ctx.fillStyle = ink;
    ctx.textAlign = 'center';
    if (id === 'archive') {
      ctx.font = '600 30px "Segoe UI", sans-serif';
      ctx.fillText('ЦИФРОВОЙ АРХИВ ПРАЗДНИКА', w / 2, h / 2 - 20);
      ctx.globalAlpha = 0.7;
      ctx.font = '22px "Segoe UI", sans-serif';
      ctx.fillText('ожидает восстановления', w / 2, h / 2 + 30);
      return;
    }
    ctx.shadowColor = id === 'cyberpunk' ? '#00fff7' : 'transparent';
    ctx.shadowBlur = id === 'cyberpunk' ? 20 : 0;
    ctx.font = 'italic 700 76px "Segoe UI", sans-serif';
    ctx.fillText('С Новым', w / 2, h / 2 - 15);
    ctx.fillText('годом!', w / 2, h / 2 + 75);
    ctx.shadowBlur = 0;
    ctx.font = '600 24px "Segoe UI", sans-serif';
    const subtitles = {
      cyberpunk: '2077 · CYBERPUNK NEW YEAR',
      office: 'ПЛАН НА ГОД: ПРАЗДНОВАТЬ',
      grandma: 'как в добрые старые времена',
      food: 'праздник со вкусом',
      patriots: 'РШТ · ТВОРИТЬ. СОЗИДАТЬ. МЕЧТАТЬ.',
    };
    ctx.fillText(subtitles[id] || '', w / 2, h - 48);
  });
}

function makeGear(color, radius = 0.28) {
  const gear = new THREE.Group();
  const material = mat(color, { metal: 0.45, rough: 0.3, emissive: color, glow: 0.35 });
  for (let i = 0; i < 10; i++) {
    const a = i / 10 * Math.PI * 2;
    const tooth = boxMesh(0.12, 0.16, 0.1, material, Math.cos(a) * radius, Math.sin(a) * radius - 0.08, 0);
    tooth.rotation.z = a - Math.PI / 2;
    gear.add(tooth);
  }
  gear.add(boxMesh(radius * 1.35, radius * 1.35, 0.1, material, 0, -radius * 0.675, 0));
  gear.add(boxMesh(radius * 0.5, radius * 0.5, 0.12, mat(0xe8f1ee), 0, -radius * 0.25, 0.02));
  return gear;
}

function clearGroup(group) {
  while (group.children.length) group.remove(group.children[group.children.length - 1]);
}

class VoxBatch {
  constructor() { this.byColor = new Map(); }

  add(x, yBottom, z, color, sx = 1, sy = 1, sz = 1, ry = 0) {
    if (!this.byColor.has(color)) this.byColor.set(color, []);
    this.byColor.get(color).push([x, yBottom, z, sx, sy, sz, ry]);
  }

  flush(parent, matOpts = {}) {
    this.byColor.forEach((list, color) => {
      const mesh = new THREE.InstancedMesh(UNIT, mat(color, matOpts), list.length);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      list.forEach((v, i) => {
        _p.set(v[0], v[1] + v[4] / 2, v[2]);
        _q.setFromEuler(_e.set(0, v[6], 0));
        _s.set(v[3], v[4], v[5]);
        _m.compose(_p, _q, _s);
        mesh.setMatrixAt(i, _m);
      });
      mesh.instanceMatrix.needsUpdate = true;
      parent.add(mesh);
    });
    _q.identity();
    this.byColor.clear();
  }
}

export class PartyScene {
  constructor(container) {
    this.container = container;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.95;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0x10182a, 32, 66);
    this.camera = new THREE.OrthographicCamera(-12, 12, 7, -7, 0.1, 100);
    this.camBase = new THREE.Vector3(14.5, 12.2, 17.5);
    this.cameraTarget = new THREE.Vector3(0, 1.3, 0);
    this.camera.position.copy(this.camBase);
    this.camera.lookAt(this.cameraTarget);

    this.composer = new EffectComposer(this.renderer);
    const samples = Math.min(4, this.renderer.capabilities.maxSamples);
    this.composer.renderTarget1.samples = samples;
    this.composer.renderTarget2.samples = samples;
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(1920, 1080), 0.18, 0.5, 0.92);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.fxaa = new ShaderPass(FXAAShader);
    this.composer.addPass(this.fxaa);

    this.clock = new THREE.Clock();
    this.garland = [];
    this.tinsel = [];
    this.treeLights = [];
    this.figureList = [];
    this.noteMeshes = [];
    this.tileMats = [];
    this.reveals = [];
    this.fireworksChoice = 'gold';
    this.fw = null;
    this.confetti = null;
    this.stageIndex = -1;
    this.phase = 'lobby';
    this.funChoice = '';
    this.revealPulse = 0;

    this.buildLights();
    this.buildBackdrop();
    this.buildFoundation();
    this.buildArchitecture();
    this.buildFurniture();
    this.buildTree();
    this.buildTable();
    this.guestsGroup = new THREE.Group();
    this.scene.add(this.guestsGroup);
    this.effects = new THREE.Group();
    this.scene.add(this.effects);
    this.buildEffects();
    this.buildAtmosphere();

    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.renderer.setAnimationLoop(() => this.tick());
  }

  buildLights() {
    this.ambient = new THREE.AmbientLight(0x9eb5db, 0.38);
    this.hemi = new THREE.HemisphereLight(0xa9c9ff, 0x39261d, 0.85);
    this.scene.add(this.ambient, this.hemi);

    this.keyLight = new THREE.DirectionalLight(0xffe3ba, 1.65);
    this.keyLight.position.set(4, 12, 8);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(2048, 2048);
    this.keyLight.shadow.camera.left = -12;
    this.keyLight.shadow.camera.right = 12;
    this.keyLight.shadow.camera.top = 12;
    this.keyLight.shadow.camera.bottom = -12;
    this.keyLight.shadow.camera.near = 0.5;
    this.keyLight.shadow.camera.far = 35;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.035;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0x6f9dff, 1.0);
    this.rimLight.position.set(-9, 7, -10);
    this.scene.add(this.rimLight);

    this.warmLight = new THREE.PointLight(0xffb65c, 28, 17, 1.8);
    this.warmLight.position.set(-0.5, 5.2, 1.5);
    this.scene.add(this.warmLight);

    this.windowLight = new THREE.PointLight(0x78aaff, 10, 11, 1.8);
    this.windowLight.position.set(0.4, 3.4, -3.9);
    this.scene.add(this.windowLight);

    this.revealLight = new THREE.PointLight(0xffd67a, 0, 12, 1.5);
    this.revealLight.position.set(0, 5, 1);
    this.scene.add(this.revealLight);
  }

  buildBackdrop() {
    const count = 260;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const c = new THREE.Color();
    const tints = [0xffffff, 0xa9c7ff, 0xffe9b0, 0x92d9ff];
    for (let i = 0; i < count; i++) {
      positions[i * 3] = -26 + random() * 52;
      positions[i * 3 + 1] = -2 + random() * 25;
      positions[i * 3 + 2] = -18 - random() * 24;
      c.setHex(pick(tints));
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const stars = new THREE.Points(geometry, new THREE.PointsMaterial({
      size: 0.075, vertexColors: true, transparent: true, opacity: 0.8,
      depthWrite: false, fog: false,
    }));
    this.scene.add(stars);
  }

  buildFoundation() {
    const foundation = new THREE.Group();
    this.scene.add(foundation);
    foundation.add(boxMesh(15.35, 0.42, 11.35, mat(0x75644f, { rough: 0.9 }), 0, -0.53, 0));
    foundation.add(boxMesh(15.2, 0.16, 11.2, mat(0xd2b996, { rough: 0.82 }), 0, -0.12, 0));
    foundation.add(boxMesh(14.95, 0.12, 10.95, mat(0xa8845d, { rough: 0.9 }), 0, 0.01, 0));

    const planks = new VoxBatch();
    const plankColors = [0xc59e72, 0xd0ab7e, 0xbb9368, 0xd6b487, 0xc29b70, 0xcda777];
    for (let ix = 0; ix < 22; ix++) {
      const x = -7.03 + ix * 0.67;
      let z = -5.15;
      let segment = 0;
      while (z < 5.15) {
        const length = Math.min(1.45 + random() * 1.25, 5.15 - z);
        planks.add(x, 0.11, z + length / 2, plankColors[(ix + segment) % plankColors.length], 0.655, 0.12, Math.max(0.02, length - 0.025));
        z += length;
        segment++;
      }
    }
    planks.flush(foundation, { rough: 0.88 });
    foundation.add(boxMesh(15.35, 0.12, 0.14, mat(0xe2d5bf), 0, -0.02, 5.61));
    foundation.add(boxMesh(0.14, 0.12, 11.25, mat(0xe2d5bf), 7.61, -0.02, 0));
  }

  buildArchitecture() {
    const walls = new VoxBatch();
    const plaster = [0xe4e2dc, 0xeeeae2, 0xdadbd7, 0xe8e5de];
    for (let ix = 0; ix < 28; ix++) {
      const x = -6.75 + ix * 0.5;
      for (let iy = 0; iy < 12; iy++) {
        const y = 0.24 + iy * 0.46;
        walls.add(x, y, -5.03, pick(plaster), 0.49, 0.45, 0.34);
      }
    }
    for (let iz = 0; iz < 20; iz++) {
      const z = -4.75 + iz * 0.5;
      for (let iy = 0; iy < 12; iy++) {
        const y = 0.24 + iy * 0.46;
        walls.add(-7.03, y, z, pick(plaster), 0.34, 0.45, 0.49);
      }
    }
    walls.flush(this.scene, { rough: 0.96 });

    const trim = new VoxBatch();
    trim.add(0, 0.23, -4.79, 0xf7f4ec, 14.3, 0.22, 0.18);
    trim.add(-6.79, 0.23, 0, 0xf7f4ec, 0.18, 0.22, 10.2);
    trim.add(0, 1.48, -4.8, 0xf6f3ed, 14.3, 0.09, 0.17);
    trim.add(-6.79, 1.48, 0, 0xf6f3ed, 0.17, 0.09, 10.2);
    trim.add(6.92, 0.23, 0, 0xe8e5de, 0.25, 0.68, 10.2);
    trim.add(6.79, 0.9, 0, 0xf7f4ec, 0.5, 0.12, 10.2);
    trim.flush(this.scene, { rough: 0.9 });

    const ceiling = new THREE.Group();
    const grid = mat(0x3e474d, { metal: 0.35, rough: 0.55 });
    const gridLine = mat(0x707a7e, { metal: 0.45, rough: 0.45 });
    ceiling.add(boxMesh(14.6, 0.15, 1.35, grid, 0, 5.72, -4.55));
    ceiling.add(boxMesh(1.25, 0.15, 9.1, grid, -6.55, 5.72, 0.3));
    for (let i = 0; i < 24; i++) ceiling.add(boxMesh(0.035, 0.04, 1.35, gridLine, -6.9 + i * 0.6, 5.88, -4.55));
    for (let i = 0; i < 4; i++) ceiling.add(boxMesh(14.6, 0.04, 0.035, gridLine, 0, 5.88, -5.05 + i * 0.36));
    for (let i = 0; i < 16; i++) ceiling.add(boxMesh(1.25, 0.04, 0.035, gridLine, -6.55, 5.88, -4.1 + i * 0.58));
    [-3.8, 0, 3.8].forEach((x) => {
      ceiling.add(boxMesh(1.35, 0.05, 0.65, mat(0xf7f5df, { emissive: 0xfff4d6, glow: 0.8 }), x, 5.9, -4.52));
    });
    this.scene.add(ceiling);

    this.buildWindow();
    this.buildWallDecor();
    this.buildGarlands();
  }

  buildWindow() {
    const g = new THREE.Group();
    const frame = mat(0xf1f1eb, { rough: 0.62 });
    const skyMat = new THREE.MeshBasicMaterial({
      color: 0x173657, side: THREE.DoubleSide, transparent: true, opacity: 0.16, depthWrite: false,
    });
    const sky = boxMesh(5.8, 2.9, 0.06, skyMat, 0, 1.35, -0.12);
    sky.castShadow = false;
    sky.receiveShadow = false;
    g.add(sky);

    const skyline = new VoxBatch();
    for (let i = 0; i < 18; i++) {
      const h = 0.18 + random() * 0.5;
      skyline.add(-2.7 + i * 0.32, 1.4, -0.06, i % 2 ? 0x254c67 : 0x1c405b, 0.3, h, 0.05);
      if (i % 3 === 0) skyline.add(-2.7 + i * 0.32, 1.57, -0.02, 0xffd783, 0.06, 0.07, 0.03);
    }
    skyline.flush(g, { rough: 0.9 });
    g.add(boxMesh(6.05, 0.14, 0.26, frame, 0, 1.27, 0.02));
    g.add(boxMesh(6.05, 0.14, 0.26, frame, 0, 4.25, 0.02));
    [-2.95, -0.98, 0.98, 2.95].forEach((x) => g.add(boxMesh(0.13, 3.12, 0.24, frame, x, 1.27, 0.02)));
    g.add(boxMesh(5.8, 0.09, 0.18, frame, 0, 2.78, 0.04));
    g.add(boxMesh(6.25, 0.13, 0.72, mat(0xf3f0e7), 0, 1.22, 0.17));
    [-1.85, 1.8].forEach((x) => {
      g.add(boxMesh(0.5, 0.36, 0.42, mat(0xb58855), x, 1.35, 0.24));
      for (let i = 0; i < 5; i++) g.add(boxMesh(0.16, 0.35 + (i % 2) * 0.16, 0.16, mat(i % 2 ? 0x4d8354 : 0x3f7049), x - 0.25 + i * 0.12, 1.71, 0.24));
    });
    g.position.set(6.96, 0.24, -0.15);
    g.rotation.y = -Math.PI / 2;
    this.scene.add(g);

    this.snowData = [];
    for (let i = 0; i < 80; i++) {
      this.snowData.push({
        x: 6.74 + random() * 0.08,
        y: 1.85 + random() * 2.63,
        z: -2.9 + random() * 5.55,
        speed: 0.18 + random() * 0.4,
        drift: random() * Math.PI * 2,
      });
    }
    this.snowMesh = new THREE.InstancedMesh(UNIT, new THREE.MeshBasicMaterial({ color: 0xf4fbff }), this.snowData.length);
    this.snowMesh.frustumCulled = false;
    this.scene.add(this.snowMesh);
  }

  buildWallDecor() {
    const door = new THREE.Group();
    door.add(boxMesh(0.13, 3.55, 1.8, mat(0xb8875c, { rough: 0.75 }), -6.77, 0.24, 2.8));
    door.add(boxMesh(0.16, 3.75, 0.13, mat(0x8c674b), -6.68, 0.24, 1.83));
    door.add(boxMesh(0.16, 3.75, 0.13, mat(0x8c674b), -6.68, 0.24, 3.77));
    door.add(boxMesh(0.16, 0.14, 2.07, mat(0x8c674b), -6.68, 3.85, 2.8));
    door.add(boxMesh(0.12, 0.08, 0.35, mat(0xc4b590, { metal: 0.65 }), -6.62, 1.75, 2.15));
    this.scene.add(door);

    const frameColors = [0x6e8ca0, 0x9a765c, 0x747c9e];
    [-3.65, 0.15].forEach((z, i) => {
      const picture = new THREE.Group();
      picture.add(boxMesh(1.25, 1.45, 0.1, mat(0x8b725a), 0, 0, 0));
      picture.add(boxMesh(1.05, 1.25, 0.07, mat(0xe8e1d3), 0, 0.1, 0.07));
      picture.add(boxMesh(0.76, 0.68, 0.05, mat(frameColors[i]), 0, 0.38, 0.12));
      picture.add(boxMesh(0.32, 0.42, 0.04, mat(0xd7b38c), -0.18, 0.44, 0.16));
      picture.add(boxMesh(0.28, 0.5, 0.04, mat(0x526c70), 0.2, 0.39, 0.16));
      picture.position.set(-6.78, 2.75, z);
      picture.rotation.y = Math.PI / 2;
      this.scene.add(picture);
    });

    this.branding = new THREE.Group();
    const sign = textPanel(4.1, 2.05, (ctx, w, h) => {
      ctx.fillStyle = '#fbfbf7';
      ctx.fillRect(0, 0, w, h);
      const colors = ['#39a96b', '#2879b9', '#d94750'];
      for (let i = 0; i < 48; i++) {
        ctx.fillStyle = colors[Math.min(2, Math.floor(i / 16))];
        ctx.beginPath();
        ctx.arc(45 + (i % 16) * 15, 52 + Math.floor(i / 16) * 19, 5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#2879b9';
      ctx.font = '800 112px "Segoe UI", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('РШТ', 330, 130);
      ctx.font = '700 27px "Segoe UI", sans-serif';
      ctx.fillText('ШКОЛЬНЫЙ ТЕХНОПАРК', 570, 122);
      ctx.fillStyle = '#2879b9';
      ctx.fillRect(330, 165, w - 380, 4);
      ctx.fillStyle = '#39a96b';
      ctx.font = '700 38px "Segoe UI", sans-serif';
      ctx.fillText('ТАМ, ГДЕ ДЕТСКИЙ ИНТЕРЕС', 330, 240);
      ctx.fillStyle = '#d94750';
      ctx.fillText('ПРЕВРАЩАЕТСЯ В ПРОГРЕСС', 330, 292);
      const labels = ['Кванториум', 'Технопарк', 'Робототехника'];
      labels.forEach((label, i) => {
        ctx.fillStyle = colors[i];
        ctx.fillRect(330 + i * 205, 345, 190, 58);
        ctx.fillStyle = '#ffffff';
        ctx.font = '600 19px "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(label, 425 + i * 205, 381);
      });
    });
    sign.position.set(-6.76, 2.75, -1.55);
    sign.rotation.y = Math.PI / 2;
    this.branding.add(sign);
    this.branding.visible = false;
    this.scene.add(this.branding);
  }

  buildGarlands() {
    const cable = mat(0x88936f, { rough: 0.8 });
    for (let i = 0; i < 42; i++) {
      const x = -6.55 + i * 0.32;
      const y = 5.4 - Math.abs(Math.sin(i / 41 * Math.PI * 4)) * 0.35;
      const piece = boxMesh(0.35, 0.09, 0.09, cable, x, y, -4.66);
      this.scene.add(piece);
      this.tinsel.push(piece);
      if (i % 3 === 0) {
        const bulb = boxMesh(0.11, 0.14, 0.11, mat(0xd8cda9, { emissive: 0xd8cda9, glow: 0.4 }), x, y - 0.17, -4.58);
        bulb.castShadow = false;
        this.scene.add(bulb);
        this.garland.push({ mesh: bulb, phase: i * 0.7 });
      }
    }
    for (let i = 0; i < 29; i++) {
      const z = -4.5 + i * 0.32;
      const y = 5.38 - Math.abs(Math.sin(i / 28 * Math.PI * 3)) * 0.32;
      const piece = boxMesh(0.09, 0.09, 0.35, cable, -6.7, y, z);
      this.scene.add(piece);
      this.tinsel.push(piece);
      if (i % 3 === 0) {
        const bulb = boxMesh(0.11, 0.14, 0.11, mat(0xd8cda9, { emissive: 0xd8cda9, glow: 0.4 }), -6.61, y - 0.17, z);
        bulb.castShadow = false;
        this.scene.add(bulb);
        this.garland.push({ mesh: bulb, phase: i * 0.8 });
      }
    }
    this.roomDecor = new THREE.Group();
    this.scene.add(this.roomDecor);
  }

  buildRoomStyle(id) {
    const style = TREE_STYLES[id] || TREE_STYLES.grandma;
    clearGroup(this.roomDecor);
    this.branding.visible = id === 'patriots';
    this.garland.forEach((g, i) => {
      const c = style.colors[i % style.colors.length];
      g.mesh.material = mat(c, { emissive: c, glow: id === 'cyberpunk' ? 2.8 : 1.4, rough: 0.25 });
    });
    this.tinsel.forEach((piece, i) => {
      const c = id === 'office' ? (i % 2 ? 0xe8e0c8 : 0xd5e1e6) : style.colors[i % style.colors.length];
      piece.material = mat(c, { emissive: c, glow: id === 'cyberpunk' ? 1.7 : 0.18, rough: 0.65 });
    });
    this.setScreenStyle(id);

    const hang = (x, z, index, left = false) => {
      const y = 4.25 + (index % 2) * 0.3;
      this.roomDecor.add(boxMesh(0.025, 5.65 - y, 0.025, mat(0x9e967e), x, y + 0.45, z));
      let decoration;
      if (id === 'patriots') {
        decoration = makeGear(style.colors[index % 3], 0.32);
      } else if (id === 'food') {
        decoration = new THREE.Group();
        const c = index % 2 ? 0xd99042 : 0xb84b3f;
        decoration.add(boxMesh(0.48, 0.18, 0.16, mat(c), -0.12, 0, 0));
        decoration.add(boxMesh(0.48, 0.18, 0.16, mat(c), 0.12, 0.25, 0));
        decoration.add(boxMesh(0.18, 0.4, 0.16, mat(c), -0.3, 0.08, 0));
        decoration.add(boxMesh(0.18, 0.4, 0.16, mat(c), 0.3, 0.08, 0));
      } else if (id === 'office') {
        decoration = new THREE.Group();
        const note = boxMesh(0.58, 0.58, 0.035, mat(style.colors[index % style.colors.length]), 0, 0, 0);
        note.rotation.z = (index % 3 - 1) * 0.16;
        decoration.add(note);
        decoration.add(boxMesh(0.32, 0.035, 0.04, mat(0x82909a), 0, 0.25, 0.04));
        decoration.add(boxMesh(0.25, 0.035, 0.04, mat(0x82909a), -0.03, 0.14, 0.04));
      } else {
        decoration = new THREE.Group();
        const c = id === 'grandma' && index % 2 ? 0xd94750 : style.colors[index % style.colors.length];
        const starMat = mat(c, { emissive: c, glow: id === 'cyberpunk' ? 2.2 : 0.7, metal: 0.25 });
        const pattern = ['00100', '01110', '11111', '01110', '10101'];
        pattern.forEach((row, iy) => [...row].forEach((cell, ix) => {
          if (cell === '1') decoration.add(boxMesh(0.14, 0.14, 0.09, starMat, (ix - 2) * 0.13, (4 - iy) * 0.13, 0));
        }));
      }
      decoration.position.set(x, y, z + (left ? 0 : 0.08));
      if (left) decoration.rotation.y = Math.PI / 2;
      this.roomDecor.add(decoration);
    };
    [-4.8, -2.4, 0, 2.4, 4.8].forEach((x, i) => hang(x, -4.56, i));
    [-3.1, 0.1, 2.8].forEach((z, i) => hang(-6.55, z, i + 5, true));
    this.reveal(this.roomDecor);
  }

  setScreenStyle(id = 'archive') {
    if (!this.screenSurface) return;
    const old = this.screenSurface.material.map;
    this.screenSurface.material.map = screenTexture(id);
    this.screenSurface.material.needsUpdate = true;
    if (old) old.dispose();
  }

  buildFurniture() {
    const dark = mat(0x343c42, { rough: 0.65, metal: 0.25 });
    const metal = mat(0x8c9699, { rough: 0.45, metal: 0.65 });
    const cream = mat(0xddd2b8, { rough: 0.88 });
    const wood = mat(0x9b7958, { rough: 0.78 });

    const screen = new THREE.Group();
    screen.add(boxMesh(5.15, 2.9, 0.16, mat(0x60696d, { metal: 0.35 }), 0.3, 1.7, -4.72));
    this.screenSurface = new THREE.Mesh(new THREE.PlaneGeometry(4.88, 2.62), new THREE.MeshBasicMaterial({
      map: screenTexture(), toneMapped: false,
    }));
    this.screenSurface.position.set(0.3, 3.15, -4.61);
    screen.add(this.screenSurface);
    screen.add(boxMesh(5.35, 0.13, 0.28, metal, 0.3, 4.62, -4.67));
    [-2.75, 3.35].forEach((x) => {
      screen.add(boxMesh(0.48, 1.65, 0.48, dark, x, 0.24, -4.35));
      screen.add(boxMesh(0.29, 0.29, 0.035, mat(0x1a2228), x, 1.38, -4.09));
      screen.add(boxMesh(0.2, 0.2, 0.035, mat(0x1a2228), x, 0.8, -4.09));
    });
    this.scene.add(screen);
    this.scene.add(boxMesh(0.72, 1.12, 0.35, mat(0xe6e7e2), 3.65, 3.25, -4.66));

    const desk = new THREE.Group();
    desk.add(boxMesh(3.65, 0.14, 1.12, wood, 0, 1.0, 0));
    [[-1.55, -0.4], [1.55, -0.4], [-1.55, 0.4], [1.55, 0.4]].forEach(([x, z]) => desk.add(boxMesh(0.1, 1.0, 0.1, metal, x, 0, z)));
    [-0.9, 0.75].forEach((x, i) => {
      desk.add(boxMesh(1.0, 0.68, 0.1, dark, x, 1.45, -0.18));
      desk.add(boxMesh(0.86, 0.53, 0.035, mat(i ? 0x284758 : 0x233b4a, { emissive: 0x162e3d, glow: 0.45 }), x, 1.52, -0.11));
      desk.add(boxMesh(0.09, 0.35, 0.09, metal, x, 1.12, -0.18));
      desk.add(boxMesh(0.5, 0.06, 0.32, metal, x, 1.12, -0.05));
      desk.add(boxMesh(0.82, 0.045, 0.28, mat(0x51595c), x, 1.15, 0.32));
    });
    desk.add(boxMesh(0.48, 0.85, 0.75, dark, 1.35, 0.15, 0));
    desk.position.set(-4.55, 0.24, -3.95);
    this.scene.add(desk);

    const officeChair = new THREE.Group();
    officeChair.add(boxMesh(0.85, 0.18, 0.8, mat(0x537c9c), 0, 0.65, 0));
    officeChair.add(boxMesh(0.85, 1.05, 0.18, mat(0x537c9c), 0, 0.83, -0.34));
    officeChair.add(boxMesh(0.1, 0.62, 0.1, metal, 0, 0.08, 0));
    officeChair.add(boxMesh(1.0, 0.08, 0.1, metal, 0, 0, 0));
    officeChair.position.set(-4.55, 0.24, -4.55);
    this.scene.add(officeChair);

    const tripod = new THREE.Group();
    [-0.28, 0, 0.28].forEach((x, i) => {
      const leg = boxMesh(0.055, 1.65, 0.055, dark, x, 0, (i - 1) * 0.18);
      leg.rotation.z = (i - 1) * 0.17;
      tripod.add(leg);
    });
    tripod.add(boxMesh(0.18, 0.45, 0.18, metal, 0, 1.55, 0));
    tripod.add(boxMesh(0.55, 0.38, 0.35, dark, 0, 2.0, 0));
    tripod.add(boxMesh(0.22, 0.22, 0.35, mat(0x151d23), 0, 2.08, 0.28));
    tripod.position.set(-2.55, 0.24, -2.85);
    this.scene.add(tripod);

    const armchair = (x, z, rotation) => {
      const chair = new THREE.Group();
      chair.add(boxMesh(1.55, 0.48, 1.35, cream, 0, 0.22, 0));
      chair.add(boxMesh(1.55, 1.05, 0.35, cream, 0, 0.55, -0.53));
      chair.add(boxMesh(0.28, 0.72, 1.38, cream, -0.76, 0.35, 0));
      chair.add(boxMesh(0.28, 0.72, 1.38, cream, 0.76, 0.35, 0));
      chair.add(boxMesh(1.15, 0.18, 1.0, mat(0xe9dfc7), 0, 0.7, 0.08));
      [[-0.55, -0.42], [0.55, -0.42], [-0.55, 0.42], [0.55, 0.42]].forEach(([cx, cz]) => chair.add(boxMesh(0.12, 0.22, 0.12, wood, cx, 0, cz)));
      chair.position.set(x, 0.24, z);
      chair.rotation.y = rotation;
      this.scene.add(chair);
    };
    armchair(5.35, 1.2, -Math.PI / 2);
    armchair(5.35, 3.25, -Math.PI / 2);
    armchair(-5.35, 3.85, Math.PI / 2);

    const plant = (x, z, scale = 1) => {
      const pot = new THREE.Group();
      pot.add(boxMesh(0.65, 0.65, 0.65, mat(0xa87c55), 0, 0, 0));
      for (let i = 0; i < 8; i++) {
        const a = i / 8 * Math.PI * 2;
        const leaf = boxMesh(0.25, 0.85, 0.16, mat(i % 2 ? 0x44794c : 0x36673f), Math.cos(a) * 0.25, 0.65, Math.sin(a) * 0.25);
        leaf.rotation.z = Math.cos(a) * 0.35;
        pot.add(leaf);
      }
      pot.position.set(x, 0.24, z);
      pot.scale.setScalar(scale);
      this.scene.add(pot);
    };
    plant(6.05, 4.25, 1.25);
    plant(-6.0, 4.35, 0.85);
  }

  buildTree() {
    this.tree = new THREE.Group();
    this.tree.position.set(4.65, 0.24, -3.0);
    this.tree.scale.setScalar(0.82);
    this.scene.add(this.tree);
    const trunk = mat(0x65402b, { rough: 0.95 });
    this.tree.add(boxMesh(0.58, 1.0, 0.58, trunk, 0, 0, 0));
    this.tree.add(boxMesh(1.3, 0.16, 1.3, mat(0x6b4934), 0, 0, 0));

    const branches = new VoxBatch();
    const greens = [0x174c3c, 0x1d5d43, 0x246b48, 0x2e7950, 0x356f4b, 0x1b543f];
    const step = 0.4;
    for (let layer = 0; layer < TREE.layers; layer++) {
      const radius = treeRadius(layer);
      const y = TREE.baseY + layer * TREE.layerHeight;
      for (let ix = -5; ix <= 5; ix++) {
        for (let iz = -5; iz <= 5; iz++) {
          const x = ix * step;
          const z = iz * step;
          const distance = Math.sqrt(x * x + z * z);
          const edgeNoise = ((ix * 17 + iz * 31 + layer * 13) % 7) * 0.025;
          if (distance <= radius + edgeNoise && !(distance > radius - 0.25 && random() < 0.16)) {
            const colorIndex = Math.min(greens.length - 1, Math.floor(random() * greens.length + (ix < 0 ? 0.4 : 0)));
            branches.add(x, y, z, greens[colorIndex], 0.398, 0.308, 0.398);
          }
        }
      }
    }
    branches.flush(this.tree, { rough: 0.94 });
    this.treeDecor = new THREE.Group();
    this.tree.add(this.treeDecor);
  }

  buildTreeStyle(id) {
    const style = TREE_STYLES[id] || TREE_STYLES.grandma;
    clearGroup(this.treeDecor);
    this.treeLights = [];
    this.starGroup = null;
    this.treeRing = null;
    this.buildRoomStyle(id);

    for (let i = 0; i < 58; i++) {
      const layer = 1 + (i * 7) % (TREE.layers - 2);
      const angle = i * 2.39996;
      const radius = treeRadius(layer) + 0.16;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      const y = TREE.baseY + 0.08 + layer * TREE.layerHeight;
      const c = style.colors[i % style.colors.length];
      const size = 0.18 + (i % 3) * 0.035;
      this.treeDecor.add(boxMesh(size, size, size, mat(c, { emissive: c, glow: style.glow, metal: style.metal, rough: style.rough }), x, y, z));
      this.treeDecor.add(boxMesh(size * 0.35, 0.07, size * 0.35, mat(0xd7b66a, { metal: 0.7, rough: 0.3 }), x, y + size, z));
    }

    for (let i = 0; i < 125; i++) {
      const t = i / 124;
      const y = 0.95 + t * 4.05;
      const layer = (y - TREE.baseY) / TREE.layerHeight;
      const radius = Math.max(0.34, treeRadius(layer) + 0.07);
      const angle = t * Math.PI * 10.5;
      const c = i % 5 === 0 ? style.colors[i % style.colors.length] : 0xffd77a;
      const light = boxMesh(0.085, 0.085, 0.085, mat(c, { emissive: c, glow: 2.4, rough: 0.2 }), Math.cos(angle) * radius, y, Math.sin(angle) * radius);
      light.castShadow = false;
      light.userData.phase = i * 0.45;
      this.treeDecor.add(light);
      this.treeLights.push(light);
    }

    if (id === 'office') {
      for (let i = 0; i < 14; i++) {
        const y = 1.0 + (i % 5) * 0.72;
        const r = treeRadius((y - TREE.baseY) / TREE.layerHeight) + 0.03;
        const note = boxMesh(0.28, 0.25, 0.035, mat(i % 2 ? 0xffe477 : 0xe9f0f2), Math.sin(i * 2.1) * r, y, Math.cos(i * 2.1) * r);
        note.rotation.y = i * 2.1;
        this.treeDecor.add(note);
      }
    }
    if (id === 'food') {
      for (let i = 0; i < 10; i++) {
        const a = i * 2.4;
        const y = 1.1 + (i % 4) * 0.63;
        const r = 1.9 - (y - 1) * 0.35;
        this.treeDecor.add(boxMesh(0.11, 0.34, 0.11, mat(0xf4ede0), Math.cos(a) * r, y, Math.sin(a) * r));
        this.treeDecor.add(boxMesh(0.12, 0.1, 0.12, mat(0xd94b52), Math.cos(a) * r, y + 0.12, Math.sin(a) * r));
      }
    }
    if (id === 'patriots') {
      for (let i = 0; i < 11; i++) {
        const a = i * 2.4 + 0.25;
        const y = 1.15 + (i % 5) * 0.68;
        const r = treeRadius((y - TREE.baseY) / TREE.layerHeight) + 0.24;
        const gear = makeGear(style.colors[i % 3], 0.2 + (i % 2) * 0.05);
        gear.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
        gear.rotation.y = Math.PI / 2 - a;
        this.treeDecor.add(gear);
      }
      for (let i = 0; i < 5; i++) {
        const a = i * 1.35 + 0.6;
        const y = 1.35 + i * 0.58;
        const r = treeRadius((y - TREE.baseY) / TREE.layerHeight) + 0.28;
        const robot = new THREE.Group();
        robot.add(boxMesh(0.3, 0.3, 0.16, mat(0xe9f3f6, { metal: 0.4 }), 0, 0, 0));
        robot.add(boxMesh(0.36, 0.28, 0.18, mat(style.colors[i % 3], { metal: 0.35 }), 0, 0.34, 0));
        [-0.09, 0.09].forEach((x) => robot.add(boxMesh(0.055, 0.055, 0.03, mat(0x26333d), x, 0.47, 0.1)));
        robot.add(boxMesh(0.035, 0.15, 0.035, mat(0x859ba5, { metal: 0.7 }), 0, 0.62, 0));
        robot.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
        robot.rotation.y = Math.PI / 2 - a;
        this.treeDecor.add(robot);
      }
    }

    const star = new THREE.Group();
    const starMat = mat(style.star, { emissive: style.star, glow: 2.6, metal: 0.35, rough: 0.25 });
    const pattern = ['0001000', '0011100', '1111111', '0111110', '0011100', '0110110', '1100011'];
    pattern.forEach((row, iy) => {
      [...row].forEach((cell, ix) => {
        if (cell === '1') star.add(boxMesh(0.14, 0.14, 0.14, starMat, (ix - 3) * 0.13, (6 - iy) * 0.13, 0));
      });
    });
    star.position.set(0, TREE.baseY + (TREE.layers - 1) * TREE.layerHeight + 0.2, 0);
    star.rotation.y = 0.5;
    if (id === 'patriots') {
      const orbitMat = mat(0x72d9ff, { emissive: 0x72d9ff, glow: 2.2, metal: 0.4 });
      for (let i = 0; i < 3; i++) {
        const orbit = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.035, 4, 28), orbitMat);
        orbit.position.y = 0.4;
        orbit.rotation.set(i === 0 ? Math.PI / 2 : 0, i * Math.PI / 3, i * Math.PI / 3);
        star.add(orbit);
      }
    }
    this.treeDecor.add(star);
    this.starGroup = star;
    this.treeStarLight = new THREE.PointLight(style.star, 16, 6, 1.7);
    this.treeStarLight.position.set(0, TREE.baseY + (TREE.layers - 1) * TREE.layerHeight + 0.65, 0);
    this.treeDecor.add(this.treeStarLight);

    if (id === 'cyberpunk') {
      const ring = new THREE.Group();
      const ringMat = mat(0xff3dcf, { emissive: 0xff3dcf, glow: 2.4, rough: 0.2 });
      for (let i = 0; i < 32; i++) {
        const a = (i / 32) * Math.PI * 2;
        ring.add(boxMesh(0.16, 0.1, 0.16, ringMat, Math.cos(a) * 2.3, 0, Math.sin(a) * 2.3));
      }
      ring.position.y = 1.55;
      this.treeDecor.add(ring);
      this.treeRing = ring;
    }

    const giftColors = [...style.colors, 0xbd3f4d, 0x497a78];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.35;
      const r = 1.25 + (i % 3) * 0.38;
      const w = 0.42 + (i % 3) * 0.12;
      const h = 0.35 + (i % 2) * 0.2;
      const gift = new THREE.Group();
      gift.add(boxMesh(w, h, w, mat(giftColors[i % giftColors.length], { rough: 0.55 }), 0, 0, 0));
      gift.add(boxMesh(w + 0.025, h + 0.025, 0.075, mat(0xf1d18a, { metal: 0.2 }), 0, -0.01, 0));
      gift.add(boxMesh(0.075, h + 0.025, w + 0.025, mat(0xf1d18a, { metal: 0.2 }), 0, -0.01, 0));
      gift.add(boxMesh(w + 0.06, 0.07, w + 0.06, mat(giftColors[i % giftColors.length]), 0, h, 0));
      gift.add(boxMesh(0.2, 0.11, 0.09, mat(0xf1d18a), -0.09, h + 0.07, 0));
      gift.add(boxMesh(0.2, 0.11, 0.09, mat(0xf1d18a), 0.09, h + 0.07, 0));
      gift.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
      gift.rotation.y = a + 0.4;
      this.treeDecor.add(gift);
    }
    this.reveal(this.treeDecor);
  }

  buildTable() {
    this.table = new THREE.Group();
    this.table.position.set(0, 0.24, -0.2);
    this.scene.add(this.table);
    const metal = mat(0x929b9d, { rough: 0.42, metal: 0.65 });
    const cream = mat(0xddd2b8, { rough: 0.88 });
    const wood = mat(0x9b7958, { rough: 0.75 });
    this.table.add(boxMesh(2.55, 0.18, 5.5, mat(0xe5e2da, { rough: 0.72 }), 0, 1.0, 0));
    this.table.add(boxMesh(2.62, 0.055, 5.57, mat(0xf4f1e9, { rough: 0.96 }), 0, 1.18, 0));
    [[-1.02, -2.25], [1.02, -2.25], [-1.02, 2.25], [1.02, 2.25]].forEach(([x, z]) => this.table.add(boxMesh(0.12, 1.0, 0.12, metal, x, 0, z)));
    this.table.add(boxMesh(0.12, 0.12, 4.5, metal, 0, 0.35, 0));

    const porcelain = mat(0xf1eee5, { rough: 0.3 });
    const cutlery = mat(0xc6c9c4, { metal: 0.75, rough: 0.25 });
    [-1.9, -0.95, 0, 0.95, 1.9].forEach((z, i) => {
      [-0.82, 0.82].forEach((x, side) => {
        this.table.add(boxMesh(0.55, 0.04, 0.62, porcelain, x, 1.24, z));
        this.table.add(boxMesh(0.38, 0.02, 0.43, mat(0xdde2dd, { rough: 0.4 }), x, 1.28, z));
        this.table.add(boxMesh(0.035, 0.03, 0.48, cutlery, x + (side ? 0.36 : -0.36), 1.25, z));
        this.table.add(boxMesh(0.13, 0.24, 0.13, mat((i + side) % 2 ? 0x9fb6b4 : 0xd0b47e, { transparent: true, opacity: 0.78, rough: 0.2 }), x + (side ? -0.32 : 0.32), 1.25, z - 0.32));
      });
    });

    const chairPositions = [];
    [-2, -1, 0, 1, 2].forEach((z) => {
      chairPositions.push([-1.72, z, Math.PI / 2], [1.72, z, -Math.PI / 2]);
    });
    chairPositions.push([0, -3.15, 0], [0, 3.15, Math.PI]);
    chairPositions.forEach(([x, z, ry]) => {
      const chair = new THREE.Group();
      chair.add(boxMesh(0.82, 0.14, 0.76, cream, 0, 0.62, 0));
      [[-0.32, -0.27], [0.32, -0.27], [-0.32, 0.27], [0.32, 0.27]].forEach(([cx, cz]) => chair.add(boxMesh(0.07, 0.62, 0.07, metal, cx, 0, cz)));
      chair.add(boxMesh(0.82, 0.76, 0.13, cream, 0, 0.82, -0.32));
      chair.add(boxMesh(0.07, 0.76, 0.07, metal, -0.36, 0.62, -0.32));
      chair.add(boxMesh(0.07, 0.76, 0.07, metal, 0.36, 0.62, -0.32));
      chair.add(boxMesh(0.95, 0.07, 0.09, wood, 0, 1.03, -0.3));
      chair.position.set(x, 0, z);
      chair.rotation.y = ry;
      this.table.add(chair);
    });

    this.dishes = new THREE.Group();
    this.table.add(this.dishes);
  }

  dish(w, h, d, color, x, z, y = 0, opts = {}) {
    const mesh = boxMesh(d * 1.15, h, w * 1.35, mat(color, opts), z * 1.12, 1.27 + y, x * 1.38);
    mesh.rotation.y = (opts.rotY || 0) + Math.PI / 2;
    this.dishes.add(mesh);
    return mesh;
  }

  buildTableStyle(id) {
    clearGroup(this.dishes);
    if (id === 'newyear') {
      this.dish(1.05, 0.22, 0.82, 0x315d68, 0, 0.05, 0, { rough: 0.35 });
      this.dish(0.9, 0.16, 0.68, 0xe1d4ad, 0, 0.05, 0.22);
      for (let i = 0; i < 20; i++) {
        const c = [0x7c9b45, 0xd77a63, 0xe6d49a, 0xb5a05d][i % 4];
        this.dish(0.13, 0.1, 0.13, c, -0.35 + (i % 5) * 0.17, -0.18 + Math.floor(i / 5) * 0.14, 0.37 + (i % 2) * 0.04);
      }
      this.dish(0.85, 0.18, 0.58, 0x8b5a37, -1.25, 0.15);
      for (let i = 0; i < 7; i++) this.dish(0.19, 0.18, 0.19, 0xf28c35, -1.52 + (i % 4) * 0.18, 0.02 + Math.floor(i / 4) * 0.22, 0.18 + (i % 2) * 0.1);
      [0.9, 1.35].forEach((x, i) => {
        this.dish(0.19, 0.62, 0.19, i ? 0x315f4b : 0x876b35, x, -0.15, 0, { metal: 0.25, rough: 0.3 });
        this.dish(0.1, 0.18, 0.1, 0xc9a95b, x, -0.15, 0.62, { metal: 0.65 });
      });
      this.dish(0.62, 0.14, 0.55, 0xd9d5c8, 1.1, 0.55);
      this.dish(0.5, 0.22, 0.43, 0x9e493e, 1.1, 0.55, 0.14);
    } else if (id === 'deadline') {
      this.dish(1.25, 0.09, 1.1, 0xc8935d, 0.35, 0, 0, { rotY: 0.12 });
      this.dish(1.05, 0.08, 0.92, 0xe2b26f, 0.35, 0, 0.09, { rotY: 0.12 });
      for (let i = 0; i < 14; i++) this.dish(0.13, 0.06, 0.13, i % 3 ? 0xc94e42 : 0xe5cf63, -0.05 + (i % 5) * 0.19, -0.32 + Math.floor(i / 5) * 0.2, 0.18);
      for (let i = 0; i < 3; i++) {
        const x = -1.45 + i * 0.35;
        this.dish(0.28, 0.38, 0.28, [0xe0a73c, 0xc64d4d, 0x4b7f9e][i], x, 0.45);
        this.dish(0.31, 0.06, 0.31, 0xeee4d4, x, 0.45, 0.38);
      }
      for (let i = 0; i < 4; i++) {
        this.dish(0.14, 0.4, 0.14, 0xbcc7ca, 1.25 + (i % 2) * 0.23, -0.5 + Math.floor(i / 2) * 0.3, 0, { metal: 0.8 });
        this.dish(0.15, 0.15, 0.15, [0x49c7c0, 0xcc4c64][i % 2], 1.25 + (i % 2) * 0.23, -0.5 + Math.floor(i / 2) * 0.3, 0.13);
      }
    } else if (id === 'monday') {
      this.dish(0.85, 0.15, 0.65, 0x78837a, -0.6, 0.1);
      this.dish(0.68, 0.12, 0.5, 0xa78958, -0.6, 0.1, 0.15);
      for (let i = 0; i < 4; i++) {
        const x = 0.65 + (i % 2) * 0.42;
        const z = -0.3 + Math.floor(i / 2) * 0.5;
        this.dish(0.38, 0.09, 0.3, 0xe3cfaa, x, z, 0, { rotY: i * 0.2 });
        this.dish(0.34, 0.045, 0.27, 0x7f9b57, x, z, 0.09, { rotY: i * 0.2 });
      }
      this.dish(0.45, 0.42, 0.42, 0x3f4946, -1.45, -0.35);
      this.dish(0.18, 0.12, 0.16, 0x3f4946, -1.15, -0.35, 0.2);
      this.dish(0.22, 0.25, 0.22, 0xb84b4b, 1.45, 0.45);
    } else if (id === 'catering') {
      this.dish(1.0, 0.1, 1.0, 0xd1b06a, 0, 0, 0, { metal: 0.45 });
      this.dish(0.85, 0.28, 0.85, 0xf0d6d4, 0, 0, 0.1);
      this.dish(0.65, 0.25, 0.65, 0xd98e9f, 0, 0, 0.38);
      this.dish(0.43, 0.22, 0.43, 0xf2dddd, 0, 0, 0.63);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        this.dish(0.1, 0.1, 0.1, 0xc84555, Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0.68);
      }
      for (let i = 0; i < 8; i++) {
        const x = -1.5 + (i % 4) * 0.32;
        const z = -0.55 + Math.floor(i / 4) * 0.85;
        this.dish(0.25, 0.08, 0.25, 0xd9b67a, x, z);
        this.dish(0.12, 0.1, 0.12, i % 2 ? 0x6e9b62 : 0xb64e4e, x, z, 0.08);
      }
      this.dish(0.85, 0.1, 0.6, 0xe5dfd2, 1.3, 0.25);
      for (let i = 0; i < 6; i++) this.dish(0.17, 0.17, 0.17, [0xf28c35, 0x8cad52, 0xc74c55][i % 3], 1.05 + (i % 3) * 0.24, 0.1 + Math.floor(i / 3) * 0.27, 0.1);
    }
    this.reveal(this.dishes);
  }

  makeVoxelGuest(opts = {}) {
    const g = new THREE.Group();
    const metal = !!opts.metal;
    const shirt = mat(metal ? 0xaebdcf : opts.shirt, { rough: metal ? 0.25 : 0.85, metal: metal ? 0.8 : 0 });
    const pants = mat(metal ? 0x6f8298 : (opts.pants || 0x35465a), { rough: 0.8, metal: metal ? 0.7 : 0 });
    const skin = mat(metal ? 0xb9c9d5 : 0xe7b58d, { rough: metal ? 0.25 : 0.78, metal: metal ? 0.8 : 0 });
    const shoes = mat(metal ? 0x526477 : 0x302b31, { rough: 0.75, metal: metal ? 0.6 : 0 });
    g.add(boxMesh(0.25, 0.16, 0.38, shoes, -0.15, 0, 0.06));
    g.add(boxMesh(0.25, 0.16, 0.38, shoes, 0.15, 0, 0.06));
    g.add(boxMesh(0.21, 0.5, 0.24, pants, -0.14, 0.16, 0));
    g.add(boxMesh(0.21, 0.5, 0.24, pants, 0.14, 0.16, 0));
    g.add(boxMesh(0.6, 0.68, 0.36, shirt, 0, 0.66, 0));
    const leftArm = boxMesh(0.18, 0.6, 0.23, shirt, -0.4, 0.7, 0);
    const rightArm = boxMesh(0.18, 0.6, 0.23, shirt, 0.4, 0.7, 0);
    g.add(leftArm, rightArm);
    g.userData.arms = [leftArm, rightArm];
    g.add(boxMesh(0.5, 0.46, 0.46, skin, 0, 1.36, 0));
    g.add(boxMesh(0.08, 0.09, 0.07, skin, 0, 1.48, 0.25));
    const eyes = metal ? mat(0x42fff2, { emissive: 0x42fff2, glow: 2 }) : mat(0x292733);
    g.add(boxMesh(0.065, 0.065, 0.035, eyes, -0.12, 1.62, 0.235));
    g.add(boxMesh(0.065, 0.065, 0.035, eyes, 0.12, 1.62, 0.235));
    if (!metal) {
      for (let i = 0; i < 3; i++) g.add(boxMesh(0.055, 0.055, 0.025, mat(0xe6c58c), 0, 0.86 + i * 0.15, 0.19));
      g.add(boxMesh(0.52, 0.14, 0.48, mat(opts.hair || 0x49352d), 0, 1.82, -0.01));
      g.add(boxMesh(0.5, 0.24, 0.12, mat(opts.hair || 0x49352d), 0, 1.6, -0.2));
    }
    if (opts.scarf) {
      g.add(boxMesh(0.64, 0.17, 0.4, mat(opts.scarf), 0, 1.28, 0));
      g.add(boxMesh(0.16, 0.43, 0.09, mat(opts.scarf), 0.17, 0.94, 0.22));
    }
    if (opts.hat) {
      const hat = mat(opts.hat);
      g.add(boxMesh(0.58, 0.13, 0.55, mat(0xf0e5d0), 0, 1.84, 0));
      g.add(boxMesh(0.46, 0.25, 0.44, hat, 0, 1.97, 0));
      g.add(boxMesh(0.28, 0.2, 0.28, hat, -0.08, 2.22, 0));
      g.add(boxMesh(0.14, 0.14, 0.14, mat(0xf0e5d0), -0.15, 2.4, 0));
    }
    if (metal) {
      g.add(boxMesh(0.05, 0.22, 0.05, shirt, 0, 1.82, 0));
      g.add(boxMesh(0.11, 0.11, 0.11, mat(0xff5377, { emissive: 0xff5377, glow: 2 }), 0, 2.04, 0));
    }
    return g;
  }

  buildGuests(id) {
    clearGroup(this.guestsGroup);
    this.figureList = [];
    const add = (fig, index, scale = 1) => {
      const spot = GUEST_SPOTS[index];
      fig.position.set(spot[0], 0.29, spot[1]);
      fig.scale.setScalar(scale);
      fig.lookAt(0.2, 0.29, 0.5);
      this.guestsGroup.add(fig);
      this.figureList.push(fig);
    };
    let defs;
    if (id === 'family') {
      defs = [
        { shirt: 0xd97a64, scarf: 0xefe1c2, hair: 0x4a342a },
        { shirt: 0x6f9e8b, scarf: 0xefe1c2, hair: 0x8b603d },
        { shirt: 0xe0b967, scarf: 0xb83d49, hair: 0x2e2b32 },
        { shirt: 0x6b94b5, scarf: 0xe9ddc7, hair: 0xa87950 },
      ];
    } else if (id === 'friends') {
      defs = [
        { shirt: 0xd94e58, hair: 0x292733 }, { shirt: 0xe2ae45, hair: 0x835738 },
        { shirt: 0x4e9fc4, hair: 0x49352d }, { shirt: 0x9a65b3, hair: 0xac7d55 },
        { shirt: 0x54b795, hair: 0x292733 }, { shirt: 0xd88354, hair: 0x49352d },
      ];
    } else if (id === 'fairy') {
      defs = [
        { shirt: 0x318e72, hat: 0xc53e4a }, { shirt: 0xbc414c, hat: 0x318e72 },
        { shirt: 0xd5a84b, scarf: 0xb83d49 }, { shirt: 0x8c5db1, hat: 0xd5a84b },
        { shirt: 0x397a5c, hat: 0xc53e4a },
      ];
    } else {
      defs = Array.from({ length: 6 }, () => ({ metal: true }));
    }
    defs.forEach((def, i) => add(this.makeVoxelGuest(def), i, id === 'fairy' ? 0.82 : 0.92));

    if (id === 'fairy') {
      const snowman = new THREE.Group();
      const snow = mat(0xe9f3f5, { rough: 0.7 });
      snowman.add(boxMesh(0.9, 0.72, 0.85, snow, 0, 0, 0));
      snowman.add(boxMesh(0.68, 0.6, 0.65, snow, 0, 0.72, 0));
      snowman.add(boxMesh(0.5, 0.46, 0.48, snow, 0, 1.32, 0));
      snowman.add(boxMesh(0.1, 0.1, 0.34, mat(0xef8538), 0, 1.51, 0.35));
      [-0.12, 0.12].forEach((x) => snowman.add(boxMesh(0.065, 0.065, 0.04, mat(0x26313a), x, 1.66, 0.25)));
      snowman.add(boxMesh(0.62, 0.13, 0.6, mat(0x354657, { metal: 0.4 }), 0, 1.78, 0));
      snowman.add(boxMesh(0.45, 0.36, 0.43, mat(0x354657, { metal: 0.4 }), 0, 1.91, 0));
      snowman.position.set(-5.3, 0.28, 0.1);
      this.guestsGroup.add(snowman);
      this.figureList.push(snowman);
    }
    this.reveal(this.guestsGroup);
  }

  buildEffects() {
    this.disco = new THREE.Group();
    this.discoBall = new THREE.Group();
    const silver = mat(0xcbd5e4, { metal: 0.95, rough: 0.16 });
    for (let x = -2; x <= 2; x++) {
      for (let y = -2; y <= 2; y++) {
        for (let z = -2; z <= 2; z++) {
          if (x * x + y * y + z * z <= 6 && x * x + y * y + z * z >= 2) {
            this.discoBall.add(boxMesh(0.18, 0.18, 0.18, silver, x * 0.16, y * 0.16, z * 0.16));
          }
        }
      }
    }
    this.discoBall.position.set(0, 5.05, 1.8);
    this.disco.add(this.discoBall);
    this.disco.add(boxMesh(0.045, 0.85, 0.045, silver, 0, 5.45, 1.8));
    this.beams = [];
    [0x8b5cff, 0x00e5e0, 0xff3dcf].forEach((c, i) => {
      const beam = new THREE.Mesh(new THREE.ConeGeometry(0.85, 5.2, 4, 1, true), new THREE.MeshBasicMaterial({
        color: c, transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending,
        depthWrite: false, side: THREE.DoubleSide,
      }));
      beam.position.set(0, 2.6, 1.8);
      beam.rotation.z = (i - 1) * 0.45;
      this.disco.add(beam);
      this.beams.push(beam);
    });
    this.discoLight1 = new THREE.PointLight(0x8b5cff, 20, 15, 1.7);
    this.discoLight2 = new THREE.PointLight(0x00e5e0, 20, 15, 1.7);
    this.disco.add(this.discoLight1, this.discoLight2);
    this.discoLight1.position.set(-3, 4, 0);
    this.discoLight2.position.set(3, 4, 0);
    const tileColors = [0x8b5cff, 0x00e5e0, 0xff3dcf, 0x72ff7d];
    for (let ix = 0; ix < 5; ix++) {
      for (let iz = 0; iz < 3; iz++) {
        const c = tileColors[(ix + iz) % 4];
        const material = new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.5, roughness: 0.35 });
        this.tileMats.push(material);
        this.disco.add(boxMesh(0.62, 0.075, 0.52, material, (ix - 2) * 0.68, 0.31, 3.75 + (iz - 1) * 0.56));
      }
    }
    this.disco.visible = false;
    this.effects.add(this.disco);

    this.notes = new THREE.Group();
    const noteMat = mat(0xffd77a, { emissive: 0xffd77a, glow: 1.8 });
    for (let i = 0; i < 12; i++) {
      const note = new THREE.Group();
      note.add(boxMesh(0.17, 0.13, 0.14, noteMat, 0, 0, 0));
      note.add(boxMesh(0.055, 0.38, 0.055, noteMat, 0.11, 0.12, 0));
      note.add(boxMesh(0.14, 0.07, 0.055, noteMat, 0.17, 0.43, 0));
      note.position.set(-5 + random() * 10, 1 + random() * 3.5, -1 + random() * 3);
      note.userData.speed = 0.35 + random() * 0.45;
      note.userData.phase = random() * 6;
      this.notes.add(note);
      this.noteMeshes.push(note);
    }
    this.notes.visible = false;
    this.effects.add(this.notes);

    this.karaoke = new THREE.Group();
    this.karaoke.add(boxMesh(1.65, 1.05, 0.18, mat(0x202b3b, { metal: 0.35 }), 0, 1.2, 0));
    this.karaoke.add(boxMesh(1.43, 0.83, 0.06, mat(0x173f52, { emissive: 0x173f52, glow: 0.6 }), 0, 1.31, 0.12));
    for (let i = 0; i < 7; i++) {
      const c = i % 2 ? 0xff5d9e : 0x55e5dd;
      this.karaoke.add(boxMesh(0.11, 0.12 + (i % 4) * 0.11, 0.04, mat(c, { emissive: c, glow: 1.4 }), -0.48 + i * 0.16, 1.42, 0.17));
    }
    this.karaoke.add(boxMesh(0.12, 1.2, 0.12, mat(0x4c5863, { metal: 0.7 }), 0, 0, 0));
    this.karaoke.position.set(5.7, 0.25, -0.2);
    this.karaoke.rotation.y = -0.5;
    this.karaoke.visible = false;
    this.effects.add(this.karaoke);

    this.board = new THREE.Group();
    const dice = mat(0xf0eee7, { rough: 0.3 });
    [[-0.2, 0.35], [0.12, 0.65]].forEach(([x, z], i) => {
      const die = boxMesh(0.25, 0.25, 0.25, dice, x, 1.51, z);
      die.rotation.y = i * 0.6;
      this.board.add(die);
      this.board.add(boxMesh(0.05, 0.02, 0.05, mat(0x30303a), x, 1.76, z));
    });
    [0xc84b55, 0x4d85a5, 0xe0ad45].forEach((c, i) => {
      const card = boxMesh(0.34, 0.025, 0.46, mat(c), -0.55 + i * 0.06, 1.51 + i * 0.028, -0.65 + i * 0.04);
      card.rotation.y = 0.25 + i * 0.3;
      this.board.add(card);
    });
    this.board.visible = false;
    this.effects.add(this.board);

    this.lamp = new THREE.Group();
    const lampMetal = mat(0x665443, { metal: 0.5, rough: 0.45 });
    this.lamp.add(boxMesh(0.55, 0.12, 0.55, lampMetal, 0, 0, 0));
    this.lamp.add(boxMesh(0.1, 1.8, 0.1, lampMetal, 0, 0.12, 0));
    this.lamp.add(boxMesh(0.75, 0.18, 0.75, mat(0xd99c55, { emissive: 0xd99c55, glow: 0.7 }), 0, 1.92, 0));
    this.lamp.add(boxMesh(0.58, 0.4, 0.58, mat(0xe5b568, { emissive: 0xe5b568, glow: 0.9 }), 0, 2.1, 0));
    this.lamp.add(boxMesh(0.4, 0.12, 0.4, mat(0xf0ca82, { emissive: 0xf0ca82, glow: 1 }), 0, 2.5, 0));
    this.lampLight = new THREE.PointLight(0xffb75e, 28, 9, 1.7);
    this.lampLight.position.y = 2.1;
    this.lamp.add(this.lampLight);
    this.lamp.position.set(-3.3, 0.24, 3.45);
    this.lamp.visible = false;
    this.effects.add(this.lamp);
  }

  buildAtmosphere() {
    const count = 55;
    this.dustData = [];
    this.dustMesh = new THREE.InstancedMesh(UNIT, new THREE.MeshBasicMaterial({
      color: 0xffd795, transparent: true, opacity: 0.34, depthWrite: false,
    }), count);
    this.dustMesh.frustumCulled = false;
    for (let i = 0; i < count; i++) {
      this.dustData.push({ x: -6 + random() * 12, y: 0.7 + random() * 4.7, z: -4 + random() * 8, phase: random() * 8 });
    }
    this.scene.add(this.dustMesh);
  }

  applyFun(id) {
    this.funChoice = id;
    this.disco.visible = id === 'dancefloor';
    this.notes.visible = id === 'karaoke';
    this.karaoke.visible = id === 'karaoke';
    this.board.visible = id === 'boardgames';
    this.lamp.visible = id === 'quiet';
    const quiet = id === 'quiet';
    this.ambient.intensity = quiet ? 0.25 : 0.38;
    this.hemi.intensity = quiet ? 0.6 : 0.85;
    this.warmLight.intensity = quiet ? 20 : 28;
    const selected = id === 'dancefloor' ? this.disco : id === 'karaoke' ? this.karaoke : id === 'quiet' ? this.lamp : this.board;
    this.reveal(selected);
  }

  reveal(group) {
    group.scale.setScalar(0.001);
    this.reveals.push({ group, time: 0 });
    this.revealPulse = 1;
  }

  setStage(stageIndex, phase) {
    this.stageIndex = stageIndex;
    this.phase = phase;
  }

  startFinale(fireworksId) {
    this.fireworksChoice = fireworksId || this.fireworksChoice || 'gold';
    if (this.fw) this.clearFireworks();
    this.fw = { palette: PALETTES[this.fireworksChoice] || PALETTES.gold, bursts: [], next: 0 };
    this.buildConfetti();
  }

  spawnBurst() {
    const n = 96;
    const color = pick(this.fw.palette);
    const material = new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: 1, blending: THREE.AdditiveBlending,
      depthWrite: false, fog: false,
    });
    const mesh = new THREE.InstancedMesh(UNIT, material, n);
    mesh.frustumCulled = false;
    const cx = -7 + random() * 14;
    const cy = 6.3 + random() * 3.4;
    const cz = -5 - random() * 6;
    const pos = new Float32Array(n * 3);
    const vel = [];
    for (let i = 0; i < n; i++) {
      pos.set([cx, cy, cz], i * 3);
      let vx;
      let vy;
      let vz;
      if (this.fireworksChoice === 'hearts') {
        const a = (i / n) * Math.PI * 2;
        vx = 16 * Math.pow(Math.sin(a), 3) * 0.16;
        vy = (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) * 0.16;
        vz = (random() - 0.5) * 0.35;
      } else {
        const theta = random() * Math.PI * 2;
        const phi = Math.acos(2 * random() - 1);
        const speed = 1.8 + random() * 2.4;
        vx = Math.sin(phi) * Math.cos(theta) * speed;
        vy = Math.cos(phi) * speed;
        vz = Math.sin(phi) * Math.sin(theta) * speed;
      }
      vel.push(vx, vy, vz);
    }
    this.scene.add(mesh);
    this.fw.bursts.push({ mesh, pos, vel, n, life: 2.2, max: 2.2 });
  }

  buildConfetti() {
    if (this.confetti) {
      this.scene.remove(this.confetti.mesh);
      this.confetti.mesh.material.dispose();
    }
    const count = 150;
    const material = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const mesh = new THREE.InstancedMesh(UNIT, material, count);
    mesh.frustumCulled = false;
    const data = [];
    const color = new THREE.Color();
    for (let i = 0; i < count; i++) {
      data.push({ x: -8 + random() * 16, y: random() * 11, z: -4 + random() * 10, speed: 0.7 + random() * 1.2, rot: random() * 6 });
      mesh.setColorAt(i, color.setHex(this.fw.palette[i % this.fw.palette.length]));
    }
    this.scene.add(mesh);
    this.confetti = { mesh, data };
  }

  clearFireworks() {
    if (this.fw) {
      this.fw.bursts.forEach((b) => {
        this.scene.remove(b.mesh);
        b.mesh.material.dispose();
      });
    }
    if (this.confetti) {
      this.scene.remove(this.confetti.mesh);
      this.confetti.mesh.material.dispose();
      this.confetti = null;
    }
  }

  updateFireworks(dt, t) {
    if (!this.fw) return;
    if (t > this.fw.next) {
      this.spawnBurst();
      if (random() < 0.45) this.spawnBurst();
      this.fw.next = t + 0.5 + random() * 0.45;
    }
    for (let i = this.fw.bursts.length - 1; i >= 0; i--) {
      const b = this.fw.bursts[i];
      b.life -= dt;
      for (let j = 0; j < b.n; j++) {
        b.vel[j * 3 + 1] -= 1.7 * dt;
        b.pos[j * 3] += b.vel[j * 3] * dt;
        b.pos[j * 3 + 1] += b.vel[j * 3 + 1] * dt;
        b.pos[j * 3 + 2] += b.vel[j * 3 + 2] * dt;
        _p.set(b.pos[j * 3], b.pos[j * 3 + 1], b.pos[j * 3 + 2]);
        const sc = 0.11 * Math.max(0.2, b.life / b.max);
        _s.set(sc, sc, sc);
        _m.compose(_p, _q, _s);
        b.mesh.setMatrixAt(j, _m);
      }
      b.mesh.instanceMatrix.needsUpdate = true;
      b.mesh.material.opacity = Math.max(0, b.life / b.max);
      if (b.life <= 0) {
        this.scene.remove(b.mesh);
        b.mesh.material.dispose();
        this.fw.bursts.splice(i, 1);
      }
    }
    if (this.confetti) {
      this.confetti.data.forEach((p, i) => {
        p.y -= p.speed * dt;
        p.rot += dt * 2;
        if (p.y < -2) p.y = 10;
        _p.set(p.x + Math.sin(t + i) * 0.2, p.y, p.z);
        _q.setFromEuler(_e.set(p.rot, p.rot * 0.7, 0));
        _s.set(0.11, 0.06, 0.025);
        _m.compose(_p, _q, _s);
        this.confetti.mesh.setMatrixAt(i, _m);
      });
      _q.identity();
      this.confetti.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  applyChoice(key, choice) {
    if (key === 'tree') this.buildTreeStyle(choice);
    else if (key === 'table') this.buildTableStyle(choice);
    else if (key === 'guests') this.buildGuests(choice);
    else if (key === 'fun') this.applyFun(choice);
    else if (key === 'fireworks') this.fireworksChoice = choice;
  }

  reset() {
    clearGroup(this.treeDecor);
    clearGroup(this.dishes);
    clearGroup(this.guestsGroup);
    clearGroup(this.roomDecor);
    this.branding.visible = false;
    this.setScreenStyle();
    this.treeLights = [];
    this.figureList = [];
    this.starGroup = null;
    this.treeRing = null;
    this.garland.forEach((g) => { g.mesh.material = mat(0xd8cda9, { emissive: 0xd8cda9, glow: 0.4 }); });
    this.tinsel.forEach((piece) => { piece.material = mat(0x88936f, { rough: 0.8 }); });
    this.reveals = [];
    this.applyFun('');
    this.clearFireworks();
    this.fw = null;
    this.fireworksChoice = 'gold';
    this.reveals = [];
  }

  tick() {
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const t = this.clock.elapsedTime;

    for (let i = 0; i < this.snowData.length; i++) {
      const f = this.snowData[i];
      f.y -= f.speed * dt;
      if (f.y < 1.85) f.y = 4.48;
      _p.set(f.x + Math.sin(t * 0.8 + f.drift) * 0.08, f.y, f.z);
      const size = 0.045 + (i % 3) * 0.015;
      _s.set(size, size, size);
      _m.compose(_p, _q, _s);
      this.snowMesh.setMatrixAt(i, _m);
    }
    this.snowMesh.instanceMatrix.needsUpdate = true;

    this.dustData.forEach((f, i) => {
      _p.set(f.x + Math.sin(t * 0.18 + f.phase) * 0.22, f.y + Math.sin(t * 0.3 + f.phase) * 0.15, f.z);
      const size = 0.022 + (i % 3) * 0.008;
      _s.set(size, size, size);
      _m.compose(_p, _q, _s);
      this.dustMesh.setMatrixAt(i, _m);
    });
    this.dustMesh.instanceMatrix.needsUpdate = true;

    this.garland.forEach((g) => {
      const k = 0.92 + Math.sin(t * 2.2 + g.phase) * 0.13;
      g.mesh.scale.set(0.105 * k, 0.15 * k, 0.105 * k);
    });
    this.treeLights.forEach((light) => {
      const k = 0.82 + Math.sin(t * 3 + light.userData.phase) * 0.28;
      light.scale.setScalar(0.085 * k);
    });
    if (this.starGroup) this.starGroup.rotation.y = 0.5 + Math.sin(t * 0.7) * 0.3;
    if (this.treeRing) this.treeRing.rotation.y -= dt * 0.65;

    this.figureList.forEach((f, i) => {
      const energy = this.funChoice === 'dancefloor' ? 0.12 : 0.035;
      f.position.y = 0.29 + Math.abs(Math.sin(t * (this.funChoice === 'dancefloor' ? 5 : 2) + i)) * energy;
      if (f.userData.arms) {
        f.userData.arms[0].rotation.z = Math.sin(t * 3 + i) * energy * 2;
        f.userData.arms[1].rotation.z = -Math.sin(t * 3 + i) * energy * 2;
      }
    });

    if (this.disco.visible) {
      this.discoBall.rotation.y += dt * 1.1;
      this.beams.forEach((b, i) => {
        b.rotation.y += dt * (0.7 + i * 0.25);
        b.rotation.z = Math.sin(t * 1.2 + i) * 0.48;
      });
      this.discoLight1.position.x = Math.sin(t * 1.4) * 4;
      this.discoLight2.position.x = Math.cos(t * 1.1) * 4;
      this.tileMats.forEach((m, i) => { m.emissiveIntensity = 0.35 + Math.abs(Math.sin(t * 3 + i * 0.8)) * 0.85; });
    }
    if (this.notes.visible) {
      this.noteMeshes.forEach((n) => {
        n.position.y += n.userData.speed * dt;
        n.position.x += Math.sin(t * 2 + n.userData.phase) * dt * 0.25;
        n.rotation.y += dt * 1.5;
        if (n.position.y > 5.4) n.position.y = 0.8;
      });
    }

    for (let i = this.reveals.length - 1; i >= 0; i--) {
      const r = this.reveals[i];
      r.time += dt;
      const p = Math.min(1, r.time / 0.75);
      const eased = 1 + 2.7 * Math.pow(p - 1, 3) + 1.7 * Math.pow(p - 1, 2);
      r.group.scale.setScalar(Math.max(0.001, eased));
      if (p === 1) {
        r.group.scale.setScalar(1);
        this.reveals.splice(i, 1);
      }
    }
    this.revealPulse = Math.max(0, this.revealPulse - dt * 1.5);
    this.revealLight.intensity = this.revealPulse * 25;

    this.updateFireworks(dt, t);
    const orbit = Math.sin(t * 0.075) * 0.22;
    this.camera.position.set(this.camBase.x + orbit, this.camBase.y + Math.sin(t * 0.11) * 0.05, this.camBase.z - orbit * 0.35);
    this.camera.lookAt(this.cameraTarget);
    this.composer.render();
  }

  resize() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const aspect = w / h;
    const viewHeight = aspect < 1.45 ? 16.5 : 14.6;
    this.camera.left = -viewHeight * aspect / 2;
    this.camera.right = viewHeight * aspect / 2;
    this.camera.top = viewHeight / 2;
    this.camera.bottom = -viewHeight / 2;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    const pixelRatio = this.renderer.getPixelRatio();
    this.fxaa.material.uniforms.resolution.value.set(1 / (w * pixelRatio), 1 / (h * pixelRatio));
  }
}
