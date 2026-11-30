// Three rooms and a window.
// three.js r187, loaded from the import map only after the grid is up.
// OrbitControls: damped orbit and dolly, polar clamped, azimuth clamped once
// a room is entered. Layout changes follow the css3d periodic-table example:
// one tween on position and rotation between wall, grid and helix.
// Textures: thumbnail first, full WebP on focus or within about 3 m, at most
// 12 large textures kept.

import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { PointerLockControls } from "three/addons/controls/PointerLockControls.js";
import TWEEN from "three/addons/libs/tween.module.js";

const WALL_R = 7.25;
const FRAME_R = WALL_R - 0.16;

const ROOMS = {
  ebg: {
    name: "eBhagavadGeeta",
    num: "01",
    accent: 0xe8a33d,
    wall: 0x3a2b1e,
    placeholder: 0x5c4634,
    border: 0x1a140f,
    angle: Math.PI + Math.PI / 3,
    arc: 1.02,
    kind: "arc",
  },
  bh: {
    name: "bhāratamverse",
    num: "02",
    accent: 0xe2583a,
    wall: 0xe6dfd4,
    placeholder: 0xd4cdc2,
    border: 0x8d857c,
    angle: Math.PI - Math.PI / 3,
    arc: 1.02,
    kind: "arc",
  },
  ps: {
    name: "Psych Sync",
    num: "03",
    accent: 0x8f86ff,
    wall: 0x14121c,
    placeholder: 0x2a2638,
    border: 0x0e0d12,
    angle: 0,
    arc: 1.34,
    kind: "arc",
  },
  photo: {
    name: "Photography",
    num: "04",
    accent: 0xcfc8bb,
    wall: 0xf3efe6,
    placeholder: 0xe4ded4,
    border: 0xb7b1a6,
    angle: Math.PI,
    arc: 0,
    kind: "window",
    sub: "Camera, not AI.",
  },
};

const HALL_CAM = new THREE.Vector3(0, 1.7, 6.15);
const HALL_TGT = new THREE.Vector3(0, 1.24, -0.85);

const _dummy = new THREE.Object3D();
const _frustum = new THREE.Frustum();
const _proj = new THREE.Matrix4();
const _normal = new THREE.Vector3();

export async function createGallery(canvas, items, ui, hooks = {}) {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const dur = (ms) => (reduce ? 1 : ms);

  await document.fonts.ready;
  await Promise.all([
    document.fonts.load('600 86px Unbounded'),
    document.fonts.load('400 34px "Space Grotesk"'),
  ]).catch(() => {});

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: "high-performance",
    alpha: false,
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x12100e, 1);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x12100e);
  const camera = new THREE.PerspectiveCamera(44, 1, 0.08, 80);
  camera.position.copy(HALL_CAM);

  const controls = new OrbitControls(camera, canvas);
  controls.target.copy(HALL_TGT);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.enablePan = false;
  controls.rotateSpeed = 0.7;
  controls.zoomSpeed = 0.75;
  controls.minPolarAngle = 0.62;
  controls.maxPolarAngle = Math.PI / 2 - 0.04;
  controls.minAzimuthAngle = -Math.PI + 0.12;
  controls.maxAzimuthAngle = Math.PI - 0.12;
  controls.minDistance = 0.55;
  controls.maxDistance = 16;
  controls.update();

  const manager = new THREE.LoadingManager();
  const loader = new THREE.TextureLoader(manager);
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  manager.onStart = () => {
    ui.progress.style.opacity = "1";
  };
  manager.onProgress = (_url, loaded, total) => {
    ui.progress.style.transform = `scaleX(${total ? loaded / total : 0})`;
  };
  manager.onLoad = () => {
    ui.progress.style.transform = "scaleX(1)";
    setTimeout(() => {
      ui.progress.style.opacity = "0";
    }, 500);
  };

  const plane = new THREE.PlaneGeometry(1, 1);
  buildHall(scene);

  const bySection = new Map();
  for (const item of items) {
    if (!bySection.has(item.section)) bySection.set(item.section, []);
    bySection.get(item.section).push(item);
  }
  for (const list of bySection.values()) list.sort((a, b) => a.order - b.order);

  const frames = [];
  const byId = new Map();
  const doors = [];

  for (const [section, list] of bySection) {
    const room = ROOMS[section];
    if (!room) continue;
    const wallLayout = room.kind === "window"
      ? layoutFlat(list, room.angle, FRAME_R)
      : layoutArc(list, room.angle, FRAME_R, room.arc);
    buildWall(scene, room, wallLayout);
    const gridMap = layoutGrid(list, room.angle);
    const helixMap = layoutHelix(list, room.angle);
    addDoor(scene, doors, room);
    for (const slot of wallLayout) {
      const frame = makeFrame(plane, room, slot, gridMap.get(slot.item.id), helixMap.get(slot.item.id));
      scene.add(frame);
      frames.push(frame);
      byId.set(slot.item.id, frame);
    }
  }

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const targets = [];
  for (const frame of frames) targets.push(frame.userData.art);
  targets.push(...doors);

  let raf = 0;
  let running = true;
  let mode = "hall";
  let active = null;
  let layoutName = "wall";
  let hoverId = null;
  let camTween = null;
  const layoutTweens = [];
  const large = [];
  const queue = [];
  let activeLoads = 0;
  let walk = null;
  let walking = false;
  const keys = Object.create(null);
  let lastWalk = performance.now();
  let pointerX = 0;
  let pointerY = 0;
  let dragged = false;

  function prep(tex) {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = aniso;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = true;
    return tex;
  }

  function kick() {
    if (!running || raf || document.hidden) return;
    raf = requestAnimationFrame(frame);
  }

  function frame() {
    raf = 0;
    const tweened = TWEEN.update();
    let moved = false;
    if (walking && walk?.isLocked) {
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastWalk) / 1000);
      lastWalk = now;
      const speed = 2.35 * dt;
      if (keys.KeyW) walk.moveForward(speed);
      if (keys.KeyS) walk.moveForward(-speed);
      if (keys.KeyA) walk.moveRight(-speed);
      if (keys.KeyD) walk.moveRight(speed);
      const reach = Math.hypot(camera.position.x, camera.position.z);
      if (reach > 4.15) {
        camera.position.x *= 4.15 / reach;
        camera.position.z *= 4.15 / reach;
      }
      camera.position.y = 1.6;
      moved = true;
    } else if (!tweened && controls.enabled) {
      moved = controls.update();
    }
    const nudged = updateHover();
    renderer.render(scene, camera);
    if (moved || tweened) {
      pumpVisible();
      considerNear();
    }
    if (moved || tweened || nudged || (walking && walk?.isLocked)) kick();
  }

  function updateHover() {
    let live = false;
    for (const frame of frames) {
      const want = frame.userData.item.id === hoverId ? 0.02 : 0;
      const n = frame.userData.nudge;
      const next = n + (want - n) * (reduce ? 1 : 0.22);
      if (Math.abs(next - want) > 0.0008) live = true;
      frame.userData.nudge = Math.abs(next - want) < 0.0008 ? want : next;
      frame.position.copy(frame.userData.shown);
      if (frame.userData.nudge) frame.translateZ(frame.userData.nudge);
      const accent = frame.userData.item.id === hoverId;
      frame.userData.border.material.color.setHex(accent ? frame.userData.accent : frame.userData.borderColor);
    }
    return live;
  }

  function settleControls() {
    controls.enableDamping = true;
    for (let i = 0; i < 80; i += 1) controls.update();
    controls.enableDamping = false;
  }

  function wideClamp() {
    controls.minAzimuthAngle = -Infinity;
    controls.maxAzimuthAngle = Infinity;
    controls.minPolarAngle = 0.35;
    controls.maxPolarAngle = Math.PI / 2 - 0.02;
    controls.minDistance = 0.45;
    controls.maxDistance = 24;
  }

  function clampHere(spread) {
    const angle = controls.getAzimuthalAngle();
    let min = Math.max(-Math.PI + 0.02, angle - spread);
    let max = Math.min(Math.PI - 0.02, angle + spread);
    if (max - min < 0.35) {
      min = Math.min(angle, Math.PI - 0.4) - 0.02;
      max = Math.min(Math.PI - 0.02, min + 0.7);
    }
    controls.minAzimuthAngle = min;
    controls.maxAzimuthAngle = max;
    controls.minPolarAngle = 0.62;
    controls.maxPolarAngle = Math.PI / 2 - 0.04;
    const dist = camera.position.distanceTo(controls.target);
    controls.minDistance = Math.max(0.45, Math.min(0.8, dist * 0.45));
    controls.maxDistance = mode === "hall" ? 16 : Math.max(8.5, dist + 3);
    controls.enableDamping = true;
    controls.update();
  }

  function fly(toCam, toTgt, ms, done) {
    if (walking) endWalk();
    camTween?.stop();
    settleControls();
    wideClamp();
    controls.enabled = false;
    const fromP = camera.position.clone();
    const fromT = controls.target.clone();
    const state = { t: 0 };
    camTween = new TWEEN.Tween(state)
      .to({ t: 1 }, dur(ms))
      .easing(TWEEN.Easing.Cubic.InOut)
      .onUpdate(() => {
        camera.position.lerpVectors(fromP, toCam, state.t);
        controls.target.lerpVectors(fromT, toTgt, state.t);
        controls.update();
      })
      .onComplete(() => {
        controls.enabled = true;
        controls.enableDamping = true;
        done?.();
        kick();
      })
      .start();
    kick();
  }

  function roomPose(section) {
    const room = ROOMS[section];
    const a = room.angle;
    const camR = room.kind === "window" ? 2.35 : 2.05;
    const tgtR = room.kind === "window" ? 6.15 : 6.35;
    return {
      cam: new THREE.Vector3(Math.sin(a) * camR, 1.56, Math.cos(a) * camR),
      tgt: new THREE.Vector3(Math.sin(a) * tgtR, 1.4, Math.cos(a) * tgtR),
    };
  }

  function framePose(frame, fill) {
    const w = frame.userData.art.scale.x;
    const h = frame.userData.art.scale.y;
    _normal.set(0, 0, 1).applyQuaternion(frame.quaternion);
    const vFov = THREE.MathUtils.degToRad(camera.fov);
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * Math.max(0.6, camera.aspect));
    const dist = Math.max((h / 2) / Math.tan(vFov / 2), (w / 2) / Math.tan(hFov / 2)) * fill;
    return {
      cam: frame.position.clone().addScaledVector(_normal, dist),
      tgt: frame.position.clone(),
    };
  }

  function pumpVisible() {
    camera.updateMatrixWorld();
    _proj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    _frustum.setFromProjectionMatrix(_proj);
    for (const frame of frames) {
      if (frame.userData.thumbQueued) continue;
      const here = active && frame.userData.section === active;
      if (here || _frustum.intersectsObject(frame.userData.art)) enqueueThumb(frame);
    }
  }

  function enqueueThumb(frame) {
    if (frame.userData.thumbQueued) return;
    frame.userData.thumbQueued = true;
    queue.push(frame);
    pumpQueue();
  }

  function pumpQueue() {
    while (activeLoads < 3 && queue.length) {
      const frame = queue.shift();
      activeLoads += 1;
      loader.loadAsync(frame.userData.item.thumb).then((tex) => {
        prep(tex);
        frame.userData.thumbTex = tex;
        if (!frame.userData.fullTex) {
          frame.userData.mat.map = tex;
          frame.userData.mat.color.set(0xffffff);
          frame.userData.mat.needsUpdate = true;
          kick();
        }
      }).catch(() => {}).finally(() => {
        activeLoads -= 1;
        pumpQueue();
      });
    }
  }

  function rememberLarge(frame) {
    const index = large.indexOf(frame);
    if (index >= 0) large.splice(index, 1);
    large.push(frame);
    while (large.length > 12) {
      const old = large.shift();
      if (!old.userData.fullTex) continue;
      old.userData.fullTex.dispose();
      old.userData.fullTex = null;
      old.userData.mat.map = old.userData.thumbTex || null;
      old.userData.mat.color.set(old.userData.thumbTex ? 0xffffff : old.userData.placeholder);
      old.userData.mat.needsUpdate = true;
    }
  }

  function promote(frame) {
    if (frame.userData.fullTex || frame.userData.fullLoading) return;
    frame.userData.fullLoading = true;
    loader.loadAsync(frame.userData.item.full).then((tex) => {
      prep(tex);
      frame.userData.fullTex = tex;
      frame.userData.mat.map = tex;
      frame.userData.mat.color.set(0xffffff);
      frame.userData.mat.needsUpdate = true;
      rememberLarge(frame);
      kick();
    }).catch(() => {}).finally(() => {
      frame.userData.fullLoading = false;
    });
  }

  function considerNear() {
    for (const frame of frames) {
      if (frame.position.distanceTo(camera.position) < 3) promote(frame);
    }
  }

  function releaseFull(exceptSection) {
    for (let i = large.length - 1; i >= 0; i -= 1) {
      const frame = large[i];
      if (frame.userData.section === exceptSection) continue;
      if (frame.userData.fullTex) {
        frame.userData.fullTex.dispose();
        frame.userData.fullTex = null;
        frame.userData.mat.map = frame.userData.thumbTex || null;
        frame.userData.mat.color.set(frame.userData.thumbTex ? 0xffffff : frame.userData.placeholder);
        frame.userData.mat.needsUpdate = true;
      }
      large.splice(i, 1);
    }
  }

  function stopLayout() {
    while (layoutTweens.length) layoutTweens.pop().stop();
  }

  function applySlot(frame, slot) {
    frame.position.copy(slot.p);
    frame.quaternion.copy(slot.q);
    frame.userData.shown.copy(slot.p);
    frame.userData.art.scale.set(slot.w, slot.h, 1);
    frame.userData.border.scale.set(slot.w + 0.028, slot.h + 0.028, 1);
  }

  function snapRoom(section, name) {
    stopLayout();
    for (const frame of frames) {
      if (frame.userData.section !== section) continue;
      applySlot(frame, frame.userData.layouts[name]);
    }
  }

  function setLayout(name) {
    if (!active || !ROOMS[active]) return;
    if (mode === "frame") {
      mode = "room";
      const pose = roomPose(active);
      fly(pose.cam, pose.tgt, 700, () => clampHere(0.8));
    }
    layoutName = name;
    stopLayout();
    const ms = dur(900);
    for (const frame of frames) {
      if (frame.userData.section !== active) continue;
      const slot = frame.userData.layouts[name];
      const fromP = frame.userData.shown.clone();
      const fromQ = frame.quaternion.clone();
      const fromW = frame.userData.art.scale.x;
      const fromH = frame.userData.art.scale.y;
      const state = { t: 0 };
      const tween = new TWEEN.Tween(state)
        .to({ t: 1 }, ms)
        .easing(TWEEN.Easing.Cubic.InOut)
        .onUpdate(() => {
          frame.position.lerpVectors(fromP, slot.p, state.t);
          frame.quaternion.copy(fromQ).slerp(slot.q, state.t);
          frame.userData.shown.copy(frame.position);
          const w = fromW + (slot.w - fromW) * state.t;
          const h = fromH + (slot.h - fromH) * state.t;
          frame.userData.art.scale.set(w, h, 1);
          frame.userData.border.scale.set(w + 0.028, h + 0.028, 1);
        })
        .start();
      layoutTweens.push(tween);
    }
    updateUi();
    kick();
  }

  function labelFor(section, frame) {
    if (frame) return `${frame.userData.item.num}  ${frame.userData.item.title}`;
    if (section && ROOMS[section]) return `${ROOMS[section].num}  ${ROOMS[section].name}`;
    return "Hall";
  }

  function updateUi() {
    ui.label.textContent = labelFor(active, mode === "frame" ? byId.get(hoverId) : null);
    ui.back.disabled = mode === "hall";
    for (const button of ui.layouts) {
      button.disabled = !active;
      button.setAttribute("aria-pressed", active && button.dataset.layout === layoutName ? "true" : "false");
    }
  }

  function enter(section) {
    if (!ROOMS[section]) return;
    if (active && active !== section) snapRoom(active, "wall");
    active = section;
    layoutName = "wall";
    mode = "room";
    hoverId = null;
    snapRoom(section, "wall");
    releaseFull(section);
    const pose = roomPose(section);
    fly(pose.cam, pose.tgt, 900, () => {
      clampHere(0.85);
      pumpVisible();
    });
    pumpVisible();
    updateUi();
  }

  function hall() {
    if (active) snapRoom(active, "wall");
    active = null;
    layoutName = "wall";
    mode = "hall";
    hoverId = null;
    releaseFull(null);
    fly(HALL_CAM.clone(), HALL_TGT.clone(), 900, () => {
      controls.minAzimuthAngle = -Math.PI + 0.12;
      controls.maxAzimuthAngle = Math.PI - 0.12;
      controls.minDistance = 1.8;
      controls.maxDistance = 16;
      controls.enableDamping = true;
      controls.update();
      pumpVisible();
    });
    updateUi();
  }

  function approach(id, fill, ms, nextMode) {
    const frame = byId.get(id);
    if (!frame) return;
    const section = frame.userData.section;
    if (active && active !== section) snapRoom(active, "wall");
    if (active !== section) {
      layoutName = "wall";
      snapRoom(section, "wall");
    }
    active = section;
    hoverId = id;
    mode = nextMode;
    const pose = framePose(frame, fill);
    fly(pose.cam, pose.tgt, ms, () => {
      clampHere(nextMode === "frame" ? 0.42 : 0.7);
      considerNear();
      pumpVisible();
    });
    if (nextMode === "frame") promote(frame);
    updateUi();
    ui.label.textContent = labelFor(section, frame);
  }

  function highlight(id) {
    if (walking) return;
    approach(id, 2.05, 520, "frame");
  }

  function open(id) {
    approach(id, 1.14, 900, "frame");
  }

  function back() {
    if (mode === "frame" && active) {
      mode = "room";
      hoverId = null;
      const pose = roomPose(active);
      fly(pose.cam, pose.tgt, 700, () => clampHere(0.85));
      updateUi();
      return;
    }
    if (mode === "room") hall();
  }

  function setHover(id) {
    if (hoverId === id && id) return;
    hoverId = id;
    if (id && byId.get(id) && mode !== "frame") {
      ui.label.textContent = labelFor(byId.get(id).userData.section, byId.get(id));
    }
    kick();
  }

  function pick(event) {
    const rect = canvas.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    return raycaster.intersectObjects(targets, false)[0] || null;
  }

  function onPointerDown(event) {
    pointerX = event.clientX;
    pointerY = event.clientY;
    dragged = false;
  }

  function onPointerMove(event) {
    if (event.buttons && Math.hypot(event.clientX - pointerX, event.clientY - pointerY) > 5) dragged = true;
    if (walking) return;
    const hit = pick(event);
    const id = hit?.object.userData.frameId || null;
    canvas.style.cursor = hit ? "pointer" : "";
    setHover(id);
  }

  function onClick(event) {
    if (dragged || walking) return;
    const hit = pick(event);
    if (!hit) return;
    if (hit.object.userData.frameId) hooks.onOpen?.(hit.object.userData.frameId);
    else if (hit.object.userData.door) enter(hit.object.userData.door);
  }

  function onKeyDown(event) {
    keys[event.code] = true;
    if (walking && (event.code === "KeyW" || event.code === "KeyA" || event.code === "KeyS" || event.code === "KeyD")) {
      event.preventDefault();
      kick();
    }
  }

  function onKeyUp(event) {
    keys[event.code] = false;
  }

  function endWalk() {
    if (!walking) return;
    walking = false;
    document.body.classList.remove("is-walking");
    ui.walk.setAttribute("aria-pressed", "false");
    ui.walk.textContent = "Walk";
    const ctl = walk;
    walk = null;
    ctl?.removeEventListener("unlock", endWalk);
    if (ctl?.isLocked) ctl.unlock();
    ctl?.dispose();
    const dir = new THREE.Vector3();
    camera.getWorldDirection(dir);
    dir.y = 0;
    if (dir.lengthSq() < 1e-6) dir.set(0, 0, 1);
    dir.normalize();
    controls.target.copy(camera.position).addScaledVector(dir, 3);
    controls.target.y = 1.3;
    camera.position.y = 1.6;
    controls.enabled = true;
    controls.enableDamping = true;
    mode = "hall";
    active = null;
    controls.minAzimuthAngle = -Math.PI + 0.12;
    controls.maxAzimuthAngle = Math.PI - 0.12;
    controls.update();
    updateUi();
    kick();
  }

  function toggleWalk() {
    if (walking) {
      endWalk();
      return;
    }
    camTween?.stop();
    controls.enabled = false;
    walk = new PointerLockControls(camera, canvas);
    walk.minPolarAngle = 0.85;
    walk.maxPolarAngle = Math.PI - 0.85;
    walk.addEventListener("unlock", endWalk);
    walking = true;
    document.body.classList.add("is-walking");
    ui.walk.setAttribute("aria-pressed", "true");
    ui.walk.textContent = "Done";
    lastWalk = performance.now();
    try {
      walk.lock();
    } catch {
      endWalk();
    }
    kick();
  }

  const offs = [];
  const on = (el, type, fn) => {
    el.addEventListener(type, fn);
    offs.push(() => el.removeEventListener(type, fn));
  };
  on(canvas, "pointerdown", onPointerDown);
  on(canvas, "pointermove", onPointerMove);
  on(canvas, "pointerleave", () => {
    canvas.style.cursor = "";
    if (mode !== "frame") setHover(null);
  });
  on(canvas, "click", onClick);
  on(window, "keydown", onKeyDown);
  on(window, "keyup", onKeyUp);
  on(ui.back, "click", () => {
    if (walking) endWalk();
    hall();
  });
  on(ui.walk, "click", toggleWalk);
  for (const button of ui.layouts) on(button, "click", () => setLayout(button.dataset.layout));
  on(controls, "change", kick);

  function onVisibility() {
    if (document.hidden) {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    } else kick();
  }
  document.addEventListener("visibilitychange", onVisibility);
  offs.push(() => document.removeEventListener("visibilitychange", onVisibility));

  function resize() {
    const width = canvas.clientWidth || window.innerWidth;
    const height = canvas.clientHeight || window.innerHeight;
    if (!width || !height) return;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    kick();
  }
  const observer = new ResizeObserver(() => resize());
  observer.observe(canvas.parentElement || canvas);

  function dispose() {
    running = false;
    if (raf) cancelAnimationFrame(raf);
    camTween?.stop();
    stopLayout();
    if (walking) endWalk();
    observer.disconnect();
    offs.forEach((fn) => fn());
    controls.dispose();
    for (const frame of frames) {
      frame.userData.thumbTex?.dispose();
      frame.userData.fullTex?.dispose();
      frame.userData.mat.dispose();
      frame.userData.border.material.dispose();
    }
    scene.traverse((obj) => {
      if (obj.material) {
        const mats = [].concat(obj.material);
        for (const mat of mats) {
          mat.map?.dispose();
          mat.dispose();
        }
      }
    });
    plane.dispose();
    renderer.dispose();
  }

  resize();
  const t0 = performance.now();
  renderer.render(scene, camera);
  const firstFrameMs = performance.now() - t0;
  pumpVisible();
  updateUi();

  async function sampleFps(ms = 1000) {
    const start = performance.now();
    let framesDrawn = 0;
    await new Promise((resolve) => {
      const loop = (now) => {
        renderer.render(scene, camera);
        framesDrawn += 1;
        if (now - start < ms) requestAnimationFrame(loop);
        else resolve();
      };
      requestAnimationFrame(loop);
    });
    kick();
    return (framesDrawn * 1000) / (performance.now() - start);
  }

  return { firstFrameMs, sampleFps, highlight, open, back, hall, enter, resize, dispose };
}

function buildHall(scene) {
  scene.add(new THREE.HemisphereLight(0xd5cdc2, 0x1a1612, 1.15));
  const key = new THREE.DirectionalLight(0xfff4e6, 3.2);
  key.position.set(-1.5, 8.5, -3);
  key.target.position.set(0, 1.2, 3);
  scene.add(key, key.target);
  const fill = new THREE.DirectionalLight(0xe7e4f2, 1.15);
  fill.position.set(1.5, 4.5, 5);
  fill.target.position.set(0, 1.2, -4);
  scene.add(fill, fill.target);
  const bulb = new THREE.PointLight(0xfff6ec, 28, 16, 2);
  bulb.position.set(0, 2.5, 0);
  scene.add(bulb);

  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(15, 72),
    new THREE.MeshStandardMaterial({ color: 0x141210, roughness: 1, metalness: 0 }),
  );
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  const inner = new THREE.Mesh(
    new THREE.CircleGeometry(3.6, 64),
    new THREE.MeshStandardMaterial({ color: 0x1b1815, roughness: 1, metalness: 0 }),
  );
  inner.rotation.x = -Math.PI / 2;
  inner.position.y = 0.004;
  scene.add(inner);
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(3.55, 3.62, 80),
    new THREE.MeshBasicMaterial({ color: 0x2e2a25, side: THREE.DoubleSide }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.008;
  scene.add(ring);
}

function buildWall(scene, room, slots) {
  if (room.kind === "window") {
    const radial = new THREE.Vector3(Math.sin(room.angle), 0, Math.cos(room.angle));
    const right = new THREE.Vector3(radial.z, 0, -radial.x);
    let reach = 1.6;
    for (const slot of slots) reach = Math.max(reach, Math.abs(slot.p.dot(right)) + slot.w / 2);
    const width = Math.min(6.4, reach * 2 + 0.9);
    const wall = new THREE.Mesh(
      new THREE.PlaneGeometry(width, 3.35),
      new THREE.MeshStandardMaterial({ color: room.wall, roughness: 0.94, metalness: 0 }),
    );
    wall.position.copy(radial).multiplyScalar(WALL_R);
    wall.position.y = 1.62;
    wall.lookAt(0, 1.62, 0);
    scene.add(wall);
    return;
  }
  const wall = new THREE.Mesh(
    new THREE.CylinderGeometry(WALL_R, WALL_R, 3.35, 72, 1, true, room.angle - room.arc / 2, room.arc),
    new THREE.MeshStandardMaterial({ color: room.wall, roughness: 0.93, metalness: 0, side: THREE.BackSide }),
  );
  wall.position.y = 1.62;
  scene.add(wall);
  if (room === ROOMS.ebg) {
    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(WALL_R + 0.02, WALL_R + 0.02, 0.07, 48, 1, true, room.angle - room.arc / 2, room.arc),
      new THREE.MeshBasicMaterial({ color: 0x6a4a30, side: THREE.DoubleSide }),
    );
    plinth.position.y = 0.045;
    scene.add(plinth);
  }
}

function addDoor(scene, doors, room) {
  const a = room.angle;
  const accent = new THREE.MeshBasicMaterial({ color: room.accent });
  const lineLen = 2.4;
  const mid = 1.7 + lineLen / 2;
  const line = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.008, lineLen), accent);
  line.position.set(Math.sin(a) * mid, 0.012, Math.cos(a) * mid);
  line.lookAt(Math.sin(a) * (mid + 1), 0.012, Math.cos(a) * (mid + 1));
  line.userData.door = sectionId(room);
  scene.add(line);
  doors.push(line);

  const glow = new THREE.PointLight(room.accent, 3.5, 4.2, 2);
  glow.position.set(Math.sin(a) * 2.2, 0.6, Math.cos(a) * 2.2);
  scene.add(glow);

  const dark = sectionId(room) === "bh" || sectionId(room) === "photo";
  const label = makeLabel(room.name, room.sub || room.num, dark ? "#211c17" : "#f2ead9", "#" + room.accent.toString(16).padStart(6, "0"));
  // Side titles sit toward the window so the whole name is in the opening view.
  let titleAngle = a;
  if (room.kind !== "window" && Math.abs(a) > 0.2) {
    titleAngle = a + Math.sign(Math.PI - a) * (room.arc / 2 - 0.08);
  }
  const r = WALL_R - 0.3;
  const y = room.kind === "window" ? 2.7 : 2.78;
  label.position.set(Math.sin(titleAngle) * r, y, Math.cos(titleAngle) * r);
  label.lookAt(0, y, 2.4);
  label.userData.door = sectionId(room);
  scene.add(label);
  doors.push(label);
}

function sectionId(room) {
  return Object.keys(ROOMS).find((key) => ROOMS[key] === room);
}

function makeLabel(main, sub, color, accent) {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = sub ? 360 : 240;
  const g = canvas.getContext("2d");
  g.clearRect(0, 0, canvas.width, canvas.height);
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillStyle = color;
  let size = 78;
  g.font = `600 ${size}px Unbounded, "Space Grotesk", sans-serif`;
  while (g.measureText(main).width > 940 && size > 46) {
    size -= 4;
    g.font = `600 ${size}px Unbounded, "Space Grotesk", sans-serif`;
  }
  g.fillText(main, 512, sub ? 130 : 110);
  g.fillStyle = accent;
  g.fillRect(392, sub ? 188 : 168, 240, 6);
  if (sub) {
    g.fillStyle = color;
    g.font = '400 36px "Space Grotesk", sans-serif';
    g.fillText(sub, 512, 250);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(sub ? 2.35 : 2.15, sub ? 0.82 : 0.5), mat);
  return mesh;
}

function makeFrame(plane, room, wall, grid, helix) {
  const mat = new THREE.MeshBasicMaterial({ color: room.placeholder });
  const art = new THREE.Mesh(plane, mat);
  art.scale.set(wall.w, wall.h, 1);
  art.position.z = 0.02;
  art.userData.frameId = wall.item.id;
  const borderMat = new THREE.MeshBasicMaterial({ color: room.border });
  const border = new THREE.Mesh(plane, borderMat);
  border.scale.set(wall.w + 0.028, wall.h + 0.028, 1);
  border.position.z = 0.004;
  border.raycast = () => {};
  const group = new THREE.Group();
  group.add(border, art);
  group.position.copy(wall.p);
  group.quaternion.copy(wall.q);
  group.userData = {
    item: wall.item,
    section: wall.item.section,
    art,
    border,
    mat,
    accent: room.accent,
    borderColor: room.border,
    placeholder: room.placeholder,
    shown: wall.p.clone(),
    nudge: 0,
    layouts: { wall, grid, helix },
    thumbTex: null,
    fullTex: null,
    thumbQueued: false,
    fullLoading: false,
  };
  return group;
}

function splitRows(items) {
  const top = Math.ceil(items.length / 2);
  return [items.slice(0, top), items.slice(top)];
}

function rowCenters(row, h, gap) {
  const widths = row.map((it) => h * (it.w / it.h));
  const total = widths.reduce((sum, w) => sum + w, 0) + gap * Math.max(0, row.length - 1);
  let x = -total / 2;
  return widths.map((w) => {
    const center = x + w / 2;
    x += w + gap;
    return { w, center };
  });
}

function fitHeight(rows, limit) {
  const gap = 0.1;
  let h = 1.02;
  const widthOf = (row, hh) => (
    row.reduce((sum, it) => sum + hh * (it.w / it.h), 0) + gap * Math.max(0, row.length - 1)
  );
  const widest = Math.max(...rows.filter((row) => row.length).map((row) => widthOf(row, h)));
  if (widest > limit) h *= limit / widest;
  return Math.max(0.36, h);
}

function layoutArc(items, angle, radius, arc) {
  const rows = splitRows(items);
  const gap = 0.1;
  const h = fitHeight(rows, radius * arc * 0.92);
  const gapY = 0.13;
  const mid = 1.42;
  const ys = rows[1].length ? [mid + (h + gapY) / 2, mid - (h + gapY) / 2] : [mid];
  const out = [];
  rows.forEach((row, index) => {
    if (!row.length) return;
    const placed = rowCenters(row, h, gap);
    row.forEach((item, i) => {
      const a = angle + placed[i].center / radius;
      const p = new THREE.Vector3(Math.sin(a) * radius, ys[index], Math.cos(a) * radius);
      _dummy.position.copy(p);
      _dummy.lookAt(0, ys[index], 0);
      out.push({ item, p: p.clone(), q: _dummy.quaternion.clone(), w: placed[i].w, h });
    });
  });
  return out;
}

function layoutFlat(items, angle, radius) {
  const rows = splitRows(items);
  const gap = 0.1;
  const h = fitHeight(rows, 5.5);
  const gapY = 0.13;
  const mid = 1.42;
  const ys = rows[1].length ? [mid + (h + gapY) / 2, mid - (h + gapY) / 2] : [mid];
  const radial = new THREE.Vector3(Math.sin(angle), 0, Math.cos(angle));
  const right = new THREE.Vector3(radial.z, 0, -radial.x);
  const out = [];
  rows.forEach((row, index) => {
    if (!row.length) return;
    const placed = rowCenters(row, h, gap);
    row.forEach((item, i) => {
      const p = radial.clone().multiplyScalar(radius).addScaledVector(right, placed[i].center);
      p.y = ys[index];
      _dummy.position.copy(p);
      _dummy.lookAt(0, p.y, 0);
      out.push({ item, p: p.clone(), q: _dummy.quaternion.clone(), w: placed[i].w, h });
    });
  });
  return out;
}

function layoutGrid(items, angle) {
  const n = items.length;
  const cols = Math.ceil(Math.sqrt(n));
  const rowCount = Math.ceil(n / cols);
  const gap = 0.1;
  let cellH = 0.72;
  const maxAspect = Math.max(...items.map((it) => it.w / it.h));
  let cellW = cellH * maxAspect;
  const gridW = cols * cellW + (cols - 1) * gap;
  const gridH = rowCount * cellH + (rowCount - 1) * gap;
  const scale = Math.min(1, 5.3 / gridW, 2.9 / gridH);
  cellH *= scale;
  cellW *= scale;
  const radial = new THREE.Vector3(Math.sin(angle), 0, Math.cos(angle));
  const right = new THREE.Vector3(radial.z, 0, -radial.x);
  const origin = radial.clone().multiplyScalar(WALL_R - 0.7);
  const map = new Map();
  const spanH = rowCount * cellH + (rowCount - 1) * gap;
  items.forEach((item, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const inRow = row === rowCount - 1 ? n - row * cols : cols;
    const rowW = inRow * cellW + (inRow - 1) * gap;
    const x = col * (cellW + gap) + cellW / 2 - rowW / 2;
    const y = spanH / 2 - (row * (cellH + gap) + cellH / 2);
    const fw = cellH * (item.w / item.h);
    const p = origin.clone().addScaledVector(right, x);
    p.y = 1.42 + y;
    _dummy.position.copy(p);
    _dummy.lookAt(0, p.y, 0);
    map.set(item.id, { p: p.clone(), q: _dummy.quaternion.clone(), w: fw, h: cellH, item });
  });
  return map;
}

function layoutHelix(items, angle) {
  // Same construction as three.js css3d_periodictable: constant angle step,
  // constant rise, frames turned to face outward from the helix. Scaled down
  // so it sits in the room instead of the example's 900-unit radius.
  const n = items.length;
  const radial = new THREE.Vector3(Math.sin(angle), 0, Math.cos(angle));
  const right = new THREE.Vector3(radial.z, 0, -radial.x);
  const origin = radial.clone().multiplyScalar(4.8);
  const turns = n > 16 ? 2 : 1.55;
  const radius = 1.2;
  const span = Math.min(2.4, Math.max(1.5, n * 0.08));
  const hh = Math.min(0.58, 1.7 / Math.sqrt(n));
  const map = new Map();
  items.forEach((item, i) => {
    const theta = i * ((Math.PI * 2 * turns) / n) + Math.PI;
    const y = (i - (n - 1) / 2) * (span / n);
    const local = new THREE.Vector3(radius * Math.sin(theta), y, radius * Math.cos(theta));
    const p = origin.clone()
      .addScaledVector(right, local.x)
      .add(new THREE.Vector3(0, local.y, 0))
      .addScaledVector(radial, local.z);
    p.y += 1.42;
    _dummy.position.copy(p);
    _dummy.lookAt(0, p.y, 0);
    map.set(item.id, { p: p.clone(), q: _dummy.quaternion.clone(), w: hh * (item.w / item.h), h: hh, item });
  });
  return map;
}
