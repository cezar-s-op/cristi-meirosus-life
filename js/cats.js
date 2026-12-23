// Cats: one shared Blender rig, five coats. Fur is drawn as shells so it stays light enough to animate.
import * as THREE from 'three';
import { Rig, V, Q, clamp, lerp, smooth, damp } from './rig.js';
export const CATS = [
  { id: 'tigrica', name: 'Tigrica', sc: 1.0, pitch: 1.0 }, { id: 'mango', name: 'Mango', sc: .80, pitch: 1.45 }, { id: 'negruta', name: 'Negruța', sc: .95, pitch: .88 },
  { id: 'patata', name: 'Pătata', sc: 1.02, pitch: .95 }, { id: 'domnita', name: 'Domnița', sc: .92, pitch: 1.15 }];
const FWD = V(0, 0, 1), BACK = V(0, 0, -1), sides = [['L', 1], ['R', -1]];
function furMaterial(src, shells, sc) {
  const m = src.clone(); m.side = THREE.FrontSide; m.roughness = .82;
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest; varying float vH; varying float vL;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vRest = position; vH = (float(gl_InstanceID) + 1.) / ${shells.toFixed(1)}; vL = uv.x * 1.6; vec3 comb = vec3(0., -.45, -.85); comb -= normal * dot(comb, normal);
      transformed += (normal * vH * .72 + comb * vH * vH * .95) * vL * ${(.0125 * sc).toFixed(5)};`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vRest; varying float vH; varying float vL;
      float h31(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      if (vL < .04) discard; vec3 p = vRest * ${(560 / sc).toFixed(1)}, c = floor(p), f = fract(p) - .5; float r = h31(c), fw = clamp(max(length(dFdx(p)), length(dFdy(p))) - .8, 0., 1.);
      float hgt = mix(.35 + .65 * r, .62, fw); if (vH > hgt) discard; if (fw < .6 && length(f) > .88 * (1. - .75 * vH / hgt) + fw) discard;
      diffuseColor.rgb *= mix(.58, 1.16, vH) * mix(.82 + .36 * h31(c + 7.), 1., fw);`); };
  return m;
}
export class Cat {
  constructor(gltf, info, shells = 12) {
    this.info = info; this.S = .01 * info.sc; this.root = new THREE.Group(); this.root.add(gltf.scene); this.rig = new Rig(gltf.scene); this.head = V();
    const skins = []; gltf.scene.traverse(o => { if (o.isMesh) skins.push(o); });
    for (const o of skins) { o.frustumCulled = false; const n = o.userData.name || o.name; o.castShadow = n.startsWith('fur'); o.receiveShadow = n.startsWith('fur');
      if (n.startsWith('eyes')) { o.material.roughness = .06; o.material.emissive = new THREE.Color('#fff'); o.material.emissiveIntensity = 0; }
      if (n.startsWith('fur')) { const g = new THREE.InstancedBufferGeometry(); g.index = o.geometry.index; Object.assign(g.attributes, o.geometry.attributes); g.instanceCount = shells;
        const f = new THREE.SkinnedMesh(g, furMaterial(o.material, shells, info.sc)); f.bind(o.skeleton, o.bindMatrix); f.frustumCulled = false; f.receiveShadow = true; o.parent.add(f); this.fur = f; } }
    this.t = Math.random() * 50; this.phase = Math.random(); this.pos = V(); this.yaw = 0; this.v = 0; this.goal = null; this.face = null; this.maxV = .7; this.sit = 1; this.sitTo = 1; this.eat = 0; this.eatTo = 0; this.tail = 0; this.tailTo = 0; this.mouth = 0; this.meowT = 0; this.look = null; this.ly = 0; this.lp = 0; this.blink = 1 + Math.random() * 4; this.ear = 0; this.dip = .4; this.lick = 0;
  }
  meow() { this.meowT = .62; }
  update(dt, block) {
    const S = this.S; this.t += dt; const t = this.t; let want = 0;
    if (this.goal) { const d = V().subVectors(this.goal, this.pos); d.y = 0; const L = d.length(); if (L > .05) { if (block) block(this, d); const a = Math.atan2(d.x, d.z); let da = Math.atan2(Math.sin(a - this.yaw), Math.cos(a - this.yaw)); this.yaw += clamp(da, -4.2 * dt, 4.2 * dt); want = Math.min(this.maxV, L * 2.2 + .08) * clamp(1.25 - Math.abs(da) * .8, .06, 1); if (this.sit > .35 || this.eat > .5) want = 0; } else this.goal = null; }
    else if (this.face) { const a = Math.atan2(this.face.x - this.pos.x, this.face.z - this.pos.z), da = Math.atan2(Math.sin(a - this.yaw), Math.cos(a - this.yaw)); if (Math.abs(da) > .35 || this.turning) { this.turning = Math.abs(da) > .06; this.yaw += clamp(da, -2 * dt, 2 * dt); this.phase += dt * .7; } }
    this.v = damp(this.v, want, 6, dt); this.pos.x += Math.sin(this.yaw) * this.v * dt; this.pos.z += Math.cos(this.yaw) * this.v * dt; this.root.position.copy(this.pos); this.root.rotation.y = this.yaw;
    const moving = !!this.goal; this.sit = damp(this.sit, moving ? 0 : this.sitTo, 4.5, dt); this.eat = damp(this.eat, moving ? 0 : this.eatTo, 4, dt); this.tail = damp(this.tail, this.tailTo, 3, dt);
    const w = clamp(this.v / .35), s = this.sit * (1 - this.eat), e = this.eat, stride = lerp(.20, .40, clamp(this.v / 1.6)) * this.info.sc; this.phase = (this.phase + this.v * dt / (stride * 1.55)) % 1; const ph = this.phase * Math.PI * 2, br = Math.sin(t * 2.6);
    const r = this.rig, b = r.b, chew = e * (Math.sin(t * 11) * .5 + .5); r.reset();
    b.hips.off.set(Math.sin(ph) * .5 * S * w, (-10.7 * s - 1.2 * e - .5 * w * Math.abs(Math.cos(ph)) + .06 * br) * S, 1.6 * s * S);
    r.rot('hips', -.50 * s + .08 * e, Math.sin(ph) * .06 * w, Math.sin(ph) * .05 * w); r.rot('spine', -.15 * s + .04 * e + .008 * br, -Math.sin(ph) * .05 * w + Math.sin(t * .5) * .05 * s, 0); r.rot('chest', .12 * s + .06 * e, -Math.sin(ph) * .06 * w, 0); for (const n of ['hips', 'spine', 'chest']) r.fk(n);
    // head
    let yw = 0, pt = 0; const hp0 = V().copy(b.head.rest).sub(b.chest.rest).applyQuaternion(b.chest.W).add(b.chest.P), cp = .53 * s; if (this.look && e < .5) { const d = this.root.worldToLocal(V().copy(this.look)).sub(hp0); yw = clamp(Math.atan2(d.x, d.z), -1.2, 1.2); pt = clamp(-Math.atan2(d.y, Math.hypot(d.x, d.z)), -.95, .5); }
    this.ly = damp(this.ly, yw, 5, dt); this.lp = damp(this.lp, pt, 5, dt); const lk = this.lick * s; r.rot('neck', this.lp * .35 + this.dip * e - .04 * w + .5 * lk, this.ly * .4, 0); r.rot('head', cp * (1 - e) + this.lp * .65 + (.10 + this.dip * .25) * e - .05 * chew + lk * (.5 + .15 * Math.sin(t * 9)), this.ly * .6 + Math.sin(t * .8) * .04 + e * Math.sin(t * 1.7) * .10, Math.sin(t * .6) * .05 + .10 * this.ly); r.fk('neck'); r.fk('head');
    if (e > .2) { const mz = V(0, -.2 * S, 8.2 * S).applyQuaternion(b.head.W).add(b.head.P); this.dip = clamp(this.dip + clamp((mz.y - (this.bowlH || .1)) * 14, -2, 2) * dt, 0, 1.4); } else this.dip = damp(this.dip, .4, 3, dt);   // lower the muzzle until it reaches the food
    this.meowT -= dt; const mw = this.meowT > 0 ? Math.sin(clamp(1 - this.meowT / .62) * Math.PI) : 0; r.rot('jaw', mw * .55 + chew * .30 + lk * .15); this.blink -= dt; if (this.blink < -.16) this.blink = 1.5 + Math.random() * 5; const bl = Math.max(this.blink < 0 ? Math.sin(-this.blink / .16 * Math.PI) : 0, mw * .5, e * .45, this.lick * .8);
    this.ear = damp(this.ear, Math.random() < dt * .5 ? 1 : 0, 9, dt); for (const [k, q] of sides) { r.rot('lid' + k, bl * 1.05); r.rot('ear' + k, e * -.12 - mw * .15, q * (.10 + (q > 0 ? this.ear : 0) * .5), q * -.05 * e); r.fk('lid' + k); r.fk('ear' + k); } r.fk('jaw');
    // tail: down and curled when sitting, straight up when asking
    const up = this.tail * (1 - s * .9); for (let i = 1; i <= 6; i++) { r.rot('tail' + i, (i === 1 ? .95 * up - .38 * (1 - up) * (1 - s) + .30 * s : (.13 + (i > 4 ? -.35 : 0)) * up + (i < 5 ? .14 : .22) * (1 - up) * (1 - s) + (i === 2 ? .32 : i === 3 ? .16 : .02) * s), Math.sin(t * 1.6 - i * .55) * (.05 + .05 * i * .5) * (1 - s * .6) + .42 * s * (i > 1), 0); r.fk('tail' + i); }
    // legs
    for (const [k, q] of sides) {
      const u = (this.phase + (q > 0 ? .25 : .75)) % 1, uh = (this.phase + (q > 0 ? 0 : .5)) % 1, st = .62, foot = (u, a) => u < st ? [lerp(.5, -.5, u / st) * a, 0, .5 * smooth(.7, 1, u / st)] : [(x => lerp(-.5, .5, x * x * (3 - 2 * x)))((u - st) / (1 - st)) * a, Math.sin((u - st) / (1 - st) * Math.PI) * 3.0 * S, .6 * (1 - (u - st) / (1 - st)) + .35 * Math.sin((u - st) / (1 - st) * Math.PI)];
      const A = stride * st * 1.55, sh = V().copy(b['fu' + k].off0).applyQuaternion(b.chest.W).add(b.chest.P), pr = b['fp' + k].rest; let [z, y, p] = foot(u, A); const lick = q > 0 ? lk : 0;
      const ft = V(pr.x * (1 + .10 * e) - q * .5 * S * s, pr.y + y * w + lick * 7 * S, lerp(lerp(pr.z, sh.z + 1.2 * S, s), pr.z, 0) + z * w + e * 1.0 * S + lick * 4 * S); r.ik('fu' + k, 'fl' + k, 'fp' + k, ft, V(q * .12, -.1, -1), BACK); r.setWorld('fp' + k, Q().setFromAxisAngle(V(1, 0, 0), p * w * 1.3 + lick * .6)); r.fk('fp' + k);
      [z, y, p] = foot(uh, A); const hr = b['hp' + k].rest; const ht = V(lerp(hr.x, q * 4.4 * S, s), lerp(hr.y + (y + p * 1.8 * S) * w, 1.75 * S, s), lerp(hr.z + z * w + p * 1.0 * S * w, hr.z + 1.4 * S, s)); r.ik('hu' + k, 'hl' + k, 'hp' + k, ht, V(q * lerp(.08, .45, s), lerp(0, .7, s), 1), FWD); r.setWorld('hp' + k, Q().setFromEuler(new THREE.Euler(-.92 * s + p * .7 * w, q * .22 * s, 0, 'YXZ'))); r.fk('hp' + k); }
    r.apply(); this.root.updateMatrixWorld(); this.root.localToWorld(this.head.copy(b.head.P).add(V(0, 5 * S, 3 * S)));
  }
}
// the whole gang: hunger clock, gathering, eating, resting
export class Clowder {
  constructor(cats, W, voice) { Object.assign(this, { cats, W, voice }); this.mode = 'hungry'; this.clock = 0; this.period = 60; this.left = 0; this.meowIn = .5; this.onMeow = () => {}; cats.forEach((c, i) => { const s = W.spots[i]; c.home = s; c.pos.copy(s); c.yaw = s.yaw; c.sitTo = i === 2 ? 0 : 1; c.idx = i; }); }
  get hungry() { return this.mode === 'hungry'; }
  ask() { if (this.mode === 'rest') this.left = 0; }
  serve() { this.mode = 'eat'; this.eatT = 0; this.cats.forEach((c, i) => { const s = this.W.bowlSlots[i]; c.goal = s.clone(); c.maxV = 1.1; c.face = s.look; c.bowlH = s.h; c.eatTo = 0; c.sitTo = 0; c.tailTo = .5; c.look = null; c.lick = 0; }); }
  update(dt, man, near, feeding) {
    const { cats, W } = this; const mp = man.root.position;
    if (this.mode === 'rest') { this.left -= dt; if (this.left <= 0) { this.mode = 'hungry'; this.meowIn = 0; } cats.forEach(c => { c.look = near ? man.eye : null; c.tailTo = 0; c.lick = damp(c.lick, !c.goal && Math.sin(c.t * .23 + c.idx * 2) > .45 ? 1 : 0, 3, dt); if (!c.goal) c.sitTo = 1; }); }
    if (this.mode === 'hungry') { this.meowIn -= dt; if (this.meowIn <= 0) { const c = cats[Math.random() * cats.length | 0]; c.meow(); this.voice.meow(c.info.pitch, near ? .22 : .10, Math.random() < .3); this.onMeow(c); this.meowIn = near ? .9 + Math.random() * 1.6 : 1.8 + Math.random() * 3; }
      cats.forEach((c, i) => { c.lick = 0; c.look = near ? man.eye : W.approach; c.tailTo = near ? 1 : .15;
        if (near) { if (!c.goal && (c.again = (c.again ?? Math.random()) - dt) <= 0) { const a = Math.random() * 6.28, R = feeding ? .62 : .75 + Math.random() * .5, p = V(mp.x + Math.sin(a) * R, 0, mp.z + Math.cos(a) * R); if (W.free(p)) { c.goal = p; c.maxV = .55 + Math.random() * .5; c.again = 1.5 + Math.random() * 3.5; c.face = mp; c.sitTo = Math.random() < .45 ? 1 : 0; } } }
        else if (!c.goal && Math.hypot(c.pos.x - c.home.x, c.pos.z - c.home.z) > .4) { c.goal = c.home.clone(); c.maxV = .6; c.face = W.approach; c.sitTo = i === 2 ? 0 : 1; } }); }
    if (this.mode === 'eat') { let n = 0; cats.forEach(c => { if (!c.goal) { c.eatTo = 1; if (c.eat > .7) n++; } }); this.voice.setPurr(near ? n * .035 : 0); if (n) { this.eatT += dt; W.setFood(clamp(1 - this.eatT / 15)); }
      if (this.eatT > 15.5) { this.mode = 'rest'; this.left = this.period = 60 + Math.random() * 12; this.voice.setPurr(0); cats.forEach((c, i) => { c.eatTo = 0; c.goal = c.home.clone(); c.maxV = .5; c.face = man.root.position; c.sitTo = 1; }); } }
    const push = (c, d) => { for (const o of cats) if (o !== c) { const x = c.pos.x - o.pos.x, z = c.pos.z - o.pos.z, L = Math.hypot(x, z) || .01; const rr = this.mode === 'eat' ? .15 : .34; if (L < rr) { const k = (rr - L) * 3; d.x += x / L * k; d.z += z / L * k; } } if (this.mode !== 'eat' || true) { const x = c.pos.x - mp.x, z = c.pos.z - mp.z, L = Math.hypot(x, z) || .01; if (L < .42) { d.x += (x - z) / L * .6; d.z += (z + x) / L * .6; } } W.avoid(c.pos, d); };
    for (const c of cats) { c.update(dt, push); if (!c.goal && this.mode !== 'eat') for (const o of cats) if (o !== c) { const x = c.pos.x - o.pos.x, z = c.pos.z - o.pos.z, L = Math.hypot(x, z) || .01; if (L < .3) { c.pos.x += x / L * dt * .25; c.pos.z += z / L * dt * .25; } } }
  }
}
