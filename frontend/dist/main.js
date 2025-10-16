import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";

const canvas = document.getElementById("three-canvas");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.shadowMap.enabled = true;
const rect = canvas.getBoundingClientRect();
const initialWidth = rect.width || window.innerWidth * 0.65;
const initialHeight = rect.height || window.innerHeight * 0.65;
renderer.setSize(initialWidth, initialHeight, false);
renderer.setPixelRatio(window.devicePixelRatio);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0f172a);

const camera = new THREE.PerspectiveCamera(45, canvas.clientWidth / canvas.clientHeight, 0.1, 1000);
camera.position.set(0, 2, 5);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;

const hemiLight = new THREE.HemisphereLight(0xffffff, 0x444444, 0.6);
hemiLight.position.set(0, 1, 0);
scene.add(hemiLight);

const dirLight = new THREE.DirectionalLight(0xffffff, 1.0);
dirLight.position.set(5, 10, 7.5);
scene.add(dirLight);
const ambientLight = new THREE.AmbientLight(0xffffff, 0.3);
scene.add(ambientLight);

let model;
let ringRadius = 1.0;
let topPlaneZ = 0;
let bottomPlaneZ = 0;
const screwTargets = [];
let currentHighlighted = null;
const tmpVecWorld = new THREE.Vector3();
const tmpSize = new THREE.Vector3();
const tmpVecWorld2 = new THREE.Vector3();

function createFallbackStructure() {
  const group = new THREE.Group();

  const baseMaterial = new THREE.MeshStandardMaterial({ color: 0x3b82f6, metalness: 0.3, roughness: 0.6 });
  const accentMaterial = new THREE.MeshStandardMaterial({ color: 0x1f2937, metalness: 0.8, roughness: 0.2 });

  const platformGeometry = new THREE.CylinderGeometry(1.6, 1.6, 0.1, 48);
  const platform = new THREE.Mesh(platformGeometry, accentMaterial);
  platform.position.y = -0.55;
  group.add(platform);

  const topPlate = platform.clone();
  topPlate.position.y = 0.55;
  group.add(topPlate);

  const ringGeometry = new THREE.TorusGeometry(1.0, 0.05, 16, 100);
  const ringTop = new THREE.Mesh(ringGeometry, baseMaterial);
  ringTop.rotation.x = Math.PI / 2;
  ringTop.position.y = 0.55;
  group.add(ringTop);

  const ringBottom = ringTop.clone();
  ringBottom.position.y = -0.55;
  group.add(ringBottom);

  const columnGeometry = new THREE.CylinderGeometry(0.08, 0.08, 1.1, 24);
  const columnPositions = [
    [0.9, 0, 0.9],
    [-0.9, 0, 0.9],
    [0.9, 0, -0.9],
    [-0.9, 0, -0.9],
  ];
  columnPositions.forEach(([x, y, z]) => {
    const column = new THREE.Mesh(columnGeometry, baseMaterial);
    column.position.set(x, y, z);
    group.add(column);
  });

  group.castShadow = true;
  group.receiveShadow = true;

  return group;
}

const loader = new GLTFLoader();
const dracoLoader = new DRACOLoader();
dracoLoader.setDecoderPath("https://www.gstatic.com/draco/v1/decoders/");
loader.setDRACOLoader(dracoLoader);
loader.load(
  "./assets/holder.gltf",
  (gltf) => {
    model = gltf.scene;
    if (model) {
      const box = new THREE.Box3().setFromObject(model);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());

      const maxAxis = Math.max(size.x, size.y, size.z) || 1;
      const targetSize = 2;
      const scale = targetSize / maxAxis;
      model.scale.setScalar(scale);

      box.setFromObject(model);
      box.getCenter(center);
      model.position.sub(center);

      model.updateMatrixWorld(true);

      controls.target.set(0, 0, 0);
      const distance = targetSize * 2.5;
      camera.position.set(distance, distance, distance);
      camera.lookAt(controls.target);

      topPlaneZ = box.max.z;
      bottomPlaneZ = box.min.z;
      ringRadius = Math.max(size.x, size.y) * 0.5;

      screwTargets.length = 0;
      const markerGeometry = new THREE.SphereGeometry(targetSize * 0.035, 16, 16);

      const tmpBox = new THREE.Box3();
      const tmpCenter = new THREE.Vector3();
      const candidates = [];

      model.traverse((child) => {
        if (!child.isMesh) return;

        child.material = child.material.clone();
        child.castShadow = true;
        child.receiveShadow = true;

        if (!child.geometry.boundingBox) {
          child.geometry.computeBoundingBox();
        }

        tmpBox.copy(child.geometry.boundingBox).applyMatrix4(child.matrixWorld);
        tmpBox.getCenter(tmpCenter);
        tmpBox.getSize(tmpSize);

        const dims = [tmpSize.x, tmpSize.y, tmpSize.z].sort((a, b) => a - b);
        const [minDim, midDim, maxDim] = dims;
        if (!(minDim <= 0.12 && midDim <= 0.12 && maxDim >= 0.08)) {
          return;
        }

        candidates.push({
          mesh: child,
          center: tmpCenter.clone(),
          size: tmpSize.clone(),
        });
      });

      candidates.sort((a, b) => a.center.z - b.center.z);

      const groups = [];
      const zThreshold = 0.05;
      for (const entry of candidates) {
        let group = groups.find((g) => Math.abs(g.z - entry.center.z) < zThreshold);
        if (!group) {
          group = { z: entry.center.z, items: [] };
          groups.push(group);
        }
        group.items.push(entry);
      }

      groups.sort((a, b) => a.z - b.z);

      let idCounter = 0;
      for (const group of groups) {
        group.items.sort((a, b) => Math.atan2(a.center.y, a.center.x) - Math.atan2(b.center.y, b.center.x));

        for (const entry of group.items) {
          const { mesh, center } = entry;

          mesh.material.color.set(0x000000);
          mesh.material.emissive.set(0x000000);
          mesh.material.emissiveIntensity = 0;

          const markerMaterial = new THREE.MeshStandardMaterial({
            color: 0x111111,
            emissive: 0x000000,
            roughness: 0.5,
            metalness: 0.2,
          });
          const marker = new THREE.Mesh(markerGeometry, markerMaterial);
          marker.position.copy(center);
          marker.renderOrder = 10;
          scene.add(marker);

          screwTargets.push({
            id: idCounter,
            marker,
            markerBaseColor: markerMaterial.color.clone(),
            markerBaseEmissive: markerMaterial.emissive.clone(),
            mesh,
            meshBaseColor: mesh.material.color.clone(),
            meshBaseEmissive: mesh.material.emissive.clone(),
            worldPos: center.clone(),
          });

          idCounter += 1;
        }
      }

      console.debug(
        "已定位螺丝数量",
        screwTargets.length,
        screwTargets.map((t) => t.worldPos.toArray())
      );
    }
    scene.add(model);
  },
  (xhr) => {
    const progress = document.getElementById("model-progress");
    if (progress) {
      const percent = ((xhr.loaded / xhr.total) * 100).toFixed(0);
      progress.textContent = `${percent}%`;
    }
  },
  () => {
    console.error("加载 holder.gltf 失败，使用占位模型");
    model = createFallbackStructure();
    scene.add(model);
  }
);

const resize = () => {
  const { width, height } = canvas.getBoundingClientRect();
  const w = width || (canvas.parentElement ? canvas.parentElement.clientWidth : window.innerWidth * 0.65);
  const h = height || (canvas.parentElement ? canvas.parentElement.clientHeight : window.innerHeight * 0.65);
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
};

window.addEventListener("resize", resize);
resize();

function animate() {
  requestAnimationFrame(animate);
  controls.update();
  renderer.render(scene, camera);
}
animate();

const statusBadge = document.getElementById("connection-status");
const pitchEl = document.getElementById("pitch");
const rollEl = document.getElementById("roll");
const alphaEl = document.getElementById("alpha");
const heightEl = document.getElementById("height-delta");
const turnEl = document.getElementById("turn-count");
const stateEl = document.getElementById("level-state");
const aiBtn = document.getElementById("ai-assistant");
const aiModal = document.getElementById("ai-modal");
const aiClose = document.getElementById("ai-close");
const chatLog = document.getElementById("chat-log");
const chatText = document.getElementById("chat-text");
const chatSend = document.getElementById("chat-send");
const adjustmentHint = document.getElementById("adjustment-hint");

const mockStatus = {
  connected: true,
  alignment: {
    pitch_deg: 1.82,
    roll_deg: -2.45,
    alpha_deg: 1.63,
    height_delta_mm: 4.8,
    turn_count: -1.9,
    level_state: "adjust",
  },
};

async function fetchStatus() {
  try {
    if (window.__MOCK_PREVIEW__) {
      updateUI(mockStatus);
      return;
    }

    const resp = await fetch("/api/status");
    if (!resp.ok) return;
    const data = await resp.json();
    updateUI(data);
  } catch (err) {
    console.error("fetch status error", err);
    setDisconnected();
  }
}

function updateUI(data) {
  if (data.connected) {
    statusBadge.textContent = "已连接";
    statusBadge.classList.add("connected");
  } else {
    setDisconnected();
    return;
  }

  const alignment = data.alignment;
  if (!alignment) return;
  pitchEl.textContent = alignment.pitch_deg.toFixed(2);
  rollEl.textContent = alignment.roll_deg.toFixed(2);
  alphaEl.textContent = alignment.alpha_deg.toFixed(2);
  heightEl.textContent = alignment.height_delta_mm.toFixed(2);
  turnEl.textContent = alignment.turn_count.toFixed(2);
  stateEl.textContent = alignment.level_state;

  if (model) {
    const color = alignment.level_state === "perfect" ? 0x22c55e : alignment.level_state === "adjust" ? 0xf59e0b : 0xef4444;
    model.traverse((child) => {
      if (child.isMesh) {
        child.material.emissive = new THREE.Color(color);
        child.material.emissiveIntensity = 0.4;
      }
    });
  }

  if (alignment.level_state === "perfect") {
    adjustmentHint?.classList.add("hidden");
    resetHighlightedScrew();
    return;
  }

  if (adjustmentHint) {
      const direction = alignment.turn_count >= 0 ? "顺时针" : "逆时针";
    const turns = Math.abs(alignment.turn_count).toFixed(2);
    adjustmentHint.textContent = `调节提示：${direction} 拧 ${turns} 圈`;
    adjustmentHint.classList.remove("hidden");
  }

  highlightNearestScrew(alignment.pitch_deg, alignment.roll_deg);
}

function setDisconnected() {
  statusBadge.textContent = "未连接";
  statusBadge.classList.remove("connected");
  adjustmentHint?.classList.add("hidden");
  resetHighlightedScrew();
}

function resetHighlightedScrew() {
  if (!currentHighlighted) return;
  const { marker, markerBaseColor, markerBaseEmissive, mesh, meshBaseColor, meshBaseEmissive } =
    currentHighlighted;
  if (marker) {
    marker.material.color.copy(markerBaseColor);
    marker.material.emissive.copy(markerBaseEmissive);
    marker.material.emissiveIntensity = 0;
  }
  if (mesh) {
    mesh.material.color.copy(meshBaseColor);
    mesh.material.emissive.copy(meshBaseEmissive);
    mesh.material.emissiveIntensity = 0;
  }
  currentHighlighted = null;
}

function highlightNearestScrew(pitchDeg, rollDeg) {
  if (screwTargets.length === 0) return;

  const pitchRad = pitchDeg * (Math.PI / 180);
  const rollRad = rollDeg * (Math.PI / 180);
  const nx = Math.sin(pitchRad) * Math.cos(rollRad);
  const ny = -Math.sin(rollRad);
  const targetDir = new THREE.Vector3(-nx, -ny, 0).normalize();
  if (!Number.isFinite(targetDir.x) || !Number.isFinite(targetDir.y)) {
    resetHighlightedScrew();
    return;
  }

  let best = null;
  let bestDot = -Infinity;

  for (const entry of screwTargets) {
    const worldPos = entry.marker
      ? entry.marker.getWorldPosition(tmpVecWorld)
      : entry.worldPos.clone();
    entry.worldPos.copy(worldPos);
    worldPos.z = 0;
    if (worldPos.lengthSq() < 1e-6) {
      continue;
    }
    worldPos.normalize();
    const dot = targetDir.dot(worldPos);
    if (dot > bestDot) {
      bestDot = dot;
      best = entry;
    }
  }

  if (!best) {
    resetHighlightedScrew();
    return;
  }

  if (currentHighlighted && currentHighlighted.id === best.id) {
    return;
  }

  resetHighlightedScrew();
  if (best.marker) {
    best.marker.material.color.set(0xef4444);
    best.marker.material.emissive.set(0xef4444);
    best.marker.material.emissiveIntensity = 0.6;
  }
  if (best.mesh) {
    best.mesh.material.color.set(0xef4444);
    best.mesh.material.emissive.set(0xef4444);
    best.mesh.material.emissiveIntensity = 0.5;
  }
  currentHighlighted = best;
}

if (window.__MOCK_PREVIEW__) {
  fetchStatus();
} else {
  setInterval(fetchStatus, 1000);
}

function appendMessage(role, text) {
  const div = document.createElement("div");
  div.className = `chat-message ${role}`;
  div.textContent = text;
  chatLog.appendChild(div);
  chatLog.scrollTop = chatLog.scrollHeight;
  return div;
}

aiBtn.addEventListener("click", () => {
  aiModal.classList.remove("hidden");
});

aiClose.addEventListener("click", () => {
  aiModal.classList.add("hidden");
});

aiModal.addEventListener("click", (event) => {
  if (event.target === aiModal) {
    aiModal.classList.add("hidden");
  }
});

chatSend.addEventListener("click", async () => {
  const content = chatText.value.trim();
  if (!content) return;
  appendMessage("user", content);
  chatText.value = "";

  const placeholderId = Date.now().toString();
  const placeholder = appendMessage("ai", "正在等待 DeepSeek 回复...");
  placeholder.dataset.id = placeholderId;

  // TODO: 集成 DeepSeek API 后在此发起请求
});

chatText.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    chatSend.click();
  }
});

chatLog.addEventListener("DOMNodeInserted", () => {
  chatLog.scrollTop = chatLog.scrollHeight;
});

