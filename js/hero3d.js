/* The hero, and the four scales. It opens on 9 km of Kenyan farmland seen
   from straight above, in real satellite imagery, with the 3 km satellite
   cell at its middle. Scrolling lifts that cell out of the land as a thin
   block, tilts the camera over and fades the land away, leaving the block in
   a dark room under NASA's SMAP satellite. Scrolling on steps down the
   scales, as the old descent did: each block turns back towards the top and
   fades, while the next one, a zoom into its red middle cell and a thicker
   block, grows out of that cell with a third of a turn.
     3 km   one SMAP and Sentinel-1 cell, split into its nine 1 km cells
     1 km   one 1 km cell, split into twenty-five 200 m cells
     200 m  the 200 m cell itself, the farm in its satellite image
     5 cm   the farm in 3D: trees, grass, stations A, B, C, the logger and
            the probes 5 cm down in its soil
   Between moves the block turns to a new angle and rests, as in Oryzo. */
import * as THREE from 'three';
import { RoomEnvironment } from './vendor/three/RoomEnvironment.js';
import { GLTFLoader } from './vendor/three/GLTFLoader.js';
import { OrbitControls } from './vendor/three/OrbitControls.js';

const FIELD = window.RS_FIELD;
const canvas = document.getElementById('hero3d');
const section = document.getElementById('top');
if (FIELD && canvas) start();

function start() {
  const EXT = FIELD.extent;             // 200 m
  const DEPTH = EXT * 0.27;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const NOEASE = /noease/.test(location.search);   /* for screenshots only */
  const LOW = coarse || (navigator.hardwareConcurrency || 8) <= 4;
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  /* starts moving at once, settles gently: for the first moves, so the first scroll shows */
  const eo = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return 1 - (1 - t) * (1 - t); };
  const lerp = (a, b, k) => a + (b - a) * k;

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

  /* ---- the blocks, one per scale. Each group's origin is the middle of
     its top face, so a block always stands down from y = 0 ---- */
  const loader = new THREE.TextureLoader();
  const aniso = renderer.capabilities.getMaxAnisotropy();
  function tex(url) {
    const t = loader.load(url, () => { renderer.shadowMap.needsUpdate = true; wake(); });
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = aniso;
    return t;
  }
  const soil = tex('img/soil-s.jpg');
  function canvasTex(draw) {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 1024;
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = aniso;
    draw(cv.getContext('2d'), () => { t.needsUpdate = true; wake(); });
    return t;
  }
  /* a satellite image with its grid and the middle cell we go into next */
  function gridTop(url, cells) {
    return canvasTex((c, done) => {
      const im = new Image();
      im.onload = () => {
        const N = 1024, s = N / cells;
        c.drawImage(im, 0, 0, N, N);
        c.strokeStyle = 'rgba(243,233,220,.55)';
        c.lineWidth = 3;
        c.beginPath();
        for (let k = 1; k < cells; k++) { c.moveTo(k * s, 0); c.lineTo(k * s, N); c.moveTo(0, k * s); c.lineTo(N, k * s); }
        c.stroke();
        const o = (N - s) / 2;
        c.strokeStyle = '#D01026';
        c.lineWidth = 11;
        c.strokeRect(o, o, s, s);
        done();
      };
      im.src = url;
    });
  }
  const SCALES = [
    { depth: EXT * 0.06, top: gridTop('img/plate-1.jpg', 3), from: 1 / 3 },
    { depth: EXT * 0.12, top: gridTop('img/plate-2.jpg', 5), from: 1 / 5 },
    { depth: DEPTH * 0.7, top: tex('img/plate-3.jpg'), from: 1 / 5 },   /* shallow enough to frame at the same size as the others */
  ];
  /* where each block's top sits in the column: under the one above, with a
     gap that grows, as on the first site */
  const STACK = [0];
  [1.15, 1.35].forEach((gap, k) => STACK.push(STACK[k] - SCALES[k].depth - EXT * gap));
  const base = new THREE.MeshStandardMaterial({ color: 0x24160d, roughness: 1 });
  const levels = SCALES.map((sc, i) => {
    const g = new THREE.Group();
    const side = new THREE.MeshStandardMaterial({ map: soil, roughness: 1 });
    const top = new THREE.MeshStandardMaterial({ map: sc.top, roughness: 0.95 });
    const b = new THREE.Mesh(new THREE.BoxGeometry(EXT, sc.depth, EXT), [side, side, top, base.clone(), side, side]);
    b.position.y = -sc.depth / 2;
    b.receiveShadow = true;
    g.add(b);
    world.add(g);
    return { g, depth: sc.depth, mats: null };
  });

  /* ---- the land around the 3 km cell: the 9 km image it sits in ---- */
  const ground = new THREE.Group();
  scene.add(ground);
  const landMat = new THREE.MeshStandardMaterial({ map: tex('img/plate-0.jpg'), roughness: 0.95, transparent: true,
    polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 8 });
  const landGeo = new THREE.PlaneGeometry(EXT * 3, EXT * 3);
  landGeo.rotateX(-Math.PI / 2);
  const landMesh = new THREE.Mesh(landGeo, landMat);
  landMesh.position.y = -0.8;
  ground.add(landMesh);
  /* the hole the cell leaves behind as it rises */
  const pitMat = new THREE.MeshBasicMaterial({ color: 0x140d08, transparent: true, opacity: 0 });
  const pitGeo = new THREE.PlaneGeometry(EXT, EXT);
  pitGeo.rotateX(-Math.PI / 2);
  const pit = new THREE.Mesh(pitGeo, pitMat);
  pit.position.y = -0.4;
  ground.add(pit);
  /* a thin frame marking the cell on the flat land */
  const H = EXT / 2 + 0.6;
  const frameMat = new THREE.LineBasicMaterial({ color: 0xf3e9dc, transparent: true, opacity: 0.9 });
  const plot = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(-H, 0.3, -H), new THREE.Vector3(H, 0.3, -H), new THREE.Vector3(H, 0.3, H), new THREE.Vector3(-H, 0.3, H)]), frameMat);
  scene.add(plot);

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
  function tag(text, obj, h, cls, lvl) {
    const el = document.createElement('span');
    el.className = 'tag3d' + (cls ? ' ' + cls : '');
    el.textContent = text;
    room.appendChild(el);
    tagged.push({ el, obj, h, lvl });
  }
  const v3 = new THREE.Vector3();
  function placeTags(show) {
    const w = canvas.clientWidth, hh = canvas.clientHeight;
    tagged.forEach(({ el, obj, h, lvl }) => {
      el.style.opacity = show[lvl].toFixed(3);
      if (show[lvl] < 0.01) return;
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
  /* everything that grows on the farm rides on the 200 m block */
  const life = new THREE.Group();
  levels[2].g.add(life);
  life.add(trunks, crowns);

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
  life.add(tufts);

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
    life.add(st);
    tag(pin.id, st, 3.1, '', 2);
  });

  /* ---- the probe, 5 cm down, as in the paper's figure: a small body with
     two steel prongs, lying flat. Drawn on the soil face nearest the
     camera, under the station closest to that face, much larger than life
     so it reads at this size. Its cable rises to the surface. ---- */
  let probe = null;
  {
    const near = pins.reduce((b, p) => (p.x > b.x ? p : b), pins[0] || { x: 0, y: 0 });
    const pz = clamp(near.y, -EXT / 2 + 16, EXT / 2 - 16);
    const PD = 5;                         /* 5 cm, at the probe's own drawn scale */
    const pg = new THREE.Group();
    const grey = new THREE.MeshStandardMaterial({ color: 0xdcdfe2, roughness: 0.4 });
    const cap = new THREE.MeshStandardMaterial({ color: 0x9aa1a7, roughness: 0.5 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.8, 2.6, 6.4), grey);
    body.position.z = 7;
    pg.add(body);
    const neck = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.0, 1.0), cap);
    neck.position.z = 3.4;
    pg.add(neck);
    [-0.65, 0.65].forEach((dy) => {
      const prong = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 11, 10), steel);
      prong.rotation.x = Math.PI / 2;
      prong.position.set(0, dy, -2.6);
      pg.add(prong);
    });
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, PD + 0.6, 8), new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.7 }));
    cable.position.set(0, (PD + 0.6) / 2, 9.6);
    pg.add(cable);
    pg.position.set(EXT / 2 + 0.7, -PD, pz);
    life.add(pg);
    tag('Probe at 5 cm', pg, -1.6, 'is-probe', 2);
    probe = pg;
  }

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
  life.add(lg);
  tag('Logger', lg, 3.9, 'is-logger', 2);

  /* every material of a block, with its own resting opacity, so a whole
     block can fade as one */
  levels.forEach((lv) => {
    const seen = new Map();
    lv.g.traverse((o) => {
      if (!o.material) return;
      (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => {
        if (seen.has(m)) return;
        seen.set(m, m.opacity);
        m.transparent = true;
      });
    });
    lv.mats = Array.from(seen);
  });
  function setOpacity(lv, o) {
    lv.g.visible = o > 0.005;
    lv.mats.forEach(([m, b]) => { m.opacity = b * o; });
  }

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
  const SPLIT = 0.5;   /* the plain top: half the screen, as in .hero3d's clip */
  const ORBIT_R = 150, ORBIT_Y = 125;
  const SAT_SIZE = 34, SAT_TILT = [0, 0, 0];

  /* the motion, as in Oryzo: turn to a new angle, rest a second, turn again */
  const view = { az: 32, el: 32 };
  const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
  function size() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    wake();
  }
  /* ---- scroll: 0 at the top of the hero, 1 where the page moves on ---- */
  function progress() {
    const r = section.getBoundingClientRect();
    const span = r.height - window.innerHeight;
    return span > 0 ? clamp(-r.top / span, 0, 1) : 1;
  }
  let lastP = -1, lastT = -1;
  const steps = Array.from(section.querySelectorAll('.hs3 .step'));

  /* one framing for all three blocks */
  let fitK = 1;
  function placeCamera(k, lift, narrow, up, aimDepth) {
    /* fit a sphere that holds the turning block, the deepest one included */
    const R = 155;
    const wide = camera.aspect > 1;
    const t = Math.tan(camera.fov * Math.PI / 360);
    const half = Math.min(Math.atan(t * camera.aspect * (wide ? lerp(0.52, 0.8 * fitK, narrow) : lerp(0.94, 1.08 * fitK, narrow))), Math.atan(t * (wide ? lerp(0.82, 1.2 * fitK, narrow) : lerp(0.44, 0.8 * fitK, narrow))));   /* wide: the room's blocks fill the height */
    const dist = R / Math.sin(half);
    /* from straight above, the 3 km cell takes 40% of a wide screen's width
       (80% of a phone's), so the 9 km around it fills the rest */
    const top = (EXT / (wide ? 0.4 : 0.8)) / 2 / (t * camera.aspect);
    const d = lerp(top, dist, k);
    /* between scales the camera swings back up towards the top */
    const elRoom = lerp(view.el, 66, up);
    const el = lerp(89.5, elRoom, k) * Math.PI / 180, az = lerp(0, view.az, k) * Math.PI / 180;
    const cy = lift + lerp(0, -aimDepth / 2 + 8 + bob, k);
    camera.position.set(Math.sin(az) * Math.cos(el) * d, cy + Math.sin(el) * d, Math.cos(az) * Math.cos(el) * d);
    camera.lookAt(0, cy, 0);
    camera.near = lerp(d * 0.35, Math.max(1, d - 700), k);
    camera.far = lerp(d + 1600, d + 700, k);
    camera.updateProjectionMatrix();
  }

  /* ---- a dotted line from the probe in the model to the probe card ---- */
  const NS = 'http://www.w3.org/2000/svg';
  const lead = document.createElementNS(NS, 'svg');
  lead.setAttribute('class', 'lead3d');
  lead.setAttribute('aria-hidden', 'true');
  const leadPath = document.createElementNS(NS, 'path');
  const leadDot = document.createElementNS(NS, 'circle');
  leadDot.setAttribute('r', '3');
  lead.append(leadPath, leadDot);
  room.appendChild(lead);
  const card = section.querySelector('.hs3 .probe-card');
  const copyEl = section.querySelector('.hs3-copy');
  const sideEl = section.querySelector('.hs3-side');
  function placeLead(show) {
    lead.style.opacity = show.toFixed(3);
    if (show < 0.01 || !probe || !card) return;
    v3.set(0, 0, 0);
    probe.localToWorld(v3);
    v3.project(camera);
    const w = canvas.clientWidth, hh = canvas.clientHeight;
    const x0 = (v3.x + 1) / 2 * w, y0 = (1 - v3.y) / 2 * hh;
    const rr = room.getBoundingClientRect(), cr = card.getBoundingClientRect();
    /* on a phone the card sits under the farm, so the line goes to its top */
    const below = cr.top > y0;
    const x1 = below ? cr.left - rr.left + cr.width * 0.3 : cr.left - rr.left - 6;
    const y1 = below ? cr.top - rr.top - 6 : cr.top - rr.top + cr.height / 2;
    leadPath.setAttribute('d', 'M' + x0.toFixed(1) + ' ' + y0.toFixed(1) + ' L' + x1.toFixed(1) + ' ' + y1.toFixed(1));
    leadDot.setAttribute('cx', x0.toFixed(1));
    leadDot.setAttribute('cy', y0.toFixed(1));
  }

  /* ---- explore: the farm full screen, to turn, zoom and move around ---- */
  let explore = false, controls = null;
  const openBtn = section.querySelector('.explore-open');
  const closeBtn = section.querySelector('.explore-close');
  function farmCentre() {
    const g = levels[2].g, c = new THREE.Vector3(0, -SCALES[2].depth * 0.3, 0);
    return g.localToWorld(c);
  }
  function setExplore(on) {
    if (on === explore) return;
    explore = on;
    room.classList.toggle('is-explore', on);
    document.documentElement.style.overflow = on ? 'hidden' : '';
    if (on) {
      if (!controls) {
        controls = new OrbitControls(camera, canvas);
        controls.enableDamping = true;
        controls.dampingFactor = 0.08;
        controls.rotateSpeed = 0.6;
        controls.minDistance = 40;
        controls.maxDistance = 900;
        controls.maxPolarAngle = 88 * Math.PI / 180;
        /* arrow keys move the farm on screen: up and down go up and down;
           shift with an arrow turns it */
        controls.screenSpacePanning = true;
        controls.keyPanSpeed = 28;
        controls.listenToKeyEvents(window);
      }
      canvas.style.touchAction = 'none';   /* a drag turns the farm while exploring */
      camera.clearViewOffset();
      controls.target.copy(farmCentre());
      controls.enabled = true;
      controls.update();
      camera.near = 0.5;
      camera.far = 6000;
      camera.updateProjectionMatrix();
      closeBtn && closeBtn.focus();
    } else {
      if (controls) controls.enabled = false;
      /* the controls block touch scrolling on the canvas; give it back, or a
         phone cannot scroll the page again after exploring */
      canvas.style.touchAction = '';
      openBtn && openBtn.focus({ preventScroll: true });
    }
    size();
  }
  openBtn && openBtn.addEventListener('click', () => setExplore(true));
  closeBtn && closeBtn.addEventListener('click', () => setExplore(false));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setExplore(false); });

  /* ---- render: continuous while on screen, still when reduced motion ---- */
  let pe = -1, bob = 0, running = false, visible = true, last = performance.now(), orbit = 0.6;
  function wake() { if (!running && visible) { running = true; last = performance.now(); requestAnimationFrame(frame); } }
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (pe < 0) pe = progress();
    if (!reduced) orbit += dt * (Math.PI * 2 / 26);   /* the satellite passes every 26 s */
    /* the scroll is eased once more here, so each move glides */
    const target = progress();
    pe += (target - pe) * (NOEASE ? 1 : 1 - Math.exp(-dt * 6));
    if (Math.abs(target - pe) < 0.0002) pe = target;
    const p = pe;
    /* the timeline, as fractions of the hero's scroll:
       .00 to .06  the title on a plain page; the land below opens to fill it
       .06 to .19  the 3 km cell lifts out and the land fades
       .19 to 1    the dark room and the scales: 3 km, 1 km, then the
                   200 m plot with its three stations */
    const O = NOEASE && /open0/.test(location.search) ? 0 : eo(0, 0.06, p);
    const rise = eo(0.05, 0.16, p), tilt = eo(0.05, 0.19, p), fade = sm(0.12, 0.19, p);
    const A = 1 - sm(0.058, 0.07, p);   /* gone only once the land has covered it */
    const R = sm(0.18, 0.22, p);
    /* the move into the room runs long and overlaps the rise, so it reads as one glide */
    const S = sm(0.12, 0.26, p);
    /* as on the first site: the scales move straight with the scroll, no
       holds and no motion of their own */
    /* the old block twists out as the new one twists in, in step with the scroll */
    const TR = 2 * clamp((p - 0.25) / 0.6, 0, 1);
    const T = TR;   /* no holds: the blocks move with every bit of scroll */
    const PC = sm(0.84, 0.89, p);
    if (p !== lastP) {
      const st = section.style;
      st.setProperty('--a', A.toFixed(3));
      st.setProperty('--o', O.toFixed(3));
      st.setProperty('--r', R.toFixed(3));
      st.setProperty('--s', S.toFixed(3));
      st.setProperty('--pc', PC.toFixed(3));
      /* the explore button follows the card in, once the farm has landed */
      st.setProperty('--eb', sm(0.88, 0.93, p).toFixed(3));
      /* the step you are on, and the dot on the ruler */
      const near = (k) => (1 - sm(0, 1, clamp(Math.abs(T - k) * 1.7, 0, 1))).toFixed(3);
      steps.forEach((el, k) => el.style.setProperty('--f', near(k)));
      lastP = p;
    }
    /* the scales, as on the first site: the blocks stack down a column.
       Each grows out of the red cell of the block above, turning a third
       of a turn as it drops into its place; the camera glides down with it
       and the blocks above stay, dimmed. All of it moves with the scroll. */
    levels.forEach((lv, j) => {
      const u = T - j;
      const e = j === 0 ? 1 : clamp(u + 1, 0, 1);
      const sc = j === 0 ? 1 : lerp(SCALES[j - 1].from, 1, e);
      const y = j === 0 ? 0 : lerp(STACK[j - 1], STACK[j], e);
      /* a block you have left fades out and rises off the top, so only
         the one you are on is in view */
      const past = clamp(u, 0, 1);   /* T is already eased: twist and rise run together */
      /* on a phone the text sits above the blocks, so a leaving block is gone before it gets there */
      const gone = camera.aspect < 0.9 ? sm(0, 0.45, u) : past;
      const o = (j === 0 ? 1 : clamp(e * 2.2, 0, 1)) * (1 - gone) * (u < -1 ? 0 : 1);
      setOpacity(lv, o);
      lv.g.visible = o > 0.003;
      lv.g.scale.setScalar(sc);
      /* in, it turns a third of a turn as it drops into place; out, it
         turns on the same way as it rises off */
      lv.g.position.y = y + past * EXT * 0.45;
      /* both ways the front of the block sweeps from right to left */
      lv.g.rotation.y = (1 - e) * 2 * Math.PI / 3 - past * 2 * Math.PI / 3;
    });
    if (T !== lastT) { renderer.shadowMap.needsUpdate = true; lastT = T; }
    const ti = Math.min(1, Math.floor(T)), tf = T - ti;
    const camY = lerp(STACK[ti], STACK[ti + 1], tf);
    const aimDepth = lerp(SCALES[ti].depth, SCALES[ti + 1].depth, tf) - camY * 2;
    /* the cell rises out of the land */
    const lift = rise * 30;
    world.position.y = lift;
    landMat.opacity = 1 - fade;
    pitMat.opacity = rise * (1 - fade) * 0.85;
    ground.visible = fade < 1;
    frameMat.opacity = 0.9 * (1 - sm(0.08, 0.2, p));
    plot.visible = frameMat.opacity > 0.01;
    /* the satellite belongs to the 3 km step only */
    const satK = 1 - sm(0.45, 0.9, T);   /* it leaves with the 3 km block, then fades */
    sat.visible = R > 0.01 && satK > 0.01;
    /* the room's own slow turning starts once the land has gone */
    /* as on the first site: one fixed tilt, and a slow, steady turn tied
       to the scroll, never a move of its own */
    view.el = 32; view.az = 32 + T * 16;
    bob = 0;
    /* the blocks are framed closer in the room, so the orbit tightens with them */
    /* on a phone the text sits above the blocks, so the orbit stays low and close */
    const tall = camera.aspect < 0.9;
    const oR = ORBIT_R * lerp(1, tall ? 0.6 : 0.72, S), oY = ORBIT_Y * lerp(1, tall ? 0.22 : 0.5, S);
    /* the orbit rides on the 3 km block: as that block rises away, the satellite rises with it */
    sat.position.set(Math.cos(orbit) * oR, lift + levels[0].g.position.y + oY + Math.sin(orbit * 2) * 6, Math.sin(orbit) * oR * 0.55);
    sat.rotation.set(SAT_TILT[0], -orbit + Math.PI / 2 + SAT_TILT[1], SAT_TILT[2]);
    if (explore) {
      controls.update();
      renderer.render(scene, camera);
      placeTags([0, 0, 1]);
      placeLead(0);
      requestAnimationFrame(frame);
      return;
    }
    placeCamera(tilt, lift, S, 0, aimDepth);
    /* while the picture sits in the lower part of the page, the camera
       frames the 3 km cell in the middle of that part */
    const w = canvas.clientWidth, h = canvas.clientHeight;
    /* on a phone the scales' text takes the top, so the blocks sit lower */
    const shift = (1 - O) * h * (1 - SPLIT) * 0.4;
    /* on a wide screen the blocks sit in the open space right of the text,
       a little less far right at 200 m to leave room for the probe card */
    const side = camera.aspect > 1.2 ? -S * w * 0.13 : 0;
    if (camera.aspect < 0.9 && S > 0 && copyEl && sideEl) {
      /* a phone: every block fills the same band, from under the text to
         above the probe card, measured on the page as it is */
      camera.clearViewOffset(); camera.zoom = 1; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
      const boxOf = (j) => {
        let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const yy of [STACK[j] + 12, STACK[j] - SCALES[j].depth]) {
          v3.set(sx * EXT / 2, yy + lift, sz * EXT / 2).project(camera);
          const px = v3.x * w / 2, py = -v3.y * h / 2;
          x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py);
        }
        return [x0, x1, y0, y1];
      };
      const a = boxOf(ti), b = boxOf(Math.min(2, ti + 1));
      const [x0, x1, y0, y1] = a.map((v, i) => lerp(v, b[i], tf));
      const roomTop = room.getBoundingClientRect().top;
      const bandTop = copyEl.getBoundingClientRect().bottom - roomTop + 48;   /* room for the station tags */
      const bandBot = sideEl.getBoundingClientRect().top - roomTop - 12;
      const z = clamp(Math.min((bandBot - bandTop) / (y1 - y0), (w - 24) / (x1 - x0)), 0.3, 3);
      const dy = (bandTop + bandBot) / 2 - h / 2 - z * (y0 + y1) / 2;
      camera.zoom = lerp(1, z, S);
      camera.updateProjectionMatrix();
      camera.setViewOffset(w, h, S * z * (x0 + x1) / 2, -(shift + S * dy), w, h);
    } else if (shift > 0.5 || side < -0.5) camera.setViewOffset(w, h, side, -shift, w, h); else camera.clearViewOffset();
    /* on a phone the text sits above the blocks: the satellite shrinks
       away before it reaches the words, and grows back below them */
    if (camera.aspect < 0.9 && copyEl) {
      camera.updateMatrixWorld();
      v3.copy(sat.position).project(camera);
      const sy = (1 - v3.y) / 2 * h;
      const textBottom = copyEl.getBoundingClientRect().bottom - room.getBoundingClientRect().top;
      sat.scale.setScalar(clamp((sy - textBottom - 40) / 60, 0, 1) * satK + 1e-4);
    } else sat.scale.setScalar(satK + 1e-4);
    renderer.render(scene, camera);
    placeTags([0, 0, R * sm(1.7, 2, T)]);
    placeLead(R * sm(1.8, 2, T) * PC);
    if (openBtn) openBtn.classList.toggle('is-on', sm(0.88, 0.93, p) > 0.5);
    if (reduced) { running = false; return; }
    if (visible) requestAnimationFrame(frame); else running = false;
  }
  new IntersectionObserver(([e]) => { visible = e.isIntersecting && !document.hidden; wake(); }).observe(canvas);
  document.addEventListener('visibilitychange', () => { visible = !document.hidden; wake(); });
  window.addEventListener('resize', size);
  window.addEventListener('scroll', wake, { passive: true });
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
