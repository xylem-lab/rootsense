/* The fifth step of the descent: the 200 m field, rebuilt in WebGL.
   stack.js drives F from 0 to 1 as you scroll past the probe. Over that
   range the CSS stack scales up and fades, this canvas fades in on the same
   block, and the camera turns and pulls in until the field spans the
   screen. At F = 1 the scroll lets go and the field is yours: drag to turn
   it, pinch or the buttons to zoom.

   What is in it, all from img/plate-3.jpg through tools/detect_field.py:
   - the satellite image on top, the baked soil profile on the sides;
   - a tree on every dark crown found in the image, sized from the crown
     and coloured from the pixels under it;
   - grass tufts where the image is open green, none on the red paths;
   - the three stations at their surveyed offsets, drawn larger than life
     (a 2 m mast would be a speck on a 200 m field). */
import * as THREE from 'three';
import { OrbitControls } from './vendor/three/OrbitControls.js';
import { RoomEnvironment } from './vendor/three/RoomEnvironment.js';

const FIELD = window.RS_FIELD;
const stage = document.querySelector('.descent-stage');
const canvas = document.getElementById('field3d');
const ui = document.getElementById('field3d-ui');
if (FIELD && stage && canvas && ui) start();

function start() {
  const EXT = FIELD.extent;             // 200 m
  const DEPTH = EXT * 0.27;             // the same depth ratio as the CSS block
  const FOV = 32;
  const deg = Math.PI / 180;
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* Two levels of quality. "low" is for small laptops, phones and
     integrated graphics: no shadows, no grass, two crown blobs per tree,
     one pixel per CSS pixel. ?quality=low or ?quality=high forces one. */
  let LOW = pickLow();
  function pickLow() {
    const asked = new URLSearchParams(location.search).get('quality');
    if (asked === 'low') return true;
    if (asked === 'high') return false;
    let gpu = '';
    try {
      const gl = document.createElement('canvas').getContext('webgl');
      const ext = gl && gl.getExtension('WEBGL_debug_renderer_info');
      if (ext) gpu = gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '';
    } catch (e) { /* no WebGL info: judge by the device alone */ }
    const mem = navigator.deviceMemory || 8, cores = navigator.hardwareConcurrency || 8;
    return coarse || mem <= 4 || cores <= 4 || /Intel|Mali|Adreno|PowerVR|SwiftShader|llvmpipe|Software/i.test(gpu);
  }
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !LOW, alpha: true, powerPreference: 'high-performance' });
  let DPR = LOW ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
  renderer.setPixelRatio(DPR);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = !LOW;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.35;

  const camera = new THREE.PerspectiveCamera(FOV, 1, 1, 4000);
  const target = new THREE.Vector3(0, 0, 0);

  /* ---- light: a high equatorial sun and a warm bounce off the soil ---- */
  scene.add(new THREE.HemisphereLight(0xdfe9f2, 0x5a3a24, 0.9));
  const sun = new THREE.DirectionalLight(0xfff1dc, 2.6);
  sun.position.set(90, 190, -70);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1536, 1536);
  Object.assign(sun.shadow.camera, { left: -130, right: 130, top: 130, bottom: -130, near: 10, far: 500 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.6;
  scene.add(sun);

  /* ---- the block ---- */
  const loader = new THREE.TextureLoader();
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  let pending = 3;                      /* two textures and the colour sample */
  function loaded() {
    renderer.shadowMap.needsUpdate = true;
    if (--pending === 0) {
      window.RS_3D_READY = true;
      window.dispatchEvent(new Event('scroll'));   /* let stack.js hand over */
    }
    wake();
  }
  function tex(url) {
    const t = loader.load(url, loaded);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = maxAniso;
    return t;
  }
  /* At the hand-over the block must look exactly like the CSS one: the
     image unlit, each side at the brightness its CSS filter gives it.
     So every face starts as pure emissive (toneMapped off, colour black)
     and fades to lit as the field comes alive (lightUp below). */
  const soilMap = tex('img/soil-s.jpg');
  function flatThenLit(map, shade) {
    const m = new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0xffffff, roughness: 1, toneMapped: false });
    m.userData.shade = shade;
    return m;
  }
  const sides = { e: flatThenLit(soilMap, 0.85), w: flatThenLit(soilMap, 0.6), s: flatThenLit(soilMap, 1), n: flatThenLit(soilMap, 0.7) };
  const base = new THREE.MeshStandardMaterial({ color: 0x2a1a10, roughness: 1 });
  const block = new THREE.Mesh(new THREE.BoxGeometry(EXT, DEPTH, EXT), [sides.e, sides.w, base, base, sides.s, sides.n]);
  block.position.y = -DEPTH / 2 - 0.02;
  block.receiveShadow = true;
  scene.add(block);

  const top = new THREE.Mesh(
    new THREE.PlaneGeometry(EXT, EXT),
    flatThenLit(tex('img/plate-3.jpg'), 1)
  );
  top.rotation.x = -Math.PI / 2;        // image top to the north, -z
  top.receiveShadow = true;
  scene.add(top);

  /* a soft shadow on the haze under the block */
  const glow = document.createElement('canvas');
  glow.width = glow.height = 128;
  const g2 = glow.getContext('2d');
  const grd = g2.createRadialGradient(64, 64, 10, 64, 64, 64);
  grd.addColorStop(0, 'rgba(0,0,0,.55)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
  g2.fillStyle = grd; g2.fillRect(0, 0, 128, 128);
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(EXT * 2, EXT * 2),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(glow), transparent: true, depthWrite: false }));
  pool.rotation.x = -Math.PI / 2;
  pool.position.y = -DEPTH - 30;
  scene.add(pool);
  const flat = [top.material, sides.e, sides.w, sides.s, sides.n];
  function lightUp(g) {
    flat.forEach((m) => {
      const sh = m.userData.shade;
      m.emissiveIntensity = (1 - g) * sh;
      m.color.setScalar(g * 0.4);       /* lit but not tone-mapped: keep it from blowing out */
    });
    pool.material.opacity = g;
  }

  /* trees and grass grow up out of the ground at the hand-over */
  const flora = new THREE.Group();
  scene.add(flora);

  /* ---- colour of the image under a point, for trees and grass ---- */
  let pick = null;
  const img = new Image();
  img.onload = () => {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const x = c.getContext('2d');
    x.drawImage(img, 0, 0, 256, 256);
    pick = x.getImageData(0, 0, 256, 256).data;
    colourise();
    loaded();
  };
  img.src = 'img/plate-3.jpg';
  function sample(wx, wz) {
    const px = Math.max(0, Math.min(255, Math.round((wx / EXT + 0.5) * 255)));
    const pz = Math.max(0, Math.min(255, Math.round((wz / EXT + 0.5) * 255)));
    const i = (pz * 256 + px) * 4;
    return [pick[i] / 255, pick[i + 1] / 255, pick[i + 2] / 255];
  }

  /* ---- seeded random, so the trees grow the same way every visit ---- */
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  /* ---- trees: a trunk and three lumpy crown blobs each ---- */
  function lumpy(detail, amount) {
    const geo = new THREE.IcosahedronGeometry(1, detail);
    const p = geo.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const n = 1 + amount * (Math.sin(v.x * 5.1 + v.y * 2.3) * Math.cos(v.z * 4.7 - v.y * 3.1));
      v.multiplyScalar(n);
      p.setXYZ(i, v.x, v.y, v.z);
    }
    geo.computeVertexNormals();
    return geo;
  }
  /* each station stands in its own clearing: drop any tree whose widest
     crown (main blob plus side blobs, about 1.7 x its radius) would reach
     within 5 m of a mast or its panel */
  const CLEAR = 5;
  const trees = FIELD.trees.filter(([x, z, r]) =>
    (window.RS_PINS || []).every((p) => Math.hypot(x - p.x, z - p.y) > r * 1.7 + CLEAR));
  const trunkGeo = new THREE.CylinderGeometry(0.16, 0.32, 1, 7);
  trunkGeo.translate(0, 0.5, 0);
  const trunks = new THREE.InstancedMesh(trunkGeo, new THREE.MeshStandardMaterial({ color: 0x4a3626, roughness: 0.9 }), trees.length);
  const crowns = new THREE.InstancedMesh(lumpy(1, 0.18), new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0 }), trees.length * 3);
  const BLOBS = LOW ? 2 : 3;
  crowns.count = trees.length * BLOBS;
  trunks.castShadow = crowns.castShadow = true;
  crowns.receiveShadow = true;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s3 = new THREE.Vector3(), p3 = new THREE.Vector3();
  const crownAt = [];
  trees.forEach(([x, z, r], i) => {
    const h = 1.6 + r * 0.9 + rnd() * 1.6;        // trunk to the crown
    const lean = (rnd() - 0.5) * 0.12;
    q.setFromEuler(new THREE.Euler(lean, rnd() * 6.28, -lean));
    trunks.setMatrixAt(i, m4.compose(p3.set(x, 0, z), q, s3.set(r * 0.28 + 0.6, h + r * 0.3, r * 0.28 + 0.6)));
    for (let k = 0; k < BLOBS; k++) {
      const a = rnd() * 6.28, d = k === 0 ? 0 : r * (0.35 + rnd() * 0.3);
      const rr = r * (k === 0 ? 0.95 : 0.6 + rnd() * 0.2);
      const cx = x + Math.cos(a) * d, cz = z + Math.sin(a) * d;
      const cy = h + rr * 0.55 + (k === 0 ? 0 : (rnd() - 0.3) * r * 0.3);
      q.setFromEuler(new THREE.Euler(0, rnd() * 6.28, 0));
      crowns.setMatrixAt(i * BLOBS + k, m4.compose(p3.set(cx, cy, cz), q, s3.set(rr, rr * (0.62 + rnd() * 0.18), rr)));
      crownAt.push([cx, cz, k]);
    }
  });
  flora.add(trunks, crowns);

  /* ---- grass and crop tufts: three thin blades fanned out ---- */
  const blade = new THREE.ConeGeometry(0.22, 1, 3, 1, true);
  blade.translate(0, 0.5, 0);
  const tuftGeo = new THREE.BufferGeometry();
  {
    const parts = [0, 1, 2].map((k) => {
      const b = blade.clone();
      b.rotateZ((k - 1) * 0.35);
      b.rotateY(k * 2.1);
      return b;
    });
    const pos = [], nor = [];
    parts.forEach((b) => {
      const g = b.toNonIndexed();
      pos.push(...g.attributes.position.array);
      nor.push(...g.attributes.normal.array);
    });
    tuftGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    tuftGeo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  }
  const grass = FIELD.grass.filter((_, i) => i % 3 !== 2);
  const tufts = new THREE.InstancedMesh(tuftGeo, new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.DoubleSide }), grass.length);
  tufts.receiveShadow = true;
  grass.forEach(([x, z, lush], i) => {
    const h = 0.35 + lush * 0.8 + rnd() * 0.35;
    q.setFromEuler(new THREE.Euler((rnd() - 0.5) * 0.3, rnd() * 6.28, 0));
    tufts.setMatrixAt(i, m4.compose(p3.set(x + (rnd() - 0.5) * 0.6, 0, z + (rnd() - 0.5) * 0.6), q, s3.set(0.8 + rnd() * 0.6, h, 0.8 + rnd() * 0.6)));
  });
  tufts.visible = !LOW;
  flora.add(tufts);

  function colourise() {
    const c = new THREE.Color();
    crownAt.forEach(([x, z, k], i) => {
      const [r, g, b] = sample(x, z);
      /* the image is shot from above in haze: lift and green the crowns a little */
      c.setRGB(r * 0.85 + 0.02, g * 1.02 + 0.05, b * 0.7, THREE.SRGBColorSpace);
      c.offsetHSL((rnd() - 0.5) * 0.03, 0.08, k === 0 ? 0 : 0.03);
      crowns.setColorAt(i, c);
    });
    crowns.instanceColor.needsUpdate = true;
    grass.forEach(([x, z, lush], i) => {
      const [r, g, b] = sample(x, z);
      c.setRGB(r * 0.9 + 0.04, g * 1.08 + 0.04, b * 0.6, THREE.SRGBColorSpace);
      c.offsetHSL(0, 0.05, (rnd() - 0.5) * 0.08);
      tufts.setColorAt(i, c);
    });
    tufts.instanceColor.needsUpdate = true;
  }

  /* ---- the stations ---- */
  const steel = new THREE.MeshStandardMaterial({ color: 0xc9d0d6, metalness: 1, roughness: 0.28 });
  const white = new THREE.MeshStandardMaterial({ color: 0xf1f1ec, metalness: 0, roughness: 0.45 });
  const lid = new THREE.MeshStandardMaterial({ color: 0xb8c0c6, metalness: 0.9, roughness: 0.32 });
  const cell = new THREE.MeshStandardMaterial({ color: 0x1b2a4e, metalness: 0.6, roughness: 0.18 });
  const led = new THREE.MeshBasicMaterial({ color: 0x5ee07f });
  function mesh(geo, mat, x, y, z) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    return m;
  }
  const tags = [], stations = [];
  const S_LIFE = 2.6;
  let S_CSS = 21;                       /* the CSS model is ~111/400 of the plate tall; set in measure */
  const pins = window.RS_PINS || [];
  pins.forEach((pin) => {
    const st = new THREE.Group();
    st.add(mesh(new THREE.CylinderGeometry(0.03, 0.035, 2.1, 12), steel, 0, 1.05, 0));
    st.add(mesh(new THREE.BoxGeometry(0.6, 0.03, 0.03), steel, 0, 1.95, 0));
    st.add(mesh(new THREE.BoxGeometry(0.26, 0.34, 0.14), white, 0, 1.35, 0.1));
    st.add(mesh(new THREE.BoxGeometry(0.28, 0.03, 0.16), lid, 0, 1.53, 0.1));
    st.add(mesh(new THREE.SphereGeometry(0.018, 8, 8), led, 0, 1.42, 0.172));
    st.add(mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.7, 6), steel, -0.26, 2.3, 0));
    const panel = new THREE.Group();
    panel.add(mesh(new THREE.BoxGeometry(0.5, 0.02, 0.36), cell, 0, 0, 0));
    panel.add(mesh(new THREE.BoxGeometry(0.52, 0.016, 0.38), lid, 0, -0.012, 0));
    panel.position.set(0.12, 2.08, 0);
    panel.rotation.x = -0.5;
    st.add(panel);
    st.position.set(pin.x, 0, pin.y);
    scene.add(st);
    stations.push(st);
    const el = document.createElement('span');
    el.className = 'field3d-tag';
    el.textContent = pin.id;
    ui.appendChild(el);
    el.setAttribute('role', 'button');
    el.setAttribute('tabindex', '0');
    el.setAttribute('aria-label', 'Go to station ' + pin.id);
    el.addEventListener('click', () => flyTo(st));
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flyTo(st); } });
    tags.push({ el, st });
  });

  /* ---- orbit, after the scroll lets go ---- */
  const controls = new OrbitControls(camera, canvas);
  controls.enabled = false;
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.enablePan = true;            /* right-drag, shift-drag or two fingers walk over the field */
  controls.screenSpacePanning = false;
  controls.panSpeed = 0.9;
  controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
  controls.enableZoom = false;          /* the wheel scrolls the page; zoom is pinch, ctrl+wheel or the buttons */
  controls.minPolarAngle = 12 * deg;
  controls.maxPolarAngle = 84 * deg;
  controls.minDistance = 4;
  controls.maxDistance = 700;
  controls.rotateSpeed = 0.6;
  controls.autoRotateSpeed = 0.5;
  controls.target.copy(target);
  let dragging = false;
  controls.addEventListener('start', () => { dragging = true; controls.autoRotate = false; ui.classList.add('touched'); });
  controls.addEventListener('end', () => { dragging = false; settle = performance.now(); wake(); });
  controls.addEventListener('change', () => { if (!inFrame) wake(); });

  function dolly(f) {
    const off = camera.position.clone().sub(controls.target);
    const d = Math.max(controls.minDistance, Math.min(controls.maxDistance, off.length() * f));
    camera.position.copy(controls.target).add(off.setLength(d));
    controls.autoRotate = false;
    wake();
  }
  canvas.addEventListener('wheel', (e) => {
    if (!live || !e.ctrlKey) return;    /* trackpad pinch arrives as ctrl+wheel */
    e.preventDefault();
    dolly(Math.exp(e.deltaY * 0.01));
  }, { passive: false });
  let pinch = 0;
  canvas.addEventListener('touchstart', (e) => { if (e.touches.length === 2) pinch = span(e); }, { passive: true });
  canvas.addEventListener('touchmove', (e) => {
    if (!live || e.touches.length !== 2 || !pinch) return;
    const s = span(e);
    dolly(pinch / s);
    pinch = s;
  }, { passive: true });
  function span(e) { return Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY); }
  ui.querySelector('[data-zoom="in"]').addEventListener('click', () => dolly(0.75));
  ui.querySelector('[data-zoom="out"]').addEventListener('click', () => dolly(1.33));
  ui.querySelector('[data-reset]').addEventListener('click', () => { fly = null; tween = { from: pose(), t0: performance.now(), to: endPose() }; });
  const goBox = ui.querySelector('[data-go]');
  stations.forEach((st, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'field3d-btn icon';
    b.textContent = pins[i].id;
    b.setAttribute('aria-label', 'Go to station ' + pins[i].id);
    b.addEventListener('click', () => flyTo(st));
    goBox.appendChild(b);
  });

  /* ---- walking: WASD or arrows move you over the ground, and a station
     button flies you to it ---- */
  const keys = new Set();
  /* up and down arrows stay with the page, so the keyboard can always scroll on */
  const MOVE = { KeyW: [0, 1], KeyS: [0, -1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
  window.addEventListener('keydown', (e) => {
    if (!live || !MOVE[e.code] || e.metaKey || e.ctrlKey || e.altKey) return;
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    e.preventDefault();
    keys.add(e.code);
    controls.autoRotate = false;
    ui.classList.add('touched');
    wake();
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => keys.clear());
  const HALF = EXT / 2;
  function keepOnField() {
    const t = controls.target;
    const cx = Math.max(-HALF, Math.min(HALF, t.x)), cz = Math.max(-HALF, Math.min(HALF, t.z));
    camera.position.x += cx - t.x; camera.position.z += cz - t.z;
    t.set(cx, Math.max(0, Math.min(12, t.y)), cz);
  }
  controls.addEventListener('change', keepOnField);
  let fly = null;
  function flyTo(st) {
    if (!live) return;
    controls.autoRotate = false;
    ui.classList.add('touched');
    const to = new THREE.Vector3(st.position.x, 3.2, st.position.z);
    const off = camera.position.clone().sub(controls.target);
    off.setLength(16);
    if (off.y < 5) off.y = 5;
    fly = { t0: performance.now(), fromT: controls.target.clone(), toT: to, fromP: camera.position.clone(), toP: to.clone().add(off) };
    wake();
  }
  let lastWalk = 0;
  function walk(now) {
    let moved = false;
    if (fly) {
      const t = smooth(clamp((now - fly.t0) / 900));
      controls.target.lerpVectors(fly.fromT, fly.toT, t);
      camera.position.lerpVectors(fly.fromP, fly.toP, t);
      if (t >= 1) fly = null;
      moved = true;
    }
    if (keys.size) {
      const dt = Math.min(0.05, (now - (lastWalk || now)) / 1000);
      const fwd = new THREE.Vector3();
      camera.getWorldDirection(fwd);
      fwd.y = 0; fwd.normalize();
      const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
      let fx = 0, rx = 0;
      keys.forEach((k) => { fx += MOVE[k][1]; rx += MOVE[k][0]; });
      const speed = Math.max(8, camera.position.distanceTo(controls.target)) * 0.9 * dt;
      const d = fwd.multiplyScalar(fx * speed).add(right.multiplyScalar(rx * speed));
      controls.target.add(d);
      camera.position.add(d);
      keepOnField();
      moved = true;
    }
    lastWalk = keys.size ? now : 0;
    return moved;
  }
  const grab = ui.querySelector('[data-grab]');
  grab.addEventListener('click', () => setGrab(!grabbed));

  /* on a phone the field only takes your finger once you ask it to, so a
     swipe still scrolls the page */
  let grabbed = !coarse;
  function setGrab(on) {
    grabbed = on;
    grab.textContent = on ? 'Done' : 'Turn the field';
    grab.setAttribute('aria-pressed', on ? 'true' : 'false');
    applyLive();
  }

  /* ---- the camera path, from the CSS block to the full field ----
     The first pose IS the CSS view: .scene has perspective 1600px with its
     origin at 50% 40%, the stack sits at the scene's centre, and at the
     probe step the stack is rotateX(60deg) rotateZ(10deg) with the field
     plate in its own plane. Inverting that gives a camera, in plate pixels,
     that sees the block exactly where the CSS drew it. */
  const PERSP = 1600, TILT = 60 * deg, TWIST = 10 * deg;
  let F = 0, live = false, tween = null, settle = 0;
  let W = 1, H = 1, A = null;
  function measure() {
    const r = stage.getBoundingClientRect();
    W = r.width; H = r.height;
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    camera.fov = 2 * Math.atan(H / 2 / PERSP) / deg;   /* CSS perspective: 1 px focal length = 1600 px */
    const plate = document.querySelector('.plate');
    const sc = document.querySelector('.scene');
    const w = plate ? plate.offsetWidth : 400;
    const k = EXT / w;                                  /* metres per CSS pixel */
    S_CSS = 111 / 400 * EXT / 2.75;                     /* CSS mast and antenna height, in model units */
    if (sc) {
      const b = sc.getBoundingClientRect();
      const O = [b.left + b.width / 2 - r.left, b.top + b.height / 2 - r.top];   /* stack origin */
      const E = [b.left + b.width / 2 - r.left, b.top + b.height * 0.4 - r.top];  /* perspective origin */
      /* screen = O + Rx(TILT) Rz(TWIST) local; the eye sits PERSP in front of E */
      const toLocal = (x, y, z) => {
        /* inverse of Rx then Rz: apply Rx(-TILT), then Rz(-TWIST) */
        const c1 = Math.cos(TILT), s1 = Math.sin(TILT);
        const y1 = y * c1 + z * s1, z1 = -y * s1 + z * c1;
        const c2 = Math.cos(TWIST), s2 = Math.sin(TWIST);
        return [x * c2 + y1 * s2, -x * s2 + y1 * c2, z1];
      };
      /* CSS local (x east, y south, z up) to three (x, z, y), in metres */
      const to3 = (l) => new THREE.Vector3(l[0] * k, l[2] * k, l[1] * k);
      const eye = to3(toLocal(E[0] - O[0], E[1] - O[1], PERSP));
      const look = to3(toLocal(0, 0, -1));
      const up = to3(toLocal(0, -1, 0));
      const m = new THREE.Matrix4().lookAt(eye, eye.clone().add(look), up);
      A = { pos: eye, q: new THREE.Quaternion().setFromRotationMatrix(m), ox: E[0] - W / 2, oy: E[1] - H / 2 };
    }
    wake();
  }
  function startPose() { return A || endPose(); }
  function endPose() {
    /* the block's diagonal spans the screen, on a phone the height does */
    const tanH = Math.tan(camera.fov * deg / 2);
    const across = Math.min(W, H * 1.25);
    const sp = new THREE.Spherical(EXT * 1.22 * H / (2 * tanH * across), 54 * deg, (startPose() === A ? sphOf(A.pos).theta : 10 * deg) + 52 * deg);
    const pos = target.clone().add(new THREE.Vector3().setFromSpherical(sp));
    const m = new THREE.Matrix4().lookAt(pos, target, new THREE.Vector3(0, 1, 0));
    return { pos, q: new THREE.Quaternion().setFromRotationMatrix(m), ox: 0, oy: H * 0.03 };
  }
  function sphOf(p) { return new THREE.Spherical().setFromVector3(p.clone().sub(target)); }
  function mix(a, b, t) {
    /* the eye swings round the field (the turn) and pulls in or out (the
       scale), while the view eases from the CSS framing to centred */
    const sa = sphOf(a.pos), sb = sphOf(b.pos);
    let dt = sb.theta - sa.theta;
    dt = Math.atan2(Math.sin(dt), Math.cos(dt));
    const sp = new THREE.Spherical(sa.radius + (sb.radius - sa.radius) * t, sa.phi + (sb.phi - sa.phi) * t, sa.theta + dt * t);
    return {
      pos: target.clone().add(new THREE.Vector3().setFromSpherical(sp)),
      q: a.q.clone().slerp(b.q, t),
      ox: a.ox + (b.ox - a.ox) * t,
      oy: a.oy + (b.oy - a.oy) * t
    };
  }
  let offX = 0, offY = 0;
  function pose() { return { pos: camera.position.clone(), q: camera.quaternion.clone(), ox: offX, oy: offY }; }
  function place(p) {
    camera.position.copy(p.pos);
    camera.quaternion.copy(p.q);
    offX = p.ox; offY = p.oy;
    camera.setViewOffset(W, H, -p.ox, -p.oy, W, H);
    camera.updateProjectionMatrix();
  }

  /* everything that grows with F, apart from the camera */
  let grown = -1;
  function grow(f) {
    if (f === grown) return;
    grown = f;
    lightUp(smooth(clamp(f / 0.45)));
    flora.scale.y = Math.max(0.001, smooth(clamp((f - 0.04) / 0.4)));
    const g = smooth(clamp(f / 0.6));
    stations.forEach((st) => { st.scale.setScalar(S_CSS + (S_LIFE - S_CSS) * g); st.rotation.y = 0.4 * g; });
    if (renderer.shadowMap.enabled) renderer.shadowMap.needsUpdate = true;
  }

  /* draw now, inside the scroll frame stack.js is already in, so the CSS
     block and this one swap on the same frame with no gap */
  function scripted() {
    grow(F);
    place(mix(startPose(), endPose(), smooth(F)));
    draw();
  }

  function applyLive() {
    const on = live && grabbed;
    controls.enabled = on;
    canvas.style.pointerEvents = on ? 'auto' : 'none';
    canvas.style.touchAction = on ? 'none' : 'pan-y';
  }

  let lowRes = false, restTimer = 0;
  function res(low) {
    if (low === lowRes) return;
    lowRes = low;
    renderer.setPixelRatio(low ? 1 : DPR);
    renderer.setSize(W, H, false);
  }
  window.RS_onField = function (f) {
    if (!LOW && f > 0.001 && f < 0.999 && Math.abs(f - F) > 1e-4) {
      res(true);
      clearTimeout(restTimer);
      restTimer = setTimeout(() => { res(false); wake(); }, 160);
    }
    F = f;
    const was = live;
    live = F >= 0.999;
    if (live && !was) {
      tween = null;
      fly = null;
      grow(1);
      place(endPose());
      controls.target.copy(target);
      controls.autoRotate = !reduced && !ui.classList.contains('touched');
      controls.update();
    }
    if (!live && was) {
      tween = { from: pose(), t0: performance.now(), toScroll: true };
    }
    applyLive();
    const on = F > 0.002 && window.RS_3D_READY;
    canvas.style.opacity = on ? '1' : '0';
    ui.style.setProperty('--u', smooth(clamp((F - 0.75) / 0.25)).toFixed(3));
    ui.style.setProperty('--t', on ? '1' : '0');
    ui.classList.toggle('live', live);
    if (on && !live && !tween) scripted(); else wake();
  };

  /* ---- the loop: runs only while the field is on screen ---- */
  let raf = 0, inView = false;
  new IntersectionObserver((es) => { inView = es[0].isIntersecting; wake(); }).observe(stage);
  /* one frame at a time: a wake() while a frame is booked or running only
     asks that frame to book one more */
  let again = false;
  function wake() {
    if (raf) { again = true; return; }
    if (inView && F > 0.001) raf = requestAnimationFrame(frame);
  }
  const v = new THREE.Vector3();
  let inFrame = false, lastT = 0, slow = 0, timed = 0;
  function goLow() {
    LOW = true;
    DPR = 1;
    renderer.shadowMap.enabled = false;
    scene.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => { m.needsUpdate = true; }); });
    tufts.visible = false;
    renderer.setPixelRatio(1);
    renderer.setSize(W, H, false);
  }
  function frame(now) {
    inFrame = true;
    /* time back-to-back frames only; a gap means we were idle */
    if (!LOW && lastT && now - lastT < 200) {
      timed++;
      if (now - lastT > 34) slow++;
      if (timed >= 45) { if (slow > 25) goLow(); timed = slow = 0; }
    }
    lastT = now;
    let busy = false;
    if (tween) {
      grow(F);
      const t = smooth(clamp((now - tween.t0) / 450));
      const to = tween.toScroll ? mix(startPose(), endPose(), smooth(F)) : tween.to;
      place(mix(tween.from, to, t));
      if (t >= 1) {
        if (!tween.toScroll) { controls.target.copy(target); controls.update(); }
        tween = null;
      }
      busy = true;
    } else if (live) {
      camera.setViewOffset(W, H, -offX, -offY, W, H);
      const walking = walk(now);
      busy = controls.update() || walking || controls.autoRotate || dragging;
    } else {
      grow(F);
      place(mix(startPose(), endPose(), smooth(F)));
    }
    draw();
    if (live && now - settle < 900) busy = true;   /* let the damping glide out */
    inFrame = false;
    raf = (busy || again) && inView && F > 0.001 ? requestAnimationFrame(frame) : 0;
    if (!raf) lastT = 0;
    again = false;
  }

  function draw() {
    renderer.render(scene, camera);
    tags.forEach(({ el, st }) => {
      v.set(st.position.x, 2.75 * st.scale.y, st.position.z).project(camera);
      el.style.transform = 'translate(' + ((v.x + 1) / 2 * W).toFixed(1) + 'px,' + ((1 - v.y) / 2 * H).toFixed(1) + 'px) translate(-50%, -100%)';
    });
  }

  function clamp(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function smooth(x) { return x * x * (3 - 2 * x); }
  window.addEventListener('resize', measure);
  measure();
  if (typeof window.RS_F === 'number') window.RS_onField(window.RS_F);
}
