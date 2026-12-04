// Escena de reserva: se usa si la escena generada por Claude no funciona tras varios intentos.
// Elige una pieza del kit para cada escena según las palabras de su descripción visual.
let sets = [];
const RULES = [
  [/dinero|billete|euro|d[oó]lar|millon|fortuna|pago/i, 'money'], [/c[aá]rcel|prisi[oó]n|rejas|condena|detenid/i, 'bars'],
  [/libro|c[oó]dice|documento|carta|manuscrit|mapa|papel/i, 'book'], [/catedral|iglesia|templo|museo|palacio|castillo/i, 'building'],
  [/ciudad|calle|edificios|noche urbana/i, 'skyline'], [/coche|veh[ií]culo|furgoneta|cami[oó]n/i, 'car'], [/barco|mar|naufrag|buque/i, 'ship'],
  [/ordenador|hacker|pantalla|internet|ordenadores/i, 'computer'], [/mundo|planeta|pa[ií]ses|global/i, 'globe'], [/oro|lingote|tesoro|joya/i, 'gold'],
  [/garaje|s[oó]tano|almac[eé]n|habitaci[oó]n/i, 'room'], [/monta[ñn]a|bosque|campo|desierto/i, 'nature'], [/.*/, 'person']
];
export function setup({ THREE, kit, scene, T }) {
  const guion = T.scenes;
  sets = guion.map((S, i) => {
    const vis = (S.visual || '') + ' ' + S.subs.map(x => x.text).join(' ');
    const kind = RULES.find(([re]) => re.test(vis))[1];
    const g = new THREE.Group(); g.position.z = -i * 30; scene.add(g);
    const add = o => { g.add(o); return o; };
    if (kind === 'money') add(kit.makeMoney());
    else if (kind === 'bars') { add(kit.makePerson()).position.z = -1; add(kit.makeBars()).position.set(0, 4.5, .8); }
    else if (kind === 'book') { add(kit.makePedestal()); const b = add(kit.makeBook()); b.position.y = 2.45; b.userData.glow.intensity = 8; g.userData.spin = b; }
    else if (kind === 'building') add(kit.makeBuilding({ style: i % 2 ? 'palacio' : 'catedral' })).scale.setScalar(.6);
    else if (kind === 'skyline') add(kit.makeSkyline({ seed: i + 1 })).scale.setScalar(.5);
    else if (kind === 'car') g.userData.spin = add(kit.makeCar());
    else if (kind === 'ship') g.userData.spin = add(kit.makeShip());
    else if (kind === 'computer') add(kit.makeComputer());
    else if (kind === 'globe') { const gl = add(kit.makeGlobe(2.2)); gl.position.y = 2.6; g.userData.spin = gl; }
    else if (kind === 'gold') for (let k = 0; k < 9; k++) { const b = add(kit.makeGoldBar()); b.position.set((k % 3 - 1) * 1.1, .18 + Math.floor(k / 3) * .36, 0); }
    else if (kind === 'room') { const r = add(kit.makeRoom()); r.userData.door.position.y = 4.6; r.userData.bulb.intensity = 30; add(kit.makeCrate()).position.set(1.5, .6, -1); add(kit.makeBag()).position.x = -1.5; }
    else if (kind === 'nature') { add(kit.makeMountain(6)).position.set(-2, 0, -6); add(kit.makeMountain(8, 0x3d4d3d)).position.set(3, 0, -9); for (let k = 0; k < 6; k++) add(kit.makeTree()).position.set(-3 + k * 1.2, 0, -1 - (k % 2)); }
    else g.userData.person = add(kit.makePerson({ hat: ['casco', 'gorra', 'sombrero', null][i % 4] }));
    g.userData.kind = kind; g.userData.big = ['building', 'skyline', 'nature'].includes(kind);
    return g;
  });
  scene.add(kit.makeDust());
}
export function update({ kit, camera, lights, scene }, t, s) {
  sets.forEach((g, i) => g.visible = i === s.index);
  const g = sets[s.index]; const z = g.position.z; const e = kit.ease(s.p);
  if (g.userData.spin) g.userData.spin.rotation.y = t * .5;
  if (g.userData.person) { g.userData.person.rotation.y = Math.sin(t) * .3; g.userData.person.userData.armR.rotation.z = .3 + Math.sin(t * 3) * .2; }
  lights.key.position.set(3, 9, z + 7); lights.key.target.position.set(0, 0, z);
  if (g.userData.big) { lights.moon.intensity = 2.4; lights.moon.target.position.set(0, 0, z); scene.fog.density = .015;
    kit.orbit(camera, { x: 0, y: 5, z }, kit.lerp(26, 20, e), -.4 + t * .08, 2 + e * 2); }
  else kit.orbit(camera, { x: 0, y: 1.8, z }, kit.lerp(12, 8.5, e), -.5 + t * .12, 2);
}
