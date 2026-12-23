// The main character: walking, crouching, handling props, smoking, talking. All procedural on the Blender rig.
import * as THREE from 'three';
import { Rig, V, Q, basis, clamp, lerp, smooth, damp } from './rig.js';
const grip = [.113, .014, .026]; // from wrist along fingers, toward thumb, into palm
const UP = V(0, 1, 0), FWD = V(0, 0, 1), sides = [['L', 1], ['R', -1]];
// ---- face materials: skin that lets some light through, wet eyes, strand hair
const PHYS = 'lights_physical_pars_fragment', SPEC = /reflectedLight\.directSpecular \+= irradiance \* BRDF_GGX\([^;]*;/, DIFF = 'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );';
const chunk = (spec, diff) => { let c = THREE.ShaderChunk[PHYS]; const n = c.length; if (spec) { const i = c.lastIndexOf('reflectedLight.directSpecular += irradiance'); const j = c.indexOf(';', i); c = c.slice(0, i) + spec + c.slice(j + 1); } if (diff) c = c.replace(DIFF, diff); if (c.length === n) console.warn('shader chunk changed'); return c; };
const NOISE = `float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n21(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + 1.), f.x), f.y); }`;
export function skin(m, x) {
  Object.assign(m, { map: x.c, normalMap: x.n, roughnessMap: x.r, aoMap: x.r, vertexColors: false, roughness: 1, metalness: 0, aoMapIntensity: 1 }); m.normalScale.set(.88, .88); m.color.set('#ffffff');
  m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace(`#include <${PHYS}>`, 'float gThin = 0.;\n' + chunk(null, `
    { vec3 gN = normalize(vNormal), L0 = directLight.direction; float a = dot(gN, L0), b = dot(geometryNormal, L0); vec3 nl = vec3(mix(b, a, .72), mix(b, a, .38), mix(b, a, .22)), w = vec3(.29, .12, .075) * (1. + .6 * gThin);
      vec3 sc = max((nl + w) / (1. + w), 0.); sc *= mix(vec3(1.), sc, vec3(.12, .30, .36)); reflectedLight.directDiffuse += directLight.color * sc * BRDF_Lambert(material.diffuseColor); }`))
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\ngThin = texture2D(roughnessMap, vRoughnessMapUv).b;'); }; return m; }
export function eyeball(m) {
  m.roughness = .15; m.vertexColors = false; m.color.set('#ffffff');
  m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vE; varying vec3 vX, vY, vZ;').replace('#include <skinnormal_vertex>', `#include <skinnormal_vertex>
    vE = (vec2(uv.x, 1. - uv.y) - .5) * 4.; mat3 eM = normalMatrix * mat3(skinMatrix); vX = eM * vec3(1, 0, 0); vY = eM * vec3(0, 1, 0); vZ = eM * vec3(0, 0, 1);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vE; varying vec3 vX, vY, vZ;\n${NOISE}`).replace('#include <color_fragment>', `#include <color_fragment>
    const float IR = .572; float r0 = length(vE), lidS = 1. - smoothstep(-.10, .36, vE.y + .36 * vE.x * vE.x), low = vE.y + .565 - .118 * vE.x * vE.x; // shade of the upper lid, height above the lower one
    { vec3 v0 = normalize(vViewPosition), v1 = vec3(dot(v0, normalize(vX)), dot(v0, normalize(vY)), dot(v0, normalize(vZ))); float inI = 1. - smoothstep(IR - .06, IR + .05, r0);
      vec2 q = vE - v1.xy / max(v1.z, .35) * .15 * (1. - smoothstep(0., IR, r0)) * inI; float r = length(q), an = atan(q.y, q.x);
      // Dark brown, barely lighter than the pupil, warmest low down where the light enters.
      float fib = n21(vec2(an * 14., r * 5.)) * .6 + n21(vec2(an * 34. + 9., r * 9.)) * .4; vec3 ir = mix(vec3(.026, .0132, .0108), vec3(.044, .0208, .0153), (1. - smoothstep(.22, .56, r)) * (.25 + .9 * fib)); ir *= (1. + .5 * (1. - smoothstep(-.42, .1, q.y))) * (1. - .42 * smoothstep(IR - .17, IR + .02, r));
      ir = mix(vec3(.0150, .0085, .0076), ir, smoothstep(.14, .30, r));
      float vn = pow(1. - abs(n21(vec2(an * 5., r0 * 3.5)) * 2. - 1.), 14.) * smoothstep(.75, 1.35, r0); vec3 sl = mix(vec3(.198, .124, .115), vec3(.150, .083, .075), min(smoothstep(.62, 1.40, abs(vE.x)) * .85 + vn * .30, 1.));
      diffuseColor.rgb = mix(sl, ir, inI) * mix(.46, 1., lidS) * mix(.62, 1., smoothstep(-.01, .16, low)) * (1. - .30 * smoothstep(.80, 1.40, abs(vE.x))); }`)
      .replace('#include <opaque_fragment>', `{ // The cornea is rounder than the ball: from every side it holds a dull veil of light, a piece of sky and one small soft window.
        vec3 v0 = normalize(vViewPosition); float ez = sqrt(max(2.25 - r0 * r0, .01)), cn = 1. - smoothstep(IR - .02, IR + .20, r0); vec3 e = normalize(mix(vec3(vE, ez) / 1.5, normalize(vec3(vE, ez - .62)), cn)), n = normalize(e.x * vX + e.y * vY + e.z * vZ);
        float amb = clamp(dot(iblIrradiance + irradiance, vec3(.191)), .15, 1.3), nv = clamp(dot(n, v0), 0., 1.); vec3 rr = 2. * nv * n - v0; float up = dot(rr, (viewMatrix * vec4(0., 1., 0., 0.)).xyz);
        float sky = smoothstep(-.10, .35, up) * (1. - smoothstep(.55, .90, up)) * (.45 + .55 * lidS) * (.6 + 4. * pow(1. - nv, 4.)) * (.35 + .65 * cn), veil = cn * (.55 + .45 * smoothstep(-.6, .2, up)) * (.5 + .5 * lidS);
        vec2 w = max(vec2(.075, .13), fwidth(rr.xy) * .8), g = (rr.xy - vec2(.04 - .10 * (rr.y - .14), .15)) / w; float win = exp(-dot(g, g)) * (.55 + .45 * smoothstep(.35, .6, n21(rr.xy * 22. + 3.))) * (1. - smoothstep(.0, .25, vE.y - .30 + .36 * vE.x * vE.x)) * (.2 + .8 * cn);
        float tear = exp(-pow((low - .012) / .026, 2.)) * smoothstep(.45, .80, n21(vec2(vE.x * 5.5 + 1.7, 3.3))) * (1. - smoothstep(.75, 1.05, abs(vE.x))) * .5;
        outgoingLight = reflectedLight.directDiffuse * .72 + reflectedLight.indirectDiffuse * 1.35 + min(reflectedLight.directSpecular, vec3(.25)) * .4 * lidS + (veil * vec3(.0205, .0172, .0185) + sky * vec3(.030, .029, .033) + win * vec3(.150, .140, .145) + tear * vec3(.20, .155, .145)) * amb; }\n#include <opaque_fragment>`); }; return m; }
export function strands(m, gloss = 1) {
  m.side = THREE.DoubleSide; m.roughness = .62;
  m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aT; varying vec3 vT;').replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvT = normalMatrix * aT;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vT;').replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal); nonPerturbedNormal = normal;').replace(`#include <${PHYS}>`, chunk(`
    { vec3 T = normalize(vT), L0 = directLight.direction, H = normalize(L0 + geometryViewDir); float vol = smoothstep(-.25, .75, dot(geometryNormal, L0)); vec3 T1 = normalize(T + geometryNormal * .10), T2 = normalize(T - geometryNormal * .14); float h1 = dot(T1, H), h2 = dot(T2, H);
      vec3 sp = vec3(.040) * pow(max(1. - h1 * h1, 0.), 60.) + material.diffuseColor * 1.1 * pow(max(1. - h2 * h2, 0.), 14.); float bk = pow(saturate(dot(-L0, geometryViewDir)), 6.) * .35; reflectedLight.directSpecular += directLight.color * (sp * vol + material.diffuseColor * bk) * ${gloss.toFixed(2)};
      float tl = dot(T, L0); reflectedLight.directDiffuse += directLight.color * vol * sqrt(max(1. - tl * tl, 0.)) * .85 * BRDF_Lambert(material.diffuseColor); }`, '')).replace('#include <aomap_fragment>', `
    { vec3 up = normalize((viewMatrix * vec4(.15, 1., .25, 0.)).xyz), T3 = normalize(normalize(vT) - normal * .12), Hs = normalize(up + normalize(vViewPosition)), E = reflectedLight.indirectDiffuse / (material.diffuseColor + .001); float hs = dot(T3, Hs);      // in the shade the sky still draws the locks, and the hair stays brown instead of blue-black
      reflectedLight.indirectDiffuse *= vec3(1.14, .99, .87) * (.60 + .88 * smoothstep(-.25, .9, dot(normal, up))); reflectedLight.indirectSpecular *= vec3(.42, .37, .33); reflectedLight.indirectDiffuse += E * (material.diffuseColor * vec3(1.35, 1.20, 1.06) + .003) * pow(max(1. - hs * hs, 0.), 12.) * ${gloss.toFixed(2)}; }`); }; return m; }
export async function faceMaps(base = 'models/') { const L = new THREE.TextureLoader(), [c, n, r] = await Promise.all(['c', 'n', 'r'].map(k => L.loadAsync(`${base}face_${k}.webp`))); for (const t of [c, n, r]) { t.flipY = false; t.anisotropy = 8; } c.colorSpace = THREE.SRGBColorSpace; return { c, n, r, hair: await (await fetch(`${base}face_hair.json`)).json() }; }
// The model file carries only the shapes of the expressions; their shading is worked out once here, across the texture seams.
function morphNormals(g) {
  const p = g.attributes.position, ix = g.index.array, n = p.count, id = new Uint32Array(n), seen = new Map(); let m = 0; for (let i = 0; i < n; i++) { const k = `${Math.round(p.getX(i) * 2e5)},${Math.round(p.getY(i) * 2e5)},${Math.round(p.getZ(i) * 2e5)}`; let j = seen.get(k); if (j === undefined) seen.set(k, j = m++); id[i] = j; }
  const calc = d => { const o = new Float32Array(m * 3), q = i => [p.getX(i) + (d ? d.getX(i) : 0), p.getY(i) + (d ? d.getY(i) : 0), p.getZ(i) + (d ? d.getZ(i) : 0)]; for (let t = 0; t < ix.length; t += 3) { const a = q(ix[t]), b = q(ix[t + 1]), c = q(ix[t + 2]), ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (let k = 0; k < 3; k++) { const j = id[ix[t + k]] * 3; o[j] += x; o[j + 1] += y; o[j + 2] += z; } }
    for (let j = 0; j < m * 3; j += 3) { const l = Math.hypot(o[j], o[j + 1], o[j + 2]) || 1; o[j] /= l; o[j + 1] /= l; o[j + 2] /= l; } return o; };
  const b0 = calc(null); g.morphAttributes.normal = g.morphAttributes.position.map(d => { const b = calc(d), o = new Float32Array(n * 3); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) o[i * 3 + k] = b[id[i] * 3 + k] - b0[id[i] * 3 + k]; return new THREE.BufferAttribute(o, 3); }); }
// Strands arrive as points; here each one becomes a thin tapered ribbon. `head` lends its expressions to brows and lashes.
function ribbons(g, gloss, head) {
  const raw = (t, T) => { const s = atob(t), b = new Uint8Array(s.length); for (let i = 0; i < b.length; i++) b[i] = s.charCodeAt(i); return new T(b.buffer); }, { n, k } = g, P = raw(g.p, Int16Array), M = raw(g.m, Int8Array), W = raw(g.w, Uint8Array), A = raw(g.a, Uint8Array), B = raw(g.b, Uint8Array), Rl = raw(g.r, Int8Array), nv = n * k * 2;
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), tan = new Float32Array(nv * 3), ix = new Uint32Array(n * (k - 1) * 6), p = i => V(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]).multiplyScalar(.25 / 32767), t = V(), s = V(), b = V(), N = V(), q = V(); let e = 0;
  for (let i = 0; i < n; i++) { N.set(M[i * 3], M[i * 3 + 1], M[i * 3 + 2]).normalize(); const w = W[i] / 255 * .00112, a = Rl[i] / 127 * 3.2, pt = Array.from({ length: k }, (_, j) => p(i * k + j));
    for (let j = 0; j < k; j++) { t.subVectors(pt[Math.min(k - 1, j + 1)], pt[Math.max(0, j - 1)]).normalize(); s.crossVectors(t, N).normalize(); b.crossVectors(s, t); q.copy(s).multiplyScalar(Math.cos(a)).addScaledVector(b, Math.sin(a)); b.crossVectors(q, t); if (b.dot(N) < 0) b.negate(); b.multiplyScalar(.55).addScaledVector(N, .8).normalize(); const u = j / (k - 1), h = w * (u < .25 ? .7 + 1.2 * u : u < .7 ? 1 - .44 * (u - .25) : .8 - 2.4 * (u - .7)) / 2;
      for (const d of [-1, 1]) { const v = ((i * k + j) * 2 + (d > 0 ? 1 : 0)) * 3; for (let c = 0; c < 3; c++) { const x = 'xyz'[c]; pos[v + c] = pt[j][x] + q[x] * h * d + (c === 1 ? 1.65 : 0); nor[v + c] = b[x]; tan[v + c] = t[x]; const c0 = (A[i * 3 + c] / 255) ** 2, c1 = (B[i * 3 + c] / 255) ** 2; col[v + c] = c0 + (c1 - c0) * u; } }
      if (j) { const v = (i * k + j) * 2; ix.set([v - 2, v - 1, v, v - 1, v + 1, v], e); e += 6; } } }
  const G = new THREE.BufferGeometry(), at = (x, a) => G.setAttribute(x, new THREE.BufferAttribute(a, 3)); at('position', pos); at('normal', nor); at('color', col); at('aT', tan); G.setIndex(new THREE.BufferAttribute(ix, 1));
  const o = new THREE.Mesh(G, strands(new THREE.MeshStandardMaterial({ vertexColors: true }), gloss)); o.frustumCulled = false; o.receiveShadow = true; o.castShadow = !head;
  if (head) { const hp = head.geometry.attributes.position, near = new Uint32Array(n); for (let i = 0; i < n; i++) { const c = p(i * k); c.y += 1.65; let m = 1; for (let j = 0; j < hp.count; j++) { const d = (hp.getX(j) - c.x) ** 2 + (hp.getY(j) - c.y) ** 2 + (hp.getZ(j) - c.z) ** 2; if (d < m) { m = d; near[i] = j; } } }
    G.morphTargetsRelative = true; G.morphAttributes.position = head.geometry.morphAttributes.position.map(d => { const a = new Float32Array(nv * 3); for (let i = 0; i < n; i++) for (let v = i * k * 2; v < (i + 1) * k * 2; v++) { a[v * 3] = d.getX(near[i]); a[v * 3 + 1] = d.getY(near[i]); a[v * 3 + 2] = d.getZ(near[i]); } return new THREE.BufferAttribute(a, 3); }); o.updateMorphTargets(); o.morphTargetDictionary = head.morphTargetDictionary; o.castShadow = false; }
  return o; }
function dress(o, maps) { const n = o.userData.name || o.name; if (/^head/.test(n)) { skin(o.material, maps); morphNormals(o.geometry); } else if (/^eyes/.test(n)) eyeball(o.material); if (/^(teeth|eyes)/.test(n)) o.castShadow = false; if (/^teeth/.test(n)) { o.material.roughness = .42; o.material.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <aomap_fragment>', 'reflectedLight.directDiffuse *= .42; reflectedLight.indirectDiffuse *= vec3(.46, .41, .34); reflectedLight.indirectSpecular *= .04; reflectedLight.directSpecular *= .25;'); }; } }
export class Man {
  constructor(gltf, maps) {
    this.root = new THREE.Group(); this.model = gltf.scene; this.root.add(this.model); this.rig = new Rig(this.model); this.morph = [];
    this.model.traverse(o => { if (!o.isMesh) return; o.frustumCulled = false; o.castShadow = o.receiveShadow = true; const n = o.userData.name || o.name; dress(o, maps);
      if (o.morphTargetDictionary) this.morph.push(o); if (/tee|shorts/.test(n)) o.material.side = THREE.DoubleSide; });
    { const head = this.morph.find(o => 'blinkL' in o.morphTargetDictionary), bone = this.rig.b.head.o; this.model.updateMatrixWorld(true); for (const [k, g] of [['hair', .67], ['brows', .21], ['lashes', .2]]) { const m = ribbons(maps.hair[k], g, k === 'hair' ? null : head); m.name = k; this.model.add(m); m.updateMatrixWorld(true); bone.attach(m); if (k !== 'hair') this.morph.push(m); } }
    this.t = 0; this.phase = 0; this.speed = 0; this.walk = 0; this.crouch = 0; this.crouchTo = 0; this.lean = 0; this.leanTo = 0; this.look = null; this.lookW = 0; this.yaw = 0; this.mouth = 0; this.blinkT = 2; this.smile = 0; this.smileTo = 0; this.gest = 0; this.sit = 0; this.sitTo = 0; this.laugh = 0; this.laughTo = 0; this.tap = 0; this.brow = 0; this.nod = 0; this.gaze = [0, 0, 1]; this.sun = .5; this.puff = 0;
    this.hand = {}; for (const [k, s] of sides) this.hand[k] = { w: 0, to: 0, p: V(s * .2, 1, .2), tp: V(s * .2, 1, .2), f: V(0, 0, 1), n: V(0, -1, 0), tf: V(0, 0, 1), tn: V(0, -1, 0), curl: .35, curlTo: .35 };
    const b = this.rig.b; this.hr = {}; for (const [k, s] of sides) { const f = V().copy(b['fing' + k].rest).sub(b['hand' + k].rest).normalize(), n = V(-.8 * s, 0, -.05); n.addScaledVector(f, -n.dot(f)).normalize(); this.hr[k] = { f, n, q: basis(f, n, Q()).invert() }; }
    this.rollDistance = 0;
    this.round = this.spread = this.press = 0;
    this.roll = this.lower = this.seat = this.opening = this.shift = this.stretch = 0;
    this.props();
  }
  props() {
    const std = (c, r = .5, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
    const g = new THREE.BoxGeometry(.078, .108, .016, 8, 10, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), k = (1 - (y / .056) ** 2) * (1 - (x / .042) ** 2); p.setZ(i, Math.sign(p.getZ(i)) * (.0012 + .0105 * Math.max(0, k)) + .0012 * Math.sin(x * 260 + y * 90)); } g.computeVertexNormals();
    this.sachet = new THREE.Group(); const foil = new THREE.Mesh(g, std('#cfd4da', .28, .85)); const c = document.createElement('canvas'); c.width = 128; c.height = 176; const x = c.getContext('2d'); x.fillStyle = '#d64a35'; x.fillRect(10, 26, 108, 124); x.fillStyle = '#fff4df'; x.font = '700 26px sans-serif'; x.textAlign = 'center'; x.fillText('SOMON', 64, 62); x.beginPath(); x.ellipse(58, 104, 30, 14, 0, 0, 7); x.fill(); x.beginPath(); x.moveTo(84, 104); x.lineTo(106, 90); x.lineTo(106, 118); x.fill();
    const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; const lab = new THREE.Mesh(g.clone().scale(.92, .92, 1.05), new THREE.MeshStandardMaterial({ map: tx, roughness: .4, metalness: .2 })); this.sachet.add(foil, lab); foil.castShadow = true;
    this.cig = new THREE.Group(); const cy = (r, h, m, y) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 10), m); o.position.y = y; this.cig.add(o); return o; }; cy(.0042, .024, std('#c98b4e', .8), .012); this.paper = cy(.0041, .056, std('#f3f0ea', .9), .052); this.ember = cy(.0043, .005, new THREE.MeshStandardMaterial({ color: '#2a1a14', emissive: '#ff5a1a', emissiveIntensity: 0 }), .082);
    this.lighter = new THREE.Mesh(new THREE.BoxGeometry(.022, .062, .011), std('#2f6fb0', .35)); this.flame = new THREE.Mesh(new THREE.SphereGeometry(.007, 10, 8).scale(1, 2.2, 1), new THREE.MeshBasicMaterial({ color: '#ffc45a' })); this.flame.position.y = .048; this.lighter.add(this.flame);
    this.cup = new THREE.Mesh(new THREE.CylinderGeometry(.036, .029, .115, 18), new THREE.MeshStandardMaterial({ color: '#1d74d8', roughness: .15, transparent: true, opacity: .8 }));
    for (const o of [this.sachet, this.cig, this.lighter, this.cup]) { o.visible = false; this.model.add(o); } this.flame.visible = false;
  }
  // model-space helpers
  toModel(w, out = V()) { return this.root.worldToLocal(out.copy(w)); }
  toWorld(p, out = V()) { return this.root.localToWorld(out.copy(p)); }
  reach(k, p, f, n, curl = .4) { const h = this.hand[k]; h.to = 1; h.tp.copy(p); if (f) h.tf.copy(f).normalize(); if (n) h.tn.copy(n).normalize(); h.curlTo = curl; if (h.w < .02) { h.p.copy(this.rig.b['hand' + k].P); h.f.copy(h.tf); h.n.copy(h.tn); } }
  release(k) { const h = this.hand[k]; h.to = 0; h.curlTo = .35; }
  mouthPos(out = V()) { const h = this.rig.b.head; return out.set(-.0004, 1.5553, .1319).sub(h.rest).applyQuaternion(h.W).add(h.P); }
  packetWrist(center, fingers, palm) {
    return center.addScaledVector(fingers, -grip[0]).addScaledVector(V().crossVectors(fingers, palm), -grip[1]).addScaledVector(palm, -grip[2]);
  }
  // Plan the ankle around the heel on landing and the ball of the foot on push-off.
  // Distances are in metres, phase is one complete left/right stride.
  footTarget(k, s, step) {
    const { walk: w, sit, crouch: c, opening } = this;
    const u = (this.phase + (s > 0 ? 0 : .5)) % 1, stance = .58;
    const travel = 2 * step, front = step * .48, rear = front - travel * stance;
    let z, angle, lift = 0, toe;
    if (u < stance) {
      z = front - travel * u;
      angle = -.24 * (1 - smooth(0, .085, u)) + .66 * smooth(.35, stance, u);
      toe = -Math.max(angle, 0);
    } else {
      const q = (u - stance) / (1 - stance);
      // Match the velocity of the planted shoe at both ends of the swing.
      z = lerp(rear, front, smooth(0, 1, q)) - travel * (1 - stance) * q * (1 - q) * (1 - 2 * q);
      angle = .66 - .90 * smooth(.08, .89, q);
      lift = .073 * Math.sin(Math.PI * q) ** 2 * (1.35 - .7 * q);
      toe = -.66 * (1 - smooth(0, .46, q));
    }
    // While the chair rolls, alternate short pushes. Subtract the wheel travel
    // from each foot until that shoe lifts for the next step.
    const q = Math.abs(this.roll), sign = Math.sign(this.roll);
    const u1 = (s * sign < 0 ? 0 : .25);
    const shoeStep = smooth(u1, u1 + .25, q) + smooth(u1 + .5, u1 + .75, q);
    const push = sign * this.rollDistance * (shoeStep / 2 - q);
    const clear = .042 * Math.sin(shoeStep * Math.PI) ** 2;
    const ready = Math.max(opening, c), heel = smooth(.23, .98, c) * (s < 0 ? .55 : .32);
    const pitch = lerp(heel, angle, w), ball = Math.max(0, pitch), rock = Math.min(0, pitch);
    const idleZ = (s > 0 ? .055 : -.052) + .38 * sit + push;
    const floor = .085 + .128 * Math.sin(ball) + .055 * (Math.cos(ball) - 1) - .053 * Math.sin(rock);
    const roll = .128 * (1 - Math.cos(ball)) + .055 * Math.sin(ball) + .085 * Math.sin(rock);
    const pos = V(s * lerp(.113 + .036 * ready + .018 * sit, .082, w),
      floor + lift * w + clear, lerp(idleZ, z, w) + roll);
    return { k, s, pos, pitch, out: s * lerp(.14 + .14 * ready, .055, w), toe: lerp(-heel, toe, w) };
  }
  update(dt, talk, sound = null) {
    this.t += dt;
    const t = this.t, r = this.rig, b = r.b;
    const ease = (u, goal, time) => u + clamp(goal - u, -dt / time, dt / time);
    this.lower = ease(this.lower, this.crouchTo, 1.17);
    this.seat = ease(this.seat, this.sitTo, .96);
    const c = this.crouch = smooth(0, 1, this.lower), si = this.sit = smooth(0, 1, this.seat);
    this.lean = damp(this.lean, this.leanTo, 3.5, dt);
    this.smile = damp(this.smile, Math.max(this.smileTo, this.laughTo), 3, dt);
    const lg = this.laugh = damp(this.laugh, this.laughTo, 5, dt), sh = Math.sin(t * 19) * lg;
    this.tap = Math.max(0, this.tap - dt * 5);
    const w = this.walk = damp(this.walk, smooth(.02, .78, this.speed), 9, dt);
    const step = .53 + .132 * this.speed;
    this.phase = (this.phase + this.speed * dt / (2 * step)) % 1;
    const ph = this.phase * Math.PI * 2, br = Math.sin(t * 1.52 + .31 * Math.sin(t * .36));
    const talkG = this.gest = damp(this.gest, talk > .05 ? 1 : 0, 2.5, dt);
    r.reset();
    this.nod = damp(this.nod, talk, 8, dt);
    const feet = sides.map(([k, s]) => this.footTarget(k, s, step));
    const sway = Math.sin(ph - .23) * w, swing = Math.cos(ph - .23) * w;
    const rest = (1 - w) * (1 - si) * (1 - c) * (1 - this.opening);
    const settle = Math.sin(t * .58 + Math.sin(t * .17)) * rest;
    const open = this.opening * (1 - c), reach = this.stretch * c;
    const shift = this.shift * c, bend = Math.sin(si * Math.PI);
    const h = b.hips;
    h.off.set(.024 * sway + .018 * settle + .112 * shift,
      -.012 - .322 * si - .451 * c - .074 * open - (.023 + .025 * Math.cos(2 * ph - .4)) * w
        + .003 * sh + .0025 * br * rest - (.021 + .014 * Math.max(0, -shift)) * reach,
      -.081 * c - .10 * open - .05 * this.lean + (.017 + .033 * Math.max(0, -shift)) * reach - .045 * Math.sin(c * Math.PI));
    r.rot('hips', .035 * w + .57 * c + .32 * open + .12 * this.lean - .085 * si + .24 * bend,
      -.105 * swing + .13 * shift, -.042 * sway - .023 * settle);
    // Keep both leg chains within reach, even on a long heel strike.
    r.fk('hips');
    for (const { k, pos } of feet) {
      const hip = r.fk('thigh' + k).P, length = (b['shin' + k].off0.length() + b['foot' + k].off0.length()) * .997;
      const available = Math.sqrt(Math.max(0, length ** 2 - (hip.x - pos.x) ** 2 - (hip.z - pos.z) ** 2));
      h.off.y -= Math.max(0, hip.y - pos.y - available);
      r.fk('hips');
    }
    r.rot('spine', .032 + .077 * si + .012 * sh + .011 * br + .43 * c + .31 * open + .23 * this.lean + .18 * bend,
      .075 * swing + .31 * shift + .11 * reach, .028 * sway + .017 * settle - .17 * shift);
    r.rot('chest', .018 + .065 * si - .017 * br + .17 * c + .18 * open + .21 * this.lean + .11 * reach,
      .135 * swing + .32 * shift + .19 * reach + Math.sin(t * .86) * .032 * talkG * rest, -.085 * shift);
    r.fk('spine');
    r.fk('chest');
    // Let the eyes lead each turn. The neck carries the slower part of the movement.
    const headBase = V().subVectors(b.head.rest, b.chest.rest).applyQuaternion(b.chest.W).add(b.chest.P);
    let yaw = 0, pit = 0;
    if (this.look) {
      const d = this.toModel(this.look).sub(headBase).applyQuaternion(b.chest.W.clone().invert());
      yaw = clamp(Math.atan2(d.x, d.z), -1.15, 1.15);
      pit = clamp(-Math.atan2(d.y - .08, Math.hypot(d.x, d.z)), -.85 - .5 * c, .86);
    }
    this.hy = damp(this.hy ?? 0, yaw, 5.2, dt);
    this.hp = damp(this.hp ?? 0, pit, 4.7, dt);
    const accent = .043 * (this.nod - .28 * talkG);
    const nod = accent + .016 * br + .017 * Math.sin(t * 2.4) * talkG - .022 * w;
    const tilt = .025 * Math.sin(t * 1.35 + 1) * talkG + .012 * Math.sin(t * .81) - .014 * sway;
    r.rot('neck', this.hp * .37, this.hy * .35, 0);
    r.rot('head', this.hp * .46 + nod - .11 * lg + .023 * sh, this.hy * .46 + .014 * Math.sin(t * .51), tilt);
    r.fk('neck');
    r.fk('head');
    for (const { k, s, pos, pitch, out, toe } of feet) {
      r.ik('thigh' + k, 'shin' + k, 'foot' + k, pos, V(s * (.09 + .24 * c), .28 * c + .7 * si, 1), FWD);
      r.setWorld('foot' + k, Q().setFromEuler(new THREE.Euler(pitch, out, 0, 'YXZ')));
      r.rot('toe' + k, toe);
      r.fk('toe' + k);
    }
    // arms: relaxed / swinging, or reaching with IK
    for (const [k, s] of sides) { const H = this.hand[k], sw = Math.cos(ph - .24) * -s; H.w = damp(H.w, H.to, 4.2, dt); H.p.lerp(H.tp, 1 - Math.exp(-(this.sachet.visible ? 14 : 7.8) * dt)); H.f.lerp(H.tf, 1 - Math.exp(-7 * dt)).normalize(); H.n.lerp(H.tn, 1 - Math.exp(-7 * dt)); H.curl = damp(H.curl, H.curlTo, 7, dt);
      const tk = talkG * (1 - H.w) * (1 - w * .78) * (1 - c) * (1 - .82 * si), g1 = Math.sin(t * 2.1 + s) * .5 + .5, g2 = Math.sin(t * 3.3 + s * 2) * .5 + .5;
      r.rot('arm' + k, -.44 * sw * w + .052 - .31 * tk * g1 - .91 * c - .28 * si - .28 * open - .27 * bend - .33 * this.lean, 0, s * -(.36 - .10 * tk - .10 * c)); r.rot('fore' + k, -(.21 + .10 * w + .17 * Math.max(0, sw) * w + tk * (.47 + .41 * g2) + .70 * si), s * -.25 * tk, 0); r.rot('hand' + k, w * .084 * Math.sin(ph - .4) * s, -.08 * s, s * .10); r.fk('arm' + k); r.fk('fore' + k); r.fk('hand' + k);
      if (H.w > .01) { r.ik('arm' + k, 'fore' + k, 'hand' + k, H.p, V(s * .69, -.78, lerp(-.82, -.14, smooth(.05, .3, H.p.z)) - .44 * (c + open)), V(0, 0, -1), H.w); const W = basis(H.f, H.n, Q()).multiply(this.hr[k].q), h0 = b['hand' + k].W.clone(); r.setWorld('hand' + k, h0.slerp(W, H.w)); r.fk('hand' + k); }
      const cu = H.curl + (1 - H.w) * (.043 * br + .072 * w * sw - .08 * tk) - (s < 0 ? .3 * this.tap : 0), ax = this.hr[k], axis = V().crossVectors(ax.f, ax.n).normalize(); for (const [n, m] of [['fing', 1], ['tip', 1.25], ['thumb', .45]]) { b[n + k].D.setFromAxisAngle(axis, cu * m); r.fk(n + k); } }
    // The fast closing phase leads a longer, softer reopening. A small delay
    // between lids avoids a mechanical shutter during large gaze changes.
    this.blinkT -= dt;
    if (this.blinkT < -.205) this.blinkT = 1.85 + Math.random() * 3.65;
    const blink = u => smooth(0, .065, u) * (1 - smooth(.084, .19, u));
    const gz = this.gaze;
    if ((gz[2] -= dt) < 0) {
      gz[2] = .55 + Math.random() * 2;
      gz[0] = (Math.random() - .5) * .105;
      gz[1] = (Math.random() - .5) * .046;
    }
    // Compute the residual in head space, including the lean over the bowls.
    const look = this.look && this.toModel(this.look).sub(b.head.P).applyQuaternion(b.head.W.clone().invert());
    const focus = c || si || this.opening ? .33 : 1;
    const ey = look ? Math.atan2(look.x, look.z) : -this.hy * .3;
    const ex = look ? -Math.atan2(look.y - .088, Math.hypot(look.x, look.z)) : -.12 * this.hp;
    this.ex = damp(this.ex ?? 0, clamp(ex + focus * gz[1], -.22, .32), 23, dt);
    this.ey = damp(this.ey ?? 0, clamp(ey + focus * gz[0], -.41, .41), 25, dt);
    const converge = look ? clamp(.0335 / Math.max(.3, look.length()), 0, .07) : 0;
    for (const [k, sign] of sides) r.rot('eye' + k, this.ex, this.ey - sign * converge);

    const closed = sound?.close && talk < .48;
    const jawTarget = closed ? .015 : talk * (sound?.open ? .52 : sound?.round ? .40 : .32);
    this.mouth = damp(this.mouth, Math.max(jawTarget, lg * (.31 + .12 * Math.sin(t * 19))), 25, dt);
    this.round = damp(this.round, sound?.round ? .3 + .39 * talk : 0, 19, dt);
    this.spread = damp(this.spread, sound?.spread ? .19 + .37 * talk : 0, 20, dt);
    this.press = damp(this.press, closed ? .53 : .22 * talkG * (1 - smooth(0, .14, talk)), 21, dt);
    this.brow = damp(this.brow, smooth(.42, .86, talk), 5, dt);
    const dn = smooth(.15, .55, this.hp), sm = this.smile;
    const left = blink(-this.blinkT), right = blink(-this.blinkT - .008);
    const lid = .023 + .025 * dn, awake = 1 - Math.max(left, right);
    const F = this.shape = {
      jaw: this.mouth, oo: Math.min(1, this.round * (1 - lg) + this.puff),
      ee: this.spread * (1 - this.round), press: this.press,
      smile: clamp(sm * .67 + lg * .33) * (1 - .39 * this.mouth - .33 * this.round),
      blinkL: clamp(left + lid), blinkR: clamp(right + lid),
      browUp: this.brow * .31 + lg * .15 + .038 * (1 + Math.sin(t * .81)),
      browDn: .18 * this.sun + .24 * dn * (1 - this.brow),
      squint: clamp(.21 * this.sun + sm * .30 + lg * .39) * (.44 + .56 * awake),
      lookDn: clamp(this.ex * 2.2, 0, .8) * awake
    };
    for (const o of this.morph) { const d = o.morphTargetDictionary, m = o.morphTargetInfluences; for (const k in d) m[d[k]] = F[k] ?? 0; }
    for (const n of ['jaw', 'eyeL', 'eyeR']) r.fk(n); r.apply();
    // props sit in the fingers
    const put = (o, k, along, side, into, dir, up) => { if (!o.visible) return; const hb = b['hand' + k], R = this.hr[k], sd = V().crossVectors(R.f, R.n).multiplyScalar(k === 'L' ? -1 : 1); o.position.copy(R.f).multiplyScalar(along).addScaledVector(sd, side).addScaledVector(R.n, into).applyQuaternion(hb.W).add(hb.P); const D = V().addScaledVector(R.f, dir[0]).addScaledVector(sd, dir[1]).addScaledVector(R.n, dir[2]).applyQuaternion(hb.W), U = V().addScaledVector(R.f, up[0]).addScaledVector(sd, up[1]).addScaledVector(R.n, up[2]).applyQuaternion(hb.W); basis(D, U, o.quaternion); };
    if (this.sachet.visible) {
      const o = this.sachet;
      if (this.sachetR && !this.inRight && c > 0) {
        this.transfer = { p: o.position.clone(), q: o.quaternion.clone(), time: 0 };
      }
      put(o, this.sachetR ? 'R' : 'L', ...grip, [1, .35, .1], [0, 0, 1]);
      if (this.transfer) {
        const a = this.transfer, blend = 1 - smooth(0, .18, a.time += dt);
        o.position.lerp(a.p, blend);
        o.quaternion.slerp(a.q, blend);
        if (!blend) this.transfer = null;
      }
    } else this.transfer = null;
    this.inRight = this.sachetR;
    put(this.cig, 'R', .150, .012, .012, [.15, .55, -.85], [1, 0, 0]); if (this.cig.visible) { const M = this.mouthPos(), u = smooth(.13, .045, this.cig.position.distanceTo(M)); if (u > 0) { this.cig.position.lerp(M, u); this.cig.quaternion.slerp(Q().setFromUnitVectors(UP, V(-.34, -.06, 1).normalize().applyQuaternion(b.head.W)), u); } }
    put(this.lighter, 'L', .10, .03, .03, [.1, 1, 0], [1, 0, 0]);
    put(this.cup, 'L', .085, .012, .052, [0, 1, 0], [0, 0, 1]);
  }
}
