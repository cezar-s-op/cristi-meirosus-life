// Bone control in model axes: every rotation is written as "turn around the character's own X/Y/Z",
// whatever way the Blender bone points. Includes forward kinematics and two-bone IK.
import * as THREE from 'three';
const Q = () => new THREE.Quaternion(), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const e = new THREE.Euler(), m4 = new THREE.Matrix4(), q1 = Q(), q2 = Q();
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export function basis(dir, pole, out) {            // frame whose Y is dir and whose Z leans to pole
  const y = V().copy(dir).normalize(), x = V().crossVectors(y, pole).normalize(), z = V().crossVectors(x, y);
  return out.setFromRotationMatrix(m4.makeBasis(x, y, z));
}
export class Rig {
  constructor(root) {
    this.b = {}; this.order = []; root.updateMatrixWorld(true);
    const inv = Q().copy(root.getWorldQuaternion(Q())).invert(), mi = new THREE.Matrix4().copy(root.matrixWorld).invert();
    root.traverse(o => { if (!o.isBone) return;
      const n = o.userData.name || o.name, R = o.getWorldQuaternion(Q()).premultiply(inv), p = o.getWorldPosition(V()).applyMatrix4(mi);
      const par = o.parent.isBone ? this.b[o.parent.userData.name || o.parent.name] : null;
      this.b[n] = { n, o, R, Ri: R.clone().invert(), rest: p, par, D: Q(), W: Q(), P: V(), off: V(), off0: par ? p.clone().sub(par.rest) : p.clone(), lp: o.position.clone() };
      this.order.push(this.b[n]); });
  }
  reset() { for (const b of this.order) { b.D.identity(); b.off.set(0, 0, 0); } }
  rot(n, x = 0, y = 0, z = 0) { this.b[n].D.multiply(q1.setFromEuler(e.set(x, y, z, 'YXZ'))); return this; }
  // forward kinematics for one bone, parents must be done
  fk(n) { const b = this.b[n];
    if (b.par) { b.W.copy(b.par.W).multiply(b.D); b.P.copy(b.off0).add(b.off).applyQuaternion(b.par.W).add(b.par.P); }
    else { b.W.copy(b.D); b.P.copy(b.off0).add(b.off); } return b; }
  fkAll() { for (const b of this.order) this.fk(b.n); }
  setWorld(n, W) { const b = this.b[n]; b.W.copy(W); b.D.copy(b.par ? q2.copy(b.par.W).invert() : q2.identity()).multiply(W); }
  // a = upper, c = lower, t = end bone. pole/restPole say where the joint points.
  ik(a, c, t, target, pole, restPole, w = 1) {
    const A = this.fk(a), C = this.b[c], T = this.b[t], l1 = C.off0.length(), l2 = T.off0.length();
    const d = V().subVectors(target, A.P); let L = clamp(d.length(), Math.abs(l1 - l2) + .001, (l1 + l2) * .9985); d.normalize();
    const p = V().copy(pole).addScaledVector(d, -pole.dot(d)).normalize(), ca = clamp((l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), -1, 1), sa = Math.sqrt(1 - ca * ca);
    const kd = V().copy(d).multiplyScalar(ca).addScaledVector(p, sa), K = V().copy(A.P).addScaledVector(kd, l1), E = V().copy(A.P).addScaledVector(d, L), sd = V().subVectors(E, K);
    const Wa = basis(kd, p, Q()).multiply(basis(C.off0, restPole, Q()).invert()), Wc = basis(sd, p, Q()).multiply(basis(T.off0, restPole, Q()).invert());
    if (w < 1) { const Da = A.D.clone(), Dc = C.D.clone(); this.setWorld(a, Wa); A.D.copy(Da.slerp(A.D, w)); this.fk(a); this.setWorld(c, Wc); C.D.copy(Dc.slerp(C.D, w)); this.fk(c); }
    else { this.setWorld(a, Wa); this.fk(c); this.setWorld(c, Wc); } this.fk(t);
  }
  apply() { for (const b of this.order) { const o = b.o; o.quaternion.copy(b.par ? b.par.Ri : q2.identity()).multiply(b.D).multiply(b.R);
    o.position.copy(b.lp); if (b.off.lengthSq()) o.position.add(b.off.clone().applyQuaternion(b.par ? b.par.Ri : q2.identity())); } }
}
export { V, Q };
