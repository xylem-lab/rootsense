/* The hero's object: the same 200 m field as the fifth descent step, built
   in WebGL from the same data (field-data.js, plate-3.jpg), standing alone
   in a dark room. Trees and grass on the satellite image, the soil profile
   on the sides, the three stations at their surveyed spots, and a small
   satellite passing over. It turns to a new angle, rests, and turns again.
   No drop shadow under the block. */
import * as THREE from 'three';
import { RoomEnvironment } from './vendor/three/RoomEnvironment.js';
import { GLTFLoader } from './vendor/three/GLTFLoader.js';

const FIELD = window.RS_FIELD;
const canvas = document.getElementById('hero3d');
if (FIELD && canvas) start();

function start() {
  const EXT = FIELD.extent;             // 200 m
  const DEPTH = EXT * 0.27;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const LOW = coarse || (navigator.hardwareConcurrency || 8) <= 4;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, LOW ? 1.25 : 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.shadowMap.enabled = !LOW;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  /* the field never moves, the camera circles it: bake the shadows once,
     so they cannot crawl or shimmer as it turns */
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.3;

  const camera = new THREE.PerspectiveCamera(30, 1, 1, 5000);

  /* light: one warm key from the upper left, like a lamp in a dark room,
     and a faint cool fill so the far side does not go black */
  scene.add(new THREE.HemisphereLight(0xe8dccb, 0x2a1a10, 0.55));
  const key = new THREE.DirectionalLight(0xffd9a8, 3.2);
  key.position.set(-160, 220, 120);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -140, right: 140, top: 140, bottom: -140, near: 10, far: 700 });
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.6;
  scene.add(key);
  const fill = new THREE.DirectionalLight(0x9fb4d6, 0.5);
  fill.position.set(200, 80, -160);
  scene.add(fill);

  /* everything turns together */
  const world = new THREE.Group();
  scene.add(world);

  /* ---- the block ---- */
  const loader = new THREE.TextureLoader();
  const aniso = renderer.capabilities.getMaxAnisotropy();
  function tex(url) {
    const t = loader.load(url, () => { renderer.shadowMap.needsUpdate = true; wake(); });
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = aniso;
    return t;
  }
  const soil = tex('img/soil-s.jpg');
  const soilMat = new THREE.MeshStandardMaterial({ map: soil, roughness: 1 });
  const base = new THREE.MeshStandardMaterial({ color: 0x24160d, roughness: 1 });
  /* the satellite image is the block's own top face: a separate plane laid
     just above it fought the box for the same pixels and flickered */
  const topMat = new THREE.MeshStandardMaterial({ map: tex('img/plate-3.jpg'), roughness: 0.95 });
  const block = new THREE.Mesh(new THREE.BoxGeometry(EXT, DEPTH, EXT), [soilMat, soilMat, topMat, base, soilMat, soilMat]);
  block.position.y = -DEPTH / 2;
  block.receiveShadow = true;
  world.add(block);

  /* ---- colour of the image under a point ---- */
  let pick = null;
  const img = new Image();
  img.onload = () => {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const x = c.getContext('2d');
    x.drawImage(img, 0, 0, 256, 256);
    pick = x.getImageData(0, 0, 256, 256).data;
    colourise();
    wake();
  };
  img.src = 'img/plate-3.jpg';
  function sample(wx, wz) {
    const px = Math.max(0, Math.min(255, Math.round((wx / EXT + 0.5) * 255)));
    const pz = Math.max(0, Math.min(255, Math.round((wz / EXT + 0.5) * 255)));
    const i = (pz * 256 + px) * 4;
    return [pick[i] / 255, pick[i + 1] / 255, pick[i + 2] / 255];
  }
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  /* ---- trees ---- */
  function lumpy(detail, amount) {
    const geo = new THREE.IcosahedronGeometry(1, detail);
    const p = geo.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      v.multiplyScalar(1 + amount * (Math.sin(v.x * 5.1 + v.y * 2.3) * Math.cos(v.z * 4.7 - v.y * 3.1)));
      p.setXYZ(i, v.x, v.y, v.z);
    }
    geo.computeVertexNormals();
    return geo;
  }
  const pins = pinsOf();
  const LOG = pins.length ? { x: pins.reduce((a, p) => a + p.x, 0) / pins.length, y: pins.reduce((a, p) => a + p.y, 0) / pins.length } : { x: 0, y: 0 };
  /* ---- labels: a tag above each thing, kept on it every frame ---- */
  const room = canvas.parentElement;
  const tagged = [];
  function tag(text, obj, h, cls) {
    const el = document.createElement('span');
    el.className = 'tag3d' + (cls ? ' ' + cls : '');
    el.textContent = text;
    room.appendChild(el);
    tagged.push({ el, obj, h });
  }
  const v3 = new THREE.Vector3();
  function placeTags() {
    const w = canvas.clientWidth, hh = canvas.clientHeight;
    tagged.forEach(({ el, obj, h }) => {
      v3.set(0, h, 0);
      obj.localToWorld(v3);
      v3.project(camera);
      el.style.transform = 'translate(' + ((v3.x + 1) / 2 * w).toFixed(1) + 'px,' + ((1 - v3.y) / 2 * hh).toFixed(1) + 'px) translate(-50%, -100%)';
    });
  }

  const S = 9;                          /* stations drawn larger than life, so they read at this size */
  const CLEAR = 8;
  const trees = FIELD.trees.filter(([x, z, r]) => pins.concat([LOG]).every((p) => Math.hypot(x - p.x, z - p.y) > r * 1.7 + CLEAR));
  const trunkGeo = new THREE.CylinderGeometry(0.16, 0.32, 1, 7);
  trunkGeo.translate(0, 0.5, 0);
  const trunks = new THREE.InstancedMesh(trunkGeo, new THREE.MeshStandardMaterial({ color: 0x4a3626, roughness: 0.9 }), trees.length);
  const BLOBS = LOW ? 2 : 3;
  const crowns = new THREE.InstancedMesh(lumpy(1, 0.18), new THREE.MeshStandardMaterial({ roughness: 0.85 }), trees.length * BLOBS);
  trunks.castShadow = crowns.castShadow = true;
  crowns.receiveShadow = true;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s3 = new THREE.Vector3(), p3 = new THREE.Vector3();
  const crownAt = [];
  trees.forEach(([x, z, r], i) => {
    const h = 1.6 + r * 0.9 + rnd() * 1.6;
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
  world.add(trunks, crowns);

  /* ---- grass ---- */
  const blade = new THREE.ConeGeometry(0.22, 1, 3, 1, true);
  blade.translate(0, 0.5, 0);
  const tuftGeo = new THREE.BufferGeometry();
  {
    const pos = [], nor = [];
    [0, 1, 2].forEach((k) => {
      const b = blade.clone();
      b.rotateZ((k - 1) * 0.35);
      b.rotateY(k * 2.1);
      const g = b.toNonIndexed();
      pos.push(...g.attributes.position.array);
      nor.push(...g.attributes.normal.array);
    });
    tuftGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    tuftGeo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  }
  const grass = LOW ? [] : FIELD.grass.filter((_, i) => i % 3 !== 2);
  const tufts = new THREE.InstancedMesh(tuftGeo, new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.DoubleSide }), Math.max(grass.length, 1));
  tufts.count = grass.length;
  tufts.receiveShadow = true;
  grass.forEach(([x, z, lush], i) => {
    const h = 0.35 + lush * 0.8 + rnd() * 0.35;
    q.setFromEuler(new THREE.Euler((rnd() - 0.5) * 0.3, rnd() * 6.28, 0));
    tufts.setMatrixAt(i, m4.compose(p3.set(x + (rnd() - 0.5) * 0.6, 0, z + (rnd() - 0.5) * 0.6), q, s3.set(0.8 + rnd() * 0.6, h, 0.8 + rnd() * 0.6)));
  });
  world.add(tufts);

  function colourise() {
    const c = new THREE.Color();
    crownAt.forEach(([x, z, k], i) => {
      const [r, g, b] = sample(x, z);
      c.setRGB(r * 0.85 + 0.02, g * 1.02 + 0.05, b * 0.7, THREE.SRGBColorSpace);
      c.offsetHSL((rnd() - 0.5) * 0.03, 0.08, k === 0 ? 0 : 0.03);
      crowns.setColorAt(i, c);
    });
    crowns.instanceColor.needsUpdate = true;
    if (grass.length) {
      grass.forEach(([x, z], i) => {
        const [r, g, b] = sample(x, z);
        c.setRGB(r * 0.9 + 0.04, g * 1.08 + 0.04, b * 0.6, THREE.SRGBColorSpace);
        c.offsetHSL(0, 0.05, (rnd() - 0.5) * 0.08);
        tufts.setColorAt(i, c);
      });
      tufts.instanceColor.needsUpdate = true;
    }
  }

  /* ---- the three stations ---- */
  const steel = new THREE.MeshStandardMaterial({ color: 0xc9d0d6, metalness: 1, roughness: 0.28 });
  const white = new THREE.MeshStandardMaterial({ color: 0xf1f1ec, roughness: 0.45 });
  const lid = new THREE.MeshStandardMaterial({ color: 0xb8c0c6, metalness: 0.9, roughness: 0.32 });
  const cell = new THREE.MeshStandardMaterial({ color: 0x1b2a4e, metalness: 0.6, roughness: 0.18 });
  const led = new THREE.MeshBasicMaterial({ color: 0x5ee07f });
  function mesh(geo, mat, x, y, z) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    return m;
  }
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
    st.scale.setScalar(S);
    st.rotation.y = 0.4;
    world.add(st);
    tag(pin.id, st, 3.1);
  });

  /* ---- the site data logger: the stations send their readings to it over
     a local radio link, and it relays them to the cloud. Drawn between the
     stations; its exact spot on the farm is not surveyed here. ---- */
  const lg = new THREE.Group();
  lg.add(mesh(new THREE.CylinderGeometry(0.04, 0.05, 2.8, 12), steel, 0, 1.4, 0));
  lg.add(mesh(new THREE.BoxGeometry(0.42, 0.5, 0.22), white, 0, 1.3, 0.14));
  lg.add(mesh(new THREE.BoxGeometry(0.44, 0.03, 0.24), lid, 0, 1.56, 0.14));
  lg.add(mesh(new THREE.SphereGeometry(0.022, 8, 8), led, 0.12, 1.4, 0.252));
  lg.add(mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.1, 6), steel, 0.16, 3.25, 0));
  const lp = new THREE.Group();
  lp.add(mesh(new THREE.BoxGeometry(0.7, 0.02, 0.5), cell, 0, 0, 0));
  lp.add(mesh(new THREE.BoxGeometry(0.72, 0.016, 0.52), lid, 0, -0.012, 0));
  lp.position.set(-0.1, 2.7, 0);
  lp.rotation.x = -0.5;
  lg.add(lp);
  lg.position.set(LOG.x, 0, LOG.y);
  lg.scale.setScalar(S);
  world.add(lg);
  tag('Logger', lg, 3.9, 'is-logger');

  /* ---- the satellite: NASA's own 3D model of SMAP (NASA/JPL-Caltech),
     compressed for the web in models/smap-web.glb ---- */
  const sat = new THREE.Group();
  new GLTFLoader().load('models/smap-web.glb', (gltf) => {
    const m = gltf.scene;
    const box = new THREE.Box3().setFromObject(m);
    const size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
    m.position.sub(mid);
    const holder = new THREE.Group();
    holder.add(m);
    holder.scale.setScalar(SAT_SIZE / Math.max(size.x, size.y, size.z));
    m.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
    sat.add(holder);
    wake();
  });
  scene.add(sat);
  const ORBIT_R = 150, ORBIT_Y = 125;
  const SAT_SIZE = 34, SAT_TILT = [0, 0, 0];

  /* ---- framing: the block and the orbit always fit the middle column ---- */
  /* the motion, as in Oryzo: turn to a new angle, rest a second, turn again */
  const view = { az: 32, el: 32 };
  let move = null, restUntil = 0;
  const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
  function nextMove(now) {
    const dir = Math.random() < 0.5 ? -1 : 1;
    move = { t0: now, dur: 4200, from: { ...view },
      to: { az: view.az + dir * (35 + Math.random() * 45), el: 24 + Math.random() * 16 } };
  }
  function stepView(now) {
    if (reduced) return;
    if (!move) { if (now >= restUntil) nextMove(now); return; }
    const k = Math.min(1, (now - move.t0) / move.dur), e = ease(k);
    view.az = move.from.az + (move.to.az - move.from.az) * e;
    view.el = move.from.el + (move.to.el - move.from.el) * e;
    if (k >= 1) { move = null; restUntil = now + 1800; }
  }
  function size() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    wake();
  }
  function placeCamera() {
    /* fit a sphere that holds the turning block (half diagonal ~141) */
    /* the block may take the middle third of a wide screen, so the two
       texts either side stay clear; on a tall phone, a third of the height */
    const R = 150;
    const wide = camera.aspect > 1;
    const t = Math.tan(camera.fov * Math.PI / 360);
    const half = Math.min(Math.atan(t * camera.aspect * (wide ? 0.52 : 0.94)), Math.atan(t * (wide ? 0.82 : 0.44)));
    const dist = R / Math.sin(half);
    const el = view.el * Math.PI / 180, az = view.az * Math.PI / 180;
    /* aim at the middle of the whole block, soil included, so it sits in
       the centre of the screen and not high on its top face */
    const cy = -DEPTH / 2 + 8 + bob;
    camera.position.set(Math.sin(az) * Math.cos(el) * dist, cy + Math.sin(el) * dist, Math.cos(az) * Math.cos(el) * dist);
    camera.lookAt(0, cy, 0);
    camera.near = Math.max(1, dist - 320);
    camera.far = dist + 320;
    camera.updateProjectionMatrix();
  }

  /* ---- render: continuous while on screen, still when reduced motion ---- */
  let bob = 0, running = false, visible = true, last = performance.now(), orbit = 0.6;
  function wake() { if (!running && visible) { running = true; last = performance.now(); requestAnimationFrame(frame); } }
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!reduced) orbit += dt * (Math.PI * 2 / 26);   /* the satellite passes every 26 s */
    stepView(now);
    bob = reduced ? 0 : -Math.sin(now / 1400) * 2.5;
    sat.position.set(Math.cos(orbit) * ORBIT_R, ORBIT_Y + Math.sin(orbit * 2) * 6, Math.sin(orbit) * ORBIT_R * 0.55);
    sat.rotation.set(SAT_TILT[0], -orbit + Math.PI / 2 + SAT_TILT[1], SAT_TILT[2]);
    placeCamera();
    renderer.render(scene, camera);
    placeTags();
    if (reduced) { running = false; return; }
    if (visible) requestAnimationFrame(frame); else running = false;
  }
  new IntersectionObserver(([e]) => { visible = e.isIntersecting && !document.hidden; wake(); }).observe(canvas);
  document.addEventListener('visibilitychange', () => { visible = !document.hidden; wake(); });
  window.addEventListener('resize', size);
  size();
}

/* station offsets in metres from the Kenya site centre, as stack.js does */
function pinsOf() {
  const site = window.RS && window.RS.sites.find((s) => s.id === 'ken-mky');
  if (!site) return [];
  const k = 111320;
  return site.stations.map((st) => ({ id: st.id,
    x: (st.lon - site.lon) * k * Math.cos(site.lat * Math.PI / 180),
    y: -(st.lat - site.lat) * k }));
}
