// VRM 1.0 を three.js + three-vrm で表示する検証用ビューア。
// URL パラメータ:
//   model=/models/hero.vrm  view=front|side|back|three_quarter  expr=happy  pose=t|a  animate=0|1
// テスト用に window.__VIEWER__ へ読み込み結果を公開する。
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';

const params = new URLSearchParams(location.search);
const modelUrl = params.get('model') ?? '/models/hero.vrm';
const view = params.get('view') ?? 'three_quarter';
const expr = params.get('expr');
const pose = params.get('pose') ?? 'a';
const animate = params.get('animate') !== '0';

const state = (window.__VIEWER__ = {
  loaded: false, error: null, metaVersion: null, expressions: [], humanBones: [],
  triangles: 0, materials: 0, heightM: 0, rendered: 0,
});
const info = document.getElementById('info');

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(window.devicePixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xdcdcdc);
const light = new THREE.DirectionalLight(0xffffff, Math.PI);
light.position.set(1, 1.5, 1).normalize();
scene.add(light);
scene.add(new THREE.AmbientLight(0xffffff, 0.4));

const camera = new THREE.PerspectiveCamera(30, window.innerWidth / window.innerHeight, 0.05, 50);
const controls = new OrbitControls(camera, renderer.domElement);
let vrm = null;
const timer = new THREE.Timer();

function frame(height) {
  const az = { front: 0, side: 90, back: 180, three_quarter: 35 }[view] ?? 35;
  const a = THREE.MathUtils.degToRad(az);
  const dist = (height * 1.15) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
  const cy = height * 0.5;
  // VRM 1.0 は +Z が正面
  camera.position.set(dist * Math.sin(a), cy, dist * Math.cos(a));
  controls.target.set(0, cy, 0);
  controls.update();
}

function setPose(v) {
  if (pose !== 'a') return;
  const l = v.humanoid.getNormalizedBoneNode('leftUpperArm');
  const r = v.humanoid.getNormalizedBoneNode('rightUpperArm');
  if (l) l.rotation.z = THREE.MathUtils.degToRad(-65);
  if (r) r.rotation.z = THREE.MathUtils.degToRad(65);
}

const loader = new GLTFLoader();
loader.register((parser) => new VRMLoaderPlugin(parser));
loader.load(
  modelUrl,
  (gltf) => {
    vrm = gltf.userData.vrm;
    if (!vrm) {
      state.error = 'VRM として読み込めませんでした（VRM 拡張がない?）';
      info.textContent = state.error;
      return;
    }
    VRMUtils.removeUnnecessaryVertices(gltf.scene);
    VRMUtils.combineSkeletons(gltf.scene);
    vrm.scene.traverse((o) => { o.frustumCulled = false; });
    scene.add(vrm.scene);

    const mats = new Set();
    vrm.scene.traverse((o) => {
      if (!o.isMesh) return;
      const g = o.geometry;
      state.triangles += (g.index ? g.index.count : g.attributes.position.count) / 3;
      (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => mats.add(m));
    });
    state.materials = mats.size;
    state.metaVersion = vrm.meta?.metaVersion ?? null;
    state.expressions = vrm.expressionManager ? Object.keys(vrm.expressionManager.expressionMap) : [];
    state.humanBones = Object.keys(vrm.humanoid?.humanBones ?? {});

    setPose(vrm);
    if (expr && vrm.expressionManager) vrm.expressionManager.setValue(expr, 1.0);
    vrm.update(0);
    const box = new THREE.Box3().setFromObject(vrm.scene);
    state.heightM = +(box.max.y - box.min.y).toFixed(3);
    frame(state.heightM || 1.5);
    info.textContent = `VRM ${state.metaVersion}  tris ${Math.round(state.triangles)}  materials ${state.materials}  ` +
      `height ${state.heightM} m  view ${view}${expr ? '  expr ' + expr : ''}`;
    state.loaded = true;
  },
  undefined,
  (err) => {
    state.error = String(err?.message ?? err);
    info.textContent = 'load error: ' + state.error;
  },
);

function loop(timestamp) {
  requestAnimationFrame(loop);
  timer.update(timestamp);
  const dt = timer.getDelta();
  if (vrm && animate) {
    const t = timer.getElapsed();
    const spine = vrm.humanoid.getNormalizedBoneNode('spine');
    if (spine) spine.rotation.x = Math.sin(t * 1.5) * 0.02; // 呼吸程度の揺れ（揺れ物の確認用）
    vrm.update(dt);
  }
  renderer.render(scene, camera);
  state.rendered += 1;
}
loop();

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
