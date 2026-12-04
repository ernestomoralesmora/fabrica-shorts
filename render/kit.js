// Kit de piezas 3D reutilizables para las escenas. Claude compone las escenas con estas piezas.
// Todas las funciones devuelven THREE.Group/Mesh listos para añadir a la escena.
import * as THREE from 'three';

export const ease = x => x < 0 ? 0 : x > 1 ? 1 : x * x * (3 - 2 * x);
export const lerp = (a, b, k) => a + (b - a) * k;
export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
/** Aleatorio determinista (mismo resultado en cada fotograma). */
export function rand(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

export const M = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .7, metalness: .1, ...o });
export const glowM = (color, intensity = 1.5) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: intensity });
function shadows(g) { g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); return g; }
export function box(w, h, d, mat) { const x = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); x.castShadow = x.receiveShadow = true; return x; }

/** Libro antiguo con tapa que se abre: g.userData.cover.rotation.z = -Math.PI*0.9 (abierto); g.userData.glow = luz */
export function makeBook({ color = 0x6b2a17, gold = 0xd9a441 } = {}) {
  const g = new THREE.Group(); const leather = M(color, { roughness: .55 }); const au = M(gold, { metalness: .9, roughness: .3, emissive: 0x3a2500 });
  const pages = box(1.9, .32, 2.5, M(0xf1e4c2, { roughness: .9 })); pages.position.y = .2; g.add(pages);
  const back = box(2.05, .08, 2.65, leather); back.position.y = .02; g.add(back);
  const cover = new THREE.Group(); const cv = box(2.05, .08, 2.65, leather); cv.position.x = 1.025; cover.add(cv);
  const orn = box(1.2, .03, 1.6, au); orn.position.set(1.025, .05, 0); cover.add(orn);
  cover.position.set(-1.025, .4, 0); g.add(cover);
  const glow = new THREE.PointLight(0xffc766, 0, 8); glow.position.y = 1.2; g.add(glow);
  g.userData = { cover, glow }; return g;
}

/** Persona low-poly. userData: armL, armR (rotation.z/x para gestos), head, legs. hat: 'casco'|'gorra'|'sombrero'|'corona'|null */
export function makePerson({ color = 0x3b5b8c, skin = 0xd9a47c, pants = 0x1f2a44, hat = null, hatColor = 0xf5c542 } = {}) {
  const g = new THREE.Group(); const body = M(color);
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(.55, 1.1, 6, 12), body); torso.position.y = 1.9; g.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(.42, 20, 16), M(skin)); head.position.y = 3.05; g.add(head);
  for (const sx of [-.15, .15]) { const eye = new THREE.Mesh(new THREE.SphereGeometry(.05, 8, 8), M(0x111111)); eye.position.set(sx, 3.1, .38); g.add(eye); }
  if (hat === 'casco') { const h = new THREE.Mesh(new THREE.SphereGeometry(.46, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), M(hatColor, { roughness: .4 })); h.position.y = 3.12; g.add(h); }
  if (hat === 'gorra') { const h = new THREE.Mesh(new THREE.SphereGeometry(.44, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), M(hatColor)); h.position.y = 3.15; g.add(h); const v = box(.5, .05, .4, M(hatColor)); v.position.set(0, 3.2, .45); g.add(v); }
  if (hat === 'sombrero') { const b = new THREE.Mesh(new THREE.CylinderGeometry(.8, .8, .05, 24), M(hatColor)); b.position.y = 3.35; g.add(b); const t = new THREE.Mesh(new THREE.CylinderGeometry(.4, .45, .5, 24), M(hatColor)); t.position.y = 3.6; g.add(t); }
  if (hat === 'corona') { const c = new THREE.Mesh(new THREE.CylinderGeometry(.42, .42, .35, 8, 1, true), M(0xf5c542, { metalness: 1, roughness: .2, side: THREE.DoubleSide })); c.position.y = 3.5; g.add(c); }
  const legs = []; for (const sx of [-.25, .25]) { const leg = new THREE.Mesh(new THREE.CapsuleGeometry(.2, .9, 4, 8), M(pants)); leg.position.set(sx, .65, 0); g.add(leg); legs.push(leg); }
  const armL = new THREE.Group(), armR = new THREE.Group();
  for (const [a, sx] of [[armL, -.72], [armR, .72]]) { const m = new THREE.Mesh(new THREE.CapsuleGeometry(.16, .9, 4, 8), body); m.position.y = -.5; a.add(m); a.position.set(sx, 2.5, 0); g.add(a); }
  g.userData = { armL, armR, head, legs, torso }; return shadows(g);
}
/** Animación de caminar: llamar cada fotograma con t (segundos). */
export function walk(person, t, speed = 6) { const s = Math.sin(t * speed); const u = person.userData; u.legs[0].rotation.x = s * .5; u.legs[1].rotation.x = -s * .5; u.armL.rotation.x = -s * .4; u.armR.rotation.x = s * .4; }

/** Manojo de llaves (para colgar de una mano: person.userData.armR.add(keys); keys.position.y=-1.15) */
export function makeKeys() { const g = new THREE.Group(); const ring = new THREE.Mesh(new THREE.TorusGeometry(.18, .03, 8, 20), M(0xcccccc, { metalness: 1, roughness: .2 })); g.add(ring);
  for (let k = 0; k < 3; k++) { const kk = box(.06, .35, .02, M(0xd9b648, { metalness: 1, roughness: .25 })); kk.position.set(-.1 + k * .1, -.25, 0); kk.rotation.z = (k - 1) * .3; g.add(kk); } return g; }

/** Edificio monumental (catedral/iglesia/palacio). style: 'catedral'|'palacio'|'torre'. Alto ~17 unidades. */
export function makeBuilding({ style = 'catedral', stone = 0xb8a888, windows = 0xffb84a } = {}) {
  const g = new THREE.Group(); const st = M(stone, { roughness: .9 }); const win = () => glowM(windows, 1.5);
  if (style === 'torre') { const t = box(4, 20, 4, st); t.position.y = 10; g.add(t); for (let k = 0; k < 8; k++) for (const sx of [-1, 1]) { const w = box(.6, 1, .1, win()); w.position.set(sx, 2 + k * 2.3, 2.05); g.add(w); } return shadows(g); }
  const nave = box(7, 6, 8, st); nave.position.set(0, 3, -2); g.add(nave);
  if (style === 'catedral') for (const sx of [-3.2, 3.2]) {
    const tw = box(2.2, 12, 2.2, st); tw.position.set(sx, 6, 2.2); g.add(tw);
    const t2 = box(1.6, 3, 1.6, st); t2.position.set(sx, 13.5, 2.2); g.add(t2);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(1.1, 3.2, 4), M(0x7d8a7a)); cone.position.set(sx, 16.6, 2.2); cone.rotation.y = Math.PI / 4; g.add(cone);
    for (let k = 0; k < 4; k++) { const w = box(.5, 1.1, .1, win()); w.position.set(sx, 4 + k * 2.4, 3.32); g.add(w); }
  }
  if (style === 'palacio') { const wide = box(16, 7, 5, st); wide.position.set(0, 3.5, 0); g.add(wide); for (let k = 0; k < 7; k++) for (let r = 0; r < 2; r++) { const w = box(.8, 1.4, .1, win()); w.position.set(-6 + k * 2, 2 + r * 3, 2.55); g.add(w); } const dome = new THREE.Mesh(new THREE.SphereGeometry(2.2, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), M(0x7d8a7a)); dome.position.y = 7; g.add(dome); }
  const front = box(4.2, 8.5, 1.2, st); front.position.set(0, 4.25, 2.5); g.add(front);
  const door = box(1.6, 3, .1, M(0x2a1a10)); door.position.set(0, 1.5, 3.12); g.add(door);
  const rose = new THREE.Mesh(new THREE.CircleGeometry(.9, 24), glowM(windows, 2)); rose.position.set(0, 6.2, 3.12); g.add(rose);
  return shadows(g);
}

/** Skyline de ciudad nocturna (ancho ~40). */
export function makeSkyline({ seed = 7, count = 24 } = {}) { const g = new THREE.Group(); const r = rand(seed);
  for (let i = 0; i < count; i++) { const h = 4 + r() * 14, w = 1.5 + r() * 2; const b = box(w, h, w, M(0x2a2f3a)); b.position.set(-20 + i * 1.7, h / 2, -r() * 6); g.add(b);
    for (let k = 0; k < Math.floor(h / 1.5); k++) if (r() > .45) { const wi = box(.3, .4, .05, glowM(0xffd27a, 1.2)); wi.position.set(b.position.x + (r() - .5) * (w - .5), 1 + k * 1.4, b.position.z + w / 2 + .03); g.add(wi); } }
  return g; }

/** Habitación/garaje/sala: paredes, techo, puerta enrollable (userData.door.position.y = 0..4.6 para abrirla), bombilla (userData.bulb). */
export function makeRoom({ w = 8, h = 5, d = 8, wall = 0x3a3a40, withDoor = true } = {}) {
  const g = new THREE.Group(); const wm = M(wall);
  const lw = box(.4, h, d, wm); lw.position.set(-w / 2, h / 2, 0); g.add(lw); const rw = lw.clone(); rw.position.x = w / 2; g.add(rw);
  const bw = box(w + .4, h, .4, wm); bw.position.set(0, h / 2, -d / 2); g.add(bw); const rf = box(w + .4, .4, d + .4, wm); rf.position.set(0, h + .2, 0); g.add(rf);
  let door = null; if (withDoor) { door = new THREE.Group(); for (let k = 0; k < 8; k++) { const s = box(w - .4, h / 8, .15, M(k % 2 ? 0x9aa0a8 : 0x8a9098, { metalness: .6, roughness: .4 })); s.position.y = h / 16 + k * h / 8 * 1.03; door.add(s); } door.position.z = d / 2; g.add(door); }
  const bulb = new THREE.PointLight(0xfff0d0, 0, 14); bulb.position.set(0, h - .4, 0); g.add(bulb);
  g.userData = { door, bulb }; return g;
}

/** Bolsa de basura negra */
export function makeBag(s = 1) { const b = new THREE.Mesh(new THREE.SphereGeometry(.7 * s, 10, 8), M(0x111111, { roughness: .35, metalness: .2 })); b.scale.y = .85; b.position.y = .55 * s; b.castShadow = true; return b; }
/** Caja de cartón/madera */
export function makeCrate(w = 1.6, h = 1.2, d = 1.4, color = 0x9b7a4c) { const c = box(w, h, d, M(color)); c.position.y = h / 2; return c; }
/** Hoja de papel/documento/periódico tumbado */
export function makePaper(color = 0xd8d2c0) { return box(.9, .02, .65, M(color)); }

/** Montones de billetes. userData.stacks: array de fajos (animar su visible/position.y para que caigan). */
export function makeMoney({ count = 40, color = 0x4f8a4a } = {}) { const g = new THREE.Group(); const stacks = []; const bm = M(color, { roughness: .6 }), band = M(0xe8e0c0);
  for (let i = 0; i < count; i++) { const s = new THREE.Group(); s.add(box(1.4, .28, .65, bm)); s.add(box(.25, .3, .67, band)); const col = i % 8, row = Math.floor(i / 8);
    s.position.set(-3.5 + col + (row % 2) * .3, .14 + row * .29, ((col * 7) % 5) * .1 - .2); s.userData.baseY = s.position.y; g.add(s); stacks.push(s); }
  g.userData = { stacks }; return g; }
/** Lingote de oro */
export function makeGoldBar() { return box(1, .35, .5, M(0xf0c040, { metalness: 1, roughness: .2, emissive: 0x302000 })); }

/** Rejas de cárcel (ancho 9, alto 9) */
export function makeBars() { const g = new THREE.Group(); const m = M(0x555a63, { metalness: .9, roughness: .3 });
  for (let k = 0; k < 9; k++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(.09, .09, 9, 10), m); b.position.x = -4 + k; g.add(b); } const hb = box(9, .2, .2, m); hb.position.y = 2; g.add(hb); return g; }

/** Pedestal/vitrina de museo */
export function makePedestal() { const g = new THREE.Group(); const c = box(1.4, 2.2, 1.4, M(0x8a8478, { roughness: .8 })); c.position.y = 1.1; g.add(c); const t = box(2.6, .2, 3, M(0x9d968a)); t.position.y = 2.3; g.add(t); return g; }

/** Ordenador/pantalla que brilla (userData.screen material para cambiar color) */
export function makeComputer() { const g = new THREE.Group(); const desk = box(4, .15, 2, M(0x5a4030)); desk.position.y = 1.5; g.add(desk);
  const scr = glowM(0x3fa9ff, 1.2); const mon = box(2, 1.3, .1, scr); mon.position.set(0, 2.4, -.4); g.add(mon); const st = box(.15, .6, .15, M(0x222222)); st.position.set(0, 1.85, -.45); g.add(st);
  for (const sx of [-1.8, 1.8]) for (const sz of [-.8, .8]) { const l = box(.12, 1.5, .12, M(0x3a2a20)); l.position.set(sx, .75, sz); g.add(l); } g.userData = { screen: scr }; return shadows(g); }

/** Globo terráqueo estilizado */
export function makeGlobe(r = 3) { const g = new THREE.Group(); const s = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 24), M(0x1d4e89, { roughness: .5 })); g.add(s);
  const wire = new THREE.Mesh(new THREE.SphereGeometry(r * 1.01, 16, 12), new THREE.MeshBasicMaterial({ color: 0x7fd1ff, wireframe: true, transparent: true, opacity: .25 })); g.add(wire); return g; }

/** Coche simple */
export function makeCar(color = 0xa8322d) { const g = new THREE.Group(); const b = box(4, 1, 1.9, M(color, { metalness: .5, roughness: .35 })); b.position.y = .8; g.add(b);
  const c = box(2.2, .8, 1.7, M(0x223344, { metalness: .3, roughness: .2 })); c.position.set(-.2, 1.7, 0); g.add(c);
  for (const x of [-1.3, 1.3]) for (const z of [-.95, .95]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(.42, .42, .3, 16), M(0x111111)); w.rotation.x = Math.PI / 2; w.position.set(x, .42, z); g.add(w); }
  return shadows(g); }

/** Barco/velero */
export function makeShip(color = 0x6b4a2b) { const g = new THREE.Group(); const hull = box(6, 1.4, 2, M(color)); hull.position.y = .7; g.add(hull);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(.1, .1, 6, 8), M(0x4a3020)); mast.position.y = 4; g.add(mast);
  const sail = new THREE.Mesh(new THREE.PlaneGeometry(3, 4), M(0xeeeadd, { side: THREE.DoubleSide })); sail.position.set(.2, 4.2, 0); sail.rotation.y = Math.PI / 2; g.add(sail); return shadows(g); }

/** Montaña/colina */
export function makeMountain(h = 8, color = 0x4a5a4a) { const m = new THREE.Mesh(new THREE.ConeGeometry(h * .8, h, 7), M(color, { flatShading: true })); m.position.y = h / 2; return m; }
/** Árbol */
export function makeTree() { const g = new THREE.Group(); const t = new THREE.Mesh(new THREE.CylinderGeometry(.15, .2, 1.5, 6), M(0x5a3a20)); t.position.y = .75; g.add(t); const c = new THREE.Mesh(new THREE.ConeGeometry(.9, 2.2, 7), M(0x2f6b3a, { flatShading: true })); c.position.y = 2.4; g.add(c); return shadows(g); }

/** Texto 3D plano (sprite) — para símbolos o palabras cortas: '?', '!', '€', '1890'… */
export function textSprite(txt, { color = '#f5c542', size = 256, font = '900' } = {}) {
  const c = document.createElement('canvas'); c.width = size * Math.max(1, txt.length * .6); c.height = size; const x = c.getContext('2d');
  x.font = `${font} ${size * .8}px Montserrat, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = color; x.fillText(txt, c.width / 2, size / 2 + 10);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true })); s.scale.set(c.width / size, 1, 1); return s;
}

/** Partículas de polvo flotando (añadir una sola vez) */
export function makeDust({ count = 600, spread = 30, depth = 120, color = 0xffe0a0 } = {}) { const r = rand(3); const p = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) { p[i * 3] = (r() - .5) * spread; p[i * 3 + 1] = r() * 14; p[i * 3 + 2] = (r() - .5) * depth - depth / 3; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  return new THREE.Points(g, new THREE.PointsMaterial({ color, size: .06, transparent: true, opacity: .6 })); }

/** Coloca la cámara orbitando alrededor de un punto. */
export function orbit(cam, target, radius, angle, height) { cam.position.set(target.x + Math.sin(angle) * radius, target.y + height, target.z + Math.cos(angle) * radius); cam.lookAt(target.x, target.y, target.z); }
