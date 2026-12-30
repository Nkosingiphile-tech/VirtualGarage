import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { CarAudioEngine } from "./audioEngine.js";

const canvas = document.getElementById("sceneCanvas");
const audio = new CarAudioEngine();

// ===== Lightweight Three.js Scene & Renderer =====
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: false,
  powerPreference: "high-performance"
});
renderer.setPixelRatio(1);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.shadowMap.enabled = false;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x06080f);
scene.fog = new THREE.Fog(0x06080f, 12, 28);

const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 60);
camera.position.set(4.8, 2.0, 5.4);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.minDistance = 3.2;
controls.maxDistance = 10.5;
controls.maxPolarAngle = Math.PI / 2 - 0.03;
controls.target.set(0, 0.65, 0);

// ===== Studio Garage Stage =====
const floorGeo = new THREE.CircleGeometry(18, 48);
const floorMat = new THREE.MeshStandardMaterial({
  color: 0x0b101d,
  roughness: 0.28,
  metalness: 0.35
});
const floor = new THREE.Mesh(floorGeo, floorMat);
floor.rotation.x = -Math.PI / 2;
scene.add(floor);

// Illuminated podium ring
const ringGeo = new THREE.RingGeometry(2.85, 2.94, 72);
const ringMat = new THREE.MeshBasicMaterial({ color: 0xf0c954, side: THREE.DoubleSide });
const podiumRing = new THREE.Mesh(ringGeo, ringMat);
podiumRing.rotation.x = -Math.PI / 2;
podiumRing.position.y = 0.005;
scene.add(podiumRing);

// Lightweight studio key & rim lights (no real-time shadow pass)
const keyLight = new THREE.DirectionalLight(0xffffff, 2.2);
keyLight.position.set(5, 8, 5);
keyLight.castShadow = false;
scene.add(keyLight);

const rimLight = new THREE.DirectionalLight(0xf0c954, 1.4);
rimLight.position.set(-5, 5, -5);
scene.add(rimLight);

// ===== Vehicle Container & Universal Lights =====
const carRoot = new THREE.Group();
scene.add(carRoot);

const modelSlot = new THREE.Group();
carRoot.add(modelSlot);

function makeHeadlight(x) {
  const spot = new THREE.SpotLight(0xeef6ff, 0, 18, Math.PI / 5, 0.55, 1.4);
  spot.position.set(x, 0.68, 2.15);
  spot.target.position.set(x * 1.4, 0.1, 10);
  carRoot.add(spot);
  carRoot.add(spot.target);
  return spot;
}
const leftBeam = makeHeadlight(-0.68);
const rightBeam = makeHeadlight(0.68);

const tailGlow = new THREE.PointLight(0xff2233, 0, 5);
tailGlow.position.set(0, 0.72, -2.45);
carRoot.add(tailGlow);

const hazardLeft = new THREE.PointLight(0xffaa00, 0, 4);
hazardLeft.position.set(-0.95, 0.65, 2.2);
const hazardRight = new THREE.PointLight(0xffaa00, 0, 4);
hazardRight.position.set(0.95, 0.65, 2.2);
carRoot.add(hazardLeft, hazardRight);

// ===== GLB Loader with Draco Support + Sleek 3D Fallback Car =====
const gltfLoader = new GLTFLoader();
const dracoLoader = new DRACOLoader();
dracoLoader.setDecoderPath("https://cdn.jsdelivr.net/npm/three@0.188.0/examples/jsm/libs/draco/gltf/");
gltfLoader.setDRACOLoader(dracoLoader);

// Adjust if any downloaded GLB faces away (Math.PI) or sideways (Math.PI / 2)
const carYawOverrides = {
  "bmw-m4": 0,
  "mercedes-c63": 0,
  "audi-r8": 0
};

let loadedCarId = null;
let fallbackHeadMeshes = [];
let fallbackTailMeshes = [];
let cameraTargetPos = null;

function buildFallbackCoupe(spec) {
  const group = new THREE.Group();
  fallbackHeadMeshes = [];
  fallbackTailMeshes = [];

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(spec.bodyHex),
    metalness: 0.78,
    roughness: 0.22,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08
  });

  const trimMat = new THREE.MeshStandardMaterial({ color: 0x0b0f17, roughness: 0.5, metalness: 0.6 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0a101d,
    metalness: 0.1,
    roughness: 0.06,
    transmission: 0.35,
    clearcoat: 1.0
  });

  const lower = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.52, 4.45), bodyMat);
  lower.position.y = 0.54;
  group.add(lower);

  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.24, 1.55), bodyMat);
  hood.position.set(0, 0.79, 1.32);
  hood.rotation.x = 0.08;
  group.add(hood);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.52, 2.05), glassMat);
  cabin.position.set(0, 1.02, -0.18);
  group.add(cabin);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.54, 0.08, 1.45), bodyMat);
  roof.position.set(0, 1.29, -0.2);
  group.add(roof);

  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.28, 0.08), trimMat);
  grille.position.set(0, 0.52, 2.24);
  group.add(grille);

  const spoiler = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.06, 0.26), trimMat);
  spoiler.position.set(0, 0.96, -2.08);
  group.add(spoiler);

  const headMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xdbeafe,
    emissiveIntensity: 0.2
  });
  [-0.68, 0.68].forEach((x) => {
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.11, 0.08), headMat);
    lamp.position.set(x, 0.67, 2.24);
    group.add(lamp);
    fallbackHeadMeshes.push(lamp);
  });

  const tailMat = new THREE.MeshStandardMaterial({
    color: 0x660000,
    emissive: 0xff1e2d,
    emissiveIntensity: 0.25
  });
  const tailBar = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.1, 0.08), tailMat);
  tailBar.position.set(0, 0.72, -2.24);
  group.add(tailBar);
  fallbackTailMeshes.push(tailBar);

  const tireMat = new THREE.MeshStandardMaterial({ color: 0x111318, roughness: 0.85 });
  const rimMetal = new THREE.MeshStandardMaterial({ color: 0xd8dee9, metalness: 0.92, roughness: 0.18 });
  const positions = [
    [-0.95, 0.36, 1.38],
    [0.95, 0.36, 1.38],
    [-0.95, 0.36, -1.38],
    [0.95, 0.36, -1.38]
  ];
  positions.forEach(([x, y, z]) => {
    const wheelGroup = new THREE.Group();
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.28, 24), tireMat);
    tire.rotation.z = Math.PI / 2;
    const alloy = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.30, 14), rimMetal);
    alloy.rotation.z = Math.PI / 2;
    wheelGroup.add(tire, alloy);
    wheelGroup.position.set(x, y, z);
    group.add(wheelGroup);
  });

  return group;
}

function clearModelSlot() {
  while (modelSlot.children.length > 0) {
    modelSlot.remove(modelSlot.children[0]);
  }
}

function loadCarModel(spec) {
  if (loadedCarId === spec.id) return;
  loadedCarId = spec.id;
  audio.setCar(spec.id);

  ringMat.color.set(spec.accentHex);
  rimLight.color.set(spec.accentHex);

  clearModelSlot();
  const badge = document.getElementById("modelBadge");
  badge.textContent = "Loading 3D model...";

  gltfLoader.load(
    spec.modelPath,
    (gltf) => {
      if (loadedCarId !== spec.id) return;
      clearModelSlot();
      const root = gltf.scene;

      // Auto-normalize any GLB to 4.6m length resting cleanly on floor y=0
      const box = new THREE.Box3().setFromObject(root);
      const size = new THREE.Vector3();
      box.getSize(size);

      const maxHorizontal = Math.max(size.x, size.z) || 1;
      const scale = 4.6 / maxHorizontal;
      root.scale.setScalar(scale);
      root.rotation.y = carYawOverrides[spec.id] ?? 0;

      // Recalculate bounds after scaling and rotation
      const scaledBox = new THREE.Box3().setFromObject(root);
      const scaledCenter = new THREE.Vector3();
      scaledBox.getCenter(scaledCenter);
      root.position.x -= scaledCenter.x;
      root.position.z -= scaledCenter.z;
      root.position.y -= scaledBox.min.y;

      modelSlot.add(root);
      fallbackHeadMeshes = [];
      fallbackTailMeshes = [];
      badge.textContent = "GLB 3D Model Active";
    },
    undefined,
    () => {
      if (loadedCarId !== spec.id) return;
      clearModelSlot();
      modelSlot.add(buildFallbackCoupe(spec));
      badge.textContent = `Studio 3D Preview (Drop ${spec.modelPath.replace("/models/", "")} into wwwroot/models/)`;
    }
  );
}

// ===== State & Direct WebSocket SignalR Sync =====
let state = null;
let flashUntil = 0;

const els = {
  carName: document.getElementById("carName"),
  carEngine: document.getElementById("carEngine"),
  rpmVal: document.getElementById("rpmVal"),
  rpmBar: document.getElementById("rpmBar"),
  ignitionBadge: document.getElementById("ignitionBadge"),
  modeBadge: document.getElementById("modeBadge"),
  remoteBadge: document.getElementById("remoteBadge"),
  eventToast: document.getElementById("eventToast"),
  remoteUrlText: document.getElementById("remoteUrlText"),
  carTabs: document.getElementById("carTabs"),
  enterOverlay: document.getElementById("enterOverlay"),
  enterBtn: document.getElementById("enterBtn")
};

els.enterBtn.addEventListener("click", () => {
  audio.unlock();
  els.enterOverlay.style.display = "none";
});

fetch("/api/network")
  .then((r) => r.json())
  .then((info) => {
    els.remoteUrlText.textContent = info.remoteUrl;
  });

const connection = new signalR.HubConnectionBuilder()
  .withUrl("/carHub", {
    skipNegotiation: true,
    transport: signalR.HttpTransportType.WebSockets
  })
  .withAutomaticReconnect()
  .build();

connection.on("StateUpdated", (snap) => {
  state = snap;
  loadCarModel(snap.activeCar);
  renderHud(snap);

  if (snap.ignitionState === "Running") {
    audio.startEngineLoop();
    audio.updateRpm(snap.rpm, snap.activeCar.redlineRpm);
  } else if (snap.ignitionState === "Off") {
    audio.stopEngineLoop();
  }
});

connection.on("RpmUpdated", (rpm, throttle) => {
  if (!state) return;
  state.rpm = rpm;
  state.throttle = throttle;
  els.rpmVal.textContent = rpm.toLocaleString();

  const pct = Math.min(100, Math.round((rpm / state.activeCar.redlineRpm) * 100));
  els.rpmBar.style.width = `${pct}%`;
  els.rpmBar.style.background = pct > 82 ? "#ef4444" : state.activeCar.accentHex;

  if (state.ignitionState === "Running") {
    audio.updateRpm(rpm, state.activeCar.redlineRpm);
  }
});

connection.on("CarEvent", (evt) => {
  if (evt === "crank") {
    audio.playCrank();
    cameraTargetPos = new THREE.Vector3(3.9, 1.35, 4.6);
  } else if (evt === "start") {
    audio.startEngineLoop();
  } else if (evt === "stop") {
    audio.stopEngineLoop();
  } else if (evt === "lock" || evt === "unlock") {
    audio.playLockChirp(evt === "lock");
    flashUntil = performance.now() + 550;
  } else if (evt === "horn") {
    audio.playHorn();
    flashUntil = performance.now() + 450;
  }
});

connection.onreconnected(() => {
  connection.invoke("RegisterClient", "showroom").catch(() => {});
});

function renderHud(snap) {
  els.carName.textContent = snap.activeCar.name;
  els.carEngine.textContent = snap.activeCar.engine;
  els.rpmVal.textContent = snap.rpm.toLocaleString();

  const pct = Math.min(100, Math.round((snap.rpm / snap.activeCar.redlineRpm) * 100));
  els.rpmBar.style.width = `${pct}%`;
  els.rpmBar.style.background = pct > 82 ? "#ef4444" : snap.activeCar.accentHex;

  els.ignitionBadge.textContent = snap.ignitionState.toUpperCase();
  els.ignitionBadge.className = "pill " + snap.ignitionState.toLowerCase();
  els.modeBadge.textContent = snap.driveMode.toUpperCase();
  els.remoteBadge.textContent = snap.connectedRemotes > 0
    ? `Phone Connected (${snap.connectedRemotes})`
    : "Waiting for Phone";
  els.remoteBadge.className = "pill " + (snap.connectedRemotes > 0 ? "connected" : "");
  els.eventToast.textContent = snap.lastEvent;

  if (els.carTabs.children.length === 0) {
    snap.cars.forEach((c) => {
      const btn = document.createElement("button");
      btn.className = "car-tab";
      btn.dataset.id = c.id;
      btn.textContent = c.name;
      btn.addEventListener("click", () => connection.invoke("SelectCar", c.id));
      els.carTabs.appendChild(btn);
    });
  }
  Array.from(els.carTabs.children).forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.id === snap.activeCarId);
  });
}

connection.start().then(() => connection.invoke("RegisterClient", "showroom"));

// ===== Animation Loop (Capped at ~30 FPS for Laptop Performance) =====
const clock = new THREE.Clock();
let lastRenderMs = 0;

function animate(nowMs = 0) {
  requestAnimationFrame(animate);
  if (nowMs - lastRenderMs < 33) return;
  lastRenderMs = nowMs;

  const t = clock.getElapsedTime();

  if (cameraTargetPos) {
    camera.position.lerp(cameraTargetPos, 0.08);
    if (camera.position.distanceTo(cameraTargetPos) < 0.08) {
      cameraTargetPos = null;
    }
  }

  if (state) {
    if (state.ignitionState === "Cranking") {
      carRoot.position.x = (Math.random() - 0.5) * 0.032;
      carRoot.position.y = (Math.random() - 0.5) * 0.018;
    } else if (state.ignitionState === "Running") {
      const intensity = 0.0025 + state.throttle * 0.012;
      carRoot.position.x = Math.sin(t * 58) * intensity;
      carRoot.position.y = Math.cos(t * 44) * (intensity * 0.6);
    } else {
      carRoot.position.set(0, 0, 0);
    }

    const flashOn = performance.now() < flashUntil;
    const beamPower = state.headlightsOn || flashOn ? 20 : 0;
    leftBeam.intensity = beamPower;
    rightBeam.intensity = beamPower;
    tailGlow.intensity = state.headlightsOn || state.ignitionState === "Running" ? 4.5 : 0;

    fallbackHeadMeshes.forEach((m) => (m.material.emissiveIntensity = beamPower > 0 ? 2.4 : 0.1));
    fallbackTailMeshes.forEach((m) => (m.material.emissiveIntensity = tailGlow.intensity > 0 ? 2.0 : 0.15));

    const hazardBlink = (state.hazardsOn || flashOn) && Math.floor(t * 3.2) % 2 === 0;
    hazardLeft.intensity = hazardBlink ? 8 : 0;
    hazardRight.intensity = hazardBlink ? 8 : 0;
  }

  controls.update();
  renderer.render(scene, camera);
}
animate();

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});