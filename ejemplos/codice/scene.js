// EJEMPLO de escena generada para el guion "El robo del Códice Calixtino".
// Contrato: export setup(ctx) crea los objetos una vez; export update(ctx, t, s) coloca todo para el instante t.
// s = { id, index, lt (segundos dentro de la escena), d (duración), p (0..1), scene }.
// Puede devolver { badge, badgeOpacity, badgeColor, stamp, stampOpacity, stampAt } para controlar los rótulos.
let O;
export function setup({ THREE, kit, scene }) {
  O = {};
  O.book = kit.makeBook(); scene.add(O.book);
  O.ped = kit.makePedestal(); scene.add(O.ped);
  O.cat = kit.makeBuilding({ style: 'catedral' }); O.cat.position.set(0, 0, -30); scene.add(O.cat);
  O.man = kit.makePerson({ hat: 'casco' }); O.keys = kit.makeKeys(); O.keys.position.set(0, -1.15, .1); O.man.userData.armR.add(O.keys); scene.add(O.man);
  O.gar = kit.makeRoom(); O.gar.position.set(0, 0, -60); scene.add(O.gar);
  O.bags = []; for (let k = 0; k < 6; k++) { const b = kit.makeBag(1 + (k % 3) * .1); b.position.set(-2.5 + (k % 3) * 1.6, b.position.y, -1.5 + Math.floor(k / 3) * 1.4); O.gar.add(b); O.bags.push(b); }
  const r = kit.rand(5); for (let k = 0; k < 10; k++) { const p = kit.makePaper(); p.position.set((r() - .5) * 4, .02 + k * .005, .5 + (r() - .5) * 2.4); p.rotation.y = r() * 6; O.gar.add(p); }
  O.money = kit.makeMoney(); O.money.position.set(0, 0, -90); scene.add(O.money);
  O.bars = kit.makeBars(); scene.add(O.bars);
  O.dust = kit.makeDust(); scene.add(O.dust);
  O.qs = [0, 1, 2].map(() => { const s = kit.textSprite('?'); scene.add(s); return s; });
}
export function update({ kit, camera: cam, lights: L, scene }, t, s) {
  const { ease, lerp } = kit; const { id, lt, d, p } = s;
  for (const o of [O.book, O.ped, O.cat, O.man, O.gar, O.money, O.bars, ...O.qs]) o.visible = false;
  O.book.position.set(0, 0, 0); O.book.rotation.set(0, 0, 0); O.book.scale.setScalar(1); O.book.userData.cover.rotation.z = 0; O.book.userData.glow.intensity = 0;
  O.man.rotation.set(0, 0, 0); O.man.userData.armR.rotation.set(0, 0, 0); O.dust.rotation.y = t * .01;
  const catLight = () => { L.moon.intensity = 2.6; L.moon.target.position.set(0, 0, -30); scene.fog.density = .012; L.key.position.set(10, 20, -15); };

  if (id === 'gancho') {
    O.book.visible = O.ped.visible = true;
    O.book.position.set(0, 2.45 + .15 * Math.sin(t * 2), 0); O.book.rotation.y = t * .4; O.book.userData.glow.intensity = 6 + 3 * Math.sin(t * 3);
    cam.position.set(Math.sin(t * .3) * 7 * (1 - .3 * p), 4 + 2 * (1 - p), 9 - 3 * p); cam.lookAt(0, 2.6, 0);
    if (lt > d * .55) L.red.intensity = 30 * (.6 + .4 * Math.sin(t * 12));
    return { badgeOpacity: ease((lt - .3) / .4) * (1 - ease((lt - d * .45) / .3)) };
  }
  if (id === 'codice') {
    O.book.visible = true; O.book.position.set(0, .1, 0); O.book.rotation.y = -.3;
    O.book.userData.cover.rotation.z = -Math.PI * .92 * ease((lt - .5) / 1.6); O.book.userData.glow.intensity = 10;
    cam.position.set(lerp(4, 1.2, ease(p)), lerp(5, 3.2, ease(p)), lerp(5, 3.4, ease(p))); cam.lookAt(0, .3, 0); return;
  }
  if (id === 'vacio') {
    if (lt < d * .48) { O.cat.visible = true; catLight(); const a = lt * .15 - .4;
      cam.position.set(Math.sin(a) * 44, 3 + lt * 1.2, -30 + Math.cos(a) * 44); cam.lookAt(0, 8, -30); return { badgeOpacity: 0 }; }
    const k = lt - d * .48; O.ped.visible = true; O.book.visible = k < .8; O.book.position.set(0, 2.45, 0); O.book.scale.setScalar(Math.max(.001, 1 - k / .8));
    cam.position.set(0, 3.4, lerp(7, 5, ease(k / 2))); cam.lookAt(0, 2.4, 0);
    if (k > .8) L.red.intensity = 35 * (.6 + .4 * Math.sin(t * 10));
    return { badgeOpacity: ease((k - 1) / .3) };
  }
  if (id === 'sospecha') {
    O.cat.visible = true; catLight(); L.moon.intensity = 1.2; scene.fog.density = .03; L.key.intensity = 60;
    L.key.position.set(Math.sin(t * 1.2) * 8, 6, -18); L.key.target.position.set(Math.sin(t * 1.5) * 5, 2, -27);
    cam.position.set(-8 + lt * .8, 3, 8); cam.lookAt(0, 8, -30);
    O.qs.forEach((q, i) => { q.visible = lt > .8 + i * .5; q.position.set(-4 + i * 4, 18 + Math.sin(t * 2 + i) * .4, -25); q.scale.setScalar(3); q.material.opacity = ease((lt - .8 - i * .5) / .3); });
    return;
  }
  if (id === 'electricista') {
    O.man.visible = true; O.man.rotation.y = Math.sin(t * .8) * .25; O.man.userData.armR.rotation.set(-.6, 0, .3 + Math.sin(t * 4) * .15);
    cam.position.set(lerp(5, 2, ease(p)), lerp(3, 2.6, ease(p)), lerp(9, 6, ease(p))); cam.lookAt(0, 2.2, 0);
    return { badgeOpacity: ease((lt - 1.2) / .4) * (1 - ease((lt - d * .55) / .3)), stampAt: d * .62 };
  }
  if (id === 'garaje') {
    L.key.target.position.set(0, 0, -60); L.key.position.set(0, 9, -50);
    O.gar.visible = true; const open = ease((lt - .6) / 2.2), door = O.gar.userData.door;
    door.position.y = open * 4.6; door.position.z = 4 - open * 1.2; door.rotation.x = -open * .6; O.gar.userData.bulb.intensity = open * 40;
    const k = ease((lt - 3.6) / 1.2); O.book.visible = lt > 3.6;
    O.book.position.set(0, .3 + k * 1.8, -59.4); O.book.rotation.y = t * .6; O.book.scale.setScalar(.8); O.book.userData.glow.intensity = 12 * k;
    cam.position.set(Math.sin(lt * .1) * 2, lerp(3.5, 2.6, ease(p)), -60 + lerp(14, 6.5, ease(p))); cam.lookAt(0, 1.2, -60);
    return { badgeOpacity: ease((lt - d * .7) / .3) };
  }
  if (id === 'dinero') {
    L.key.target.position.set(0, 0, -90); L.key.position.set(3, 9, -84); O.money.visible = true;
    O.money.userData.stacks.forEach((st, i) => { const k = ease((lt * 9 - i) / 1.5); st.visible = k > 0; st.position.y = st.userData.baseY + (1 - k) * 4; });
    cam.position.set(lerp(-3, 2, ease(p)), lerp(3.5, 2.2, ease(p)), -90 + lerp(8, 5, ease(p))); cam.lookAt(0, .8, -90);
    return { badge: '+' + Math.floor(ease(Math.min(1, lt / 3)) * 1200000).toLocaleString('es-ES') + ' €', badgeColor: '#7be07a', badgeOpacity: ease(lt / .3) };
  }
  if (id === 'excusa') {
    O.man.visible = true; O.man.userData.armR.rotation.set(0, 0, 2.6 + Math.sin(t * 8) * .15); O.man.rotation.y = Math.sin(t * 2) * .15;
    O.qs.forEach((q, i) => { q.visible = true; q.position.set(-.6 + i * .6, 3.9 + i * .45 + Math.sin(t * 3 + i) * .15, .4); q.scale.setScalar(.6 + i * .15); q.material.opacity = ease((lt - i * .3) / .3); });
    cam.position.set(0, 2.8, lerp(6, 4.6, ease(p))); cam.lookAt(0, 2.7, 0); return;
  }
  // final
  if (lt < 2.6) { O.man.visible = O.bars.visible = true; O.man.position.set(0, 0, -1);
    O.bars.position.set(0, 4.5 + (1 - ease(lt / .6)) * 9, .8); cam.position.set(0, 2.5, 6); cam.lookAt(0, 2.2, 0);
    return { badge: '10 AÑOS', badgeOpacity: ease((lt - .5) / .3) }; }
  const k = lt - 2.6; O.cat.visible = O.book.visible = true; catLight();
  O.book.position.set(0, lerp(12, 4.5, ease(k / 1.6)), -26); O.book.rotation.y = t; O.book.scale.setScalar(1.3); O.book.userData.glow.intensity = 25;
  cam.position.set(0, 3 + k * .4, 12 - k * 1.5); cam.lookAt(0, 8, -30);
  return { badge: 'DE VUELTA', badgeColor: '#f5c542', badgeOpacity: ease((k - 1.4) / .3) };
}
