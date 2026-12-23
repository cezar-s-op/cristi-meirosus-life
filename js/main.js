import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Man, faceMaps } from './man.js';
import { Cat, Clowder, CATS } from './cats.js';
import { Voice } from './voice.js';
import { buildWorld, px } from './world.js';
import { buildOffice } from './office.js';
import { IDS } from './shorts.js';
import { V, clamp, lerp, damp, smooth } from './rig.js';
const $ = i => document.getElementById(i), Qs = new URLSearchParams(location.search), rnd = (a, b) => a + Math.random() * (b - a);
main().catch(e => { console.error(e); $('msg').textContent = 'Lumea nu s-a putut încărca: ' + e.message; $('go').textContent = 'Reîncarcă'; $('go').disabled = false; $('go').onclick = () => location.reload(); });

async function main() {
  // ---------------------------------------------------------------- renderer, sky, light
  const canvas = $('c'), R = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }), small = Math.min(innerWidth, innerHeight) < 600; let pr = Math.min(devicePixelRatio, small ? 1.5 : 2);
  // integrated laptop graphics: fewer pixels, smaller shadow picture, shadows redrawn every second frame
  const gl = R.getContext(), dbg = gl.getExtension('WEBGL_debug_renderer_info'), gpu = String(gl.getParameter(dbg ? dbg.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); let lite = !small && /intel|uhd|iris|radeon\(tm\) graphics|swiftshader|llvmpipe|basic render/i.test(gpu) && !/\barc\b/i.test(gpu), odd = 0;
  R.setPixelRatio(pr); R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = .92; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(42, 1, .08, 600); scene.fog = new THREE.Fog('#c6d3dc', 55, 330);
  const W = buildWorld(scene), sunDir = V().copy(W.wall(0, 1)).sub(W.wall(0, 0)).multiplyScalar(.80).add(V().copy(W.wall(1, 0)).sub(W.wall(0, 0)).multiplyScalar(.42)).add(V(0, .74, 0)).normalize();
  const skyM = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { sun: { value: sunDir }, t: { value: 0 } }, vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 d; uniform vec3 sun; uniform float t; float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
    void main(){ vec3 v = normalize(d); float y = max(v.y, 0.); vec3 c = mix(vec3(.74,.80,.84), vec3(.20,.40,.68), pow(y, .55)); float s = max(dot(v, sun), 0.); c += vec3(1.,.78,.5) * (pow(s, 6.) * .16 + pow(s, 900.) * 6.); if (v.y > .02) { vec2 p = v.xz / (v.y + .12) * 1.5 + t * .004; float f = n(p)*.5 + n(p*2.1)*.27 + n(p*4.3)*.14 + n(p*9.)*.09; c = mix(c, vec3(.98,.96,.93), smoothstep(.52, .80, f) * .75 * smoothstep(.02, .25, v.y)); } if (v.y < 0.) c = mix(c, vec3(.42,.40,.37), smoothstep(0., -.08, v.y)); gl_FragColor = vec4(c, 1.);
    #include <colorspace_fragment>
    }` });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 20), skyM); sky.frustumCulled = false; { const s = new THREE.Scene(); s.add(sky); const g = new THREE.PMREMGenerator(R); scene.environment = g.fromScene(s, .03, .1, 500).texture; scene.environmentIntensity = .85; } scene.add(sky);
  const sun = new THREE.DirectionalLight('#ffe3b8', 3.5); sun.castShadow = true; sun.shadow.mapSize.set(small || lite ? 2048 : 4096, small || lite ? 2048 : 4096); Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 130 }); sun.shadow.bias = -.0004; sun.shadow.normalBias = .035; sun.shadow.radius = 2.2; scene.add(sun, sun.target); scene.add(new THREE.HemisphereLight('#cfe0f0', '#9a8670', .8));
  { const g = []; let s = 9; const r = () => (s = s * 16807 % 2147483647) / 2147483647; for (let i = 0; i < 70; i++) { const a = r() * 6.283, d = 88 + r() * 130, h = 9 + r() * 26; g.push(new THREE.BoxGeometry(12 + r() * 26, h, 11 + r() * 12).rotateY(a + r() * .5).translate(Math.cos(a) * d + 18, h / 2, Math.sin(a) * d - 12)); } scene.add(new THREE.Mesh(mergeGeometries(g), new THREE.MeshStandardMaterial({ color: '#b9b2a6', roughness: 1 }))); }
  const size = () => { R.setPixelRatio(Math.min(pr, Math.sqrt((lite ? 1.7e6 : 3.7e6) / (innerWidth * innerHeight)))); R.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); }; addEventListener('resize', size); size();

  // ---------------------------------------------------------------- characters
  const voice = new Voice(), L = new GLTFLoader(); let got = 0; const go = $('go'), load = async f => { const g = await L.loadAsync(`models/${f}.glb`); go.textContent = `Se încarcă ${Math.round(++got / 7 * 100)}%`; return g; };
  const [mg, maps, , ...cg] = await Promise.all([load('man'), faceMaps(), voice.load().then(() => got++), ...CATS.map(c => load(c.id))]);
  const man = new Man(mg, maps); scene.add(man.root); const cats = cg.map((g, i) => { const c = new Cat(g, CATS[i], small ? 7 : 13); scene.add(c.root); c.shade = W.blob(V(), .24, .17, 0, .5); return c; }), gang = new Clowder(cats, W, voice); man.shade = W.blob(V(), .42, .36, 0, .5); man.eye = V(); const O = buildOffice(R, small), Sh = O.shorts; $('pip').prepend(Sh.canvas);

  // ---------------------------------------------------------------- smoke
  const st = document.createElement('canvas'); st.width = st.height = 64; { const g = st.getContext('2d'), k = g.createRadialGradient(32, 32, 0, 32, 32, 32); k.addColorStop(0, 'rgba(255,255,255,.55)'); k.addColorStop(.5, 'rgba(255,255,255,.2)'); k.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = k; g.fillRect(0, 0, 64, 64); }
  const sTex = new THREE.CanvasTexture(st), puffs = Array.from({ length: 70 }, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: sTex, color: '#e9ebee', transparent: true, depthWrite: false, opacity: 0 })); s.visible = false; scene.add(s); return { s, v: V(), a: 9, l: 1 }; }); let pi = 0;
  const puff = (p, v, size, life, op) => { const q = puffs[pi = (pi + 1) % puffs.length]; q.s.position.copy(p); q.v.copy(v); q.a = 0; q.l = life; q.z = size; q.o = op; q.s.visible = true; };

  // ---------------------------------------------------------------- the routine
  const path = W.path, plen = path.getLength(); path.arcLengthDivisions = 600; path.updateArcLengths(); const olen = O.path.getLength(), sAt = q => { let b = 0, m = 1e9; for (let i = 0; i <= 400; i++) { const d = path.getPointAt(i / 400).distanceTo(q); if (d < m) { m = d; b = i / 400; } } return b * plen; }, sGate = sAt(W.gate), sCorner = sAt(W.corner), sBar = sAt(W.barrier); const S = { office: false, called: false, cutaway: 0, deck: [], act: 'iesire', label: 'În clădire', s: 0, skip: false, shot: 'door', inside: true, meals: 0, face: null }; let door = 0, doorTo = 0, routine, waitFor = 0, tSim = 0;
  const say = function* (a, wait = true) { voice.say(a); if (wait) yield () => !voice.busy; };
  const near = () => Math.hypot(man.root.position.x - W.stand.x, man.root.position.z - W.stand.z) < 9;
  function* walk(from, to, act, first, P = path, len = plen) { const out = P === path, dir = Math.sign(to - from); S.s = from; let gap = first ? 1.2 : .2; const comesBack = Math.random() < .35; S.skip = false;
    while ((to - S.s) * dir > .02) { const left = (to - S.s) * dir, v = Math.min(1.72, .35 + left * 1.1); man.speed = damp(man.speed, v, 3, S.dt); S.s += dir * Math.min(left, man.speed * S.dt); const u = clamp(S.s / len), p = P.getPointAt(u), t = P.getTangentAt(u).multiplyScalar(dir); man.root.position.copy(p); turnTo(Math.atan2(t.x, t.z), 6);
      if (S.skip) { S.skip = false; if (left > 9) { S.s = to - dir * 7; voice.stop(); S.cut = true; } }
      if (!voice.busy) { gap -= S.dt; const db = P === path && !first && !S.barred && act ? (sBar - S.s) * dir : 99; if (gap <= 0 && left > 5 && act && !(db > 9 && db < 21)) { const gate = out && !S.gated && !first && S.s > sGate - 5 && S.s < sCorner - 4; if (gate) S.gated = true; const bar = P === path && !first && !S.barred && (sBar - S.s) * dir > -1 && (sBar - S.s) * dir < 9; if (bar) S.barred = true; voice.say(first || (gate ? 'poarta' : bar ? 'bariera' : act)); first = null; gap = rnd(1.2, 3.2); } }
      man.look = gang.hungry && near() ? cats[0].head : null;
      if (act === 'inapoi' && comesBack && gang.hungry && S.s > plen * .72) return 'again'; yield 0; }
    man.speed = 0; }
  const turnTo = (a, k = 4) => { const d = Math.atan2(Math.sin(a - man.yaw), Math.cos(a - man.yaw)); man.yaw += d * (1 - Math.exp(-k * S.dt)); man.root.rotation.y = man.yaw; return Math.abs(d); };
  function* step(p, yaw) { const a = man.root.position.clone(), L = a.distanceTo(p); let u = 0; if (L > .1) while (u < 1) { man.speed = damp(man.speed, .8 * smooth(0, .2, 1.02 - u) + .15, 5, S.dt); u = Math.min(1, u + man.speed * S.dt / L); man.root.position.lerpVectors(a, p, u); turnTo(Math.atan2(p.x - a.x, p.z - a.z), 5); yield 0; } man.speed = 0; while (turnTo(yaw, 5) > .04) yield 0; }
  function* feed(again) {
    S.label = 'Vorbește cu pisicile'; S.shot = 'photo'; man.smileTo = .8; S.face = 'cats';
    // Finish the approach within arm's reach of the two boards, leaving room for the cats.
    const spot = W.stand.clone().add(V(.102, 0, .185).applyAxisAngle(V(0, 1, 0), W.faceWall));
    yield* step(spot, W.faceWall);
    yield* say(again ? 'iar' : 'vede');
    yield .3;
    S.label = 'Scoate mâncarea din buzunar'; S.shot = 'pocket';
    voice.say('scoate');
    yield 1;
    man.reach('L', V(.205, .86, .035), V(0, -1, .12), V(-1, 0, 0), .5);
    S.face = 'hand';
    yield 1.5;
    voice.click(3000, .12, .12);
    man.sachet.visible = true;
    man.sachetR = false;
    // Left palm supports the packet, right fingertips pinch and peel the top.
    const opening = (q, pull) => {
      man.opening = q;
      const z = .29 + .112 * q, y = 1.10 - .286 * q;
      man.reach('L', V(.132, y, z), V(-.77, .12, .64), V(.1, 1, .04), .53);
      if (q > .6) man.reach('R', V(-.085 - .088 * pull, y + .068 + .07 * pull, z + .01),
        V(.82, -.18 + .36 * pull, .57), V(-.05, -.94, -.29), .59 + .25 * pull);
    };
    yield* glide(1.65, q => opening(q, 0));
    yield .58;
    yield* glide(.46, q => opening(1, q));
    voice.click(2200, .22, .16);
    yield* glide(.75, q => opening(1, 1 - q));
    // Keep working the seal as the narration finishes.
    while (voice.busy) {
      opening(1, .10 + .09 * Math.sin(man.t * 4.2));
      yield 0;
    }
    opening(1, 0);
    yield .2;
    S.label = 'Pune mâncare în bol'; S.shot = 'photo'; S.tray = 1; S.face = 'tray';
    man.crouchTo = 1;
    voice.say('pune');
    // Exchange the packet while the hands meet. Lower both wrists with the torso.
    const support = q => man.reach('L', V(.132 + .01 * q, .814 - .261 * q, .402 - .026 * q),
      V(-.77 + .30 * q, .12, .64 + .24 * q), V(.1, 1, .04), .53 - .19 * q);
    yield* glide(1.27, q => {
      const c = man.crouch;
      support(c);
      if (q > .06) man.sachetR = true;
      man.reach('R', V(-.085 - .052 * c, .882 - .382 * c, .412 + .075 * c),
        V(.82 - .68 * c, -.18 - .44 * c, .57 + .21 * c), V(.96 * c, -.94 + .71 * c, -.29), .66);
    });
    man.opening = 0;
    const wrist = man.hand.R.tp.clone(), start = wrist.clone();
    let lastShift = 0, lastStretch = 0, previousF, previousN;
    const steady = () => man.reach('L', V(.12 + .085 * man.shift, .51 + .034 * man.shift, .397 - .01 * man.shift),
      V(-.52, .12, .86), V(-.16, 1, .06), .38);
    const aim = (k, progress, pour) => {
      const t = man.toModel(W.trays[k]), side = clamp(t.x / .48, -1, 1);
      const dip = Math.sin(pour * Math.PI), shake = dip * Math.sin(pour * 22);
      man.stretch = lerp(lastStretch, 1, smooth(0, .86, progress));
      man.shift = lerp(lastShift, side, progress);
      // The wrist sits behind the packet. Subtract the actual grip offset before solving the arm.
      const f = V(.48 * side, -.80 - .17 * dip + .11 * shake, .66 - .14 * dip).normalize();
      const n = V(1, .04, -.22);
      n.addScaledVector(f, -n.dot(f)).normalize();
      const center = t.add(V(.008 * shake, .127 - .027 * dip + .009 * shake, -.005));
      wrist.lerpVectors(start, man.packetWrist(center, f, n), progress);
      f.lerp(previousF, 1 - progress);
      n.lerp(previousN, 1 - progress);
      wrist.y += .10 * Math.sin(progress * Math.PI);
      man.reach('R', wrist, f, n, .66 + .11 * dip);
      steady();
    };
    for (const k of [1, 0, 2]) {
      S.tray = k;
      start.copy(wrist);
      lastShift = man.shift;
      lastStretch = man.stretch;
      previousF = man.hand.R.tf.clone();
      previousN = man.hand.R.tn.clone();
      yield* glide(k === 2 ? 1.42 : .95, q => aim(k, q, 0));
      voice.click(900, .3, .05);
      if (k === 1) S.shot = 'bowls';
      yield* glide(1.5, q => {
        aim(k, 1, q);
        W.pour(k, q);
      });
    }
    gang.serve();
    S.meals++;
    const side = man.shift;
    start.copy(wrist);
    yield* glide(.67, q => {
      man.shift = side * (1 - q);
      man.stretch = 1 - q;
      steady();
      man.reach('R', wrist.lerpVectors(start, V(-.14, .50, .40), q), V(.34, -.15, 1), V(.8, .26, -.28), .63);
    });
    // React to the cats while the last words finish instead of freezing mid-reach.
    S.face = 'cats';
    while (voice.busy) {
      man.reach('R', V(-.14, .50 + .015 * Math.sin(man.t * 2.8), .40), V(.34, -.15, 1), V(.8, .26, -.28), .63);
      yield 0;
    }
    man.crouchTo = 0;
    yield* glide(1.3, q => {
      support(1 - q);
      man.reach('R', V(-.14 - .068 * q, .50 + .396 * q, .40 - .30 * q), V(.34, -.15 - .81 * q, 1 - .84 * q), V(.8, .26, -.28), .63);
    });
    man.sachet.visible = false;
    man.release('L'); man.release('R');
    S.label = 'Se uită cum mănâncă'; S.shot = 'eat'; S.face = 'cats'; man.leanTo = .5;
    yield* say('mananca'); yield .8; man.leanTo = 0; S.shot = 'photo';
    yield () => gang.mode !== 'eat' || gang.eatT > 9;
  }
  function* smoke() {
    S.label = 'Fumează o țigară'; S.face = 'far'; man.smileTo = .1; S.shot = 'smoke'; yield* step(W.smoke, W.faceWall + Math.PI * .86); voice.say('aprinde'); yield .6; man.reach('R', V(-.205, .86, .03), V(0, -1, .12), V(1, 0, 0), .5); yield 1.2; man.cig.visible = true; man.paper.scale.y = 1; man.paper.position.y = .052; man.ember.position.y = .082; man.ember.material.emissiveIntensity = 0;
    const hold = () => { const m = man.mouthPos(), f = V(.42, .62, -.66).normalize(); man.reach('R', V(m.x - .012, m.y - .008, m.z + .042).addScaledVector(f, -.155), f, V(.72, -.62, -.12), .55); }, rest = () => man.reach('R', V(-.20, 1.06, .27), V(.55, .28, .78), V(.75, .35, -.55), .62);
    for (let q = 0; q < 1.3; q += S.dt) { hold(); yield 0; } man.lighter.visible = true; for (let q = 0; q < 2.0; q += S.dt) { hold(); const m = man.mouthPos(); man.reach('L', V(m.x + .10, m.y - .13, m.z + .10), V(-.12, .55, .35), V(-.9, .1, -.1), .9); if (q > 1 && !man.flame.visible) { man.flame.visible = true; voice.click(2600, .05, .3); } if (q > 1.4) man.ember.material.emissiveIntensity = 3; yield 0; }
    man.flame.visible = false; man.release('L'); yield .3; man.lighter.visible = false; rest(); yield () => !voice.busy; let burn = 0;
    const drags = Math.random() < .3 ? 4 : 2; for (let i = 0; i < drags; i++) { voice.stop(); for (let q = 0; q < 1.7; q += S.dt) { hold(); if (q > .8) { man.ember.material.emissiveIntensity = 6; burn = Math.min(.8, burn + S.dt * .16); man.paper.scale.y = 1 - burn; man.paper.position.y = .024 + .028 * (1 - burn); man.ember.position.y = .0265 + .0555 * (1 - burn); } yield 0; } man.ember.material.emissiveIntensity = 1.6; rest(); yield .45; man.puff = .8; for (let q = 0; q < 1.1; q += S.dt) { if (Math.random() < S.dt * 22) { const m = man.toWorld(man.mouthPos()), d = V(0, .10, 1).applyAxisAngle(V(0, 1, 0), man.yaw + man.hy); puff(m, d.multiplyScalar(rnd(.45, .75)).add(V(rnd(-.06, .06), rnd(-.03, .08), rnd(-.06, .06))), .09, rnd(1.6, 2.8), .42); } yield 0; } man.puff = 0;
      if (i % 2 === 0) { S.shot = i ? 'smoke2' : 'smoke'; yield* say('fumeaza'); yield .5; } else yield 1; if (gang.hungry && i > 1) break; }
    S.label = 'Stinge țigara'; voice.say('stinge'); yield 1.2; man.reach('R', V(-.27, .78, .10), V(0, -1, .2), V(1, 0, 0), .6); yield .9; man.ember.material.emissiveIntensity = 0; man.cig.visible = false; man.release('R'); yield () => !voice.busy; }
  // ---- the office: walks in, sits, watches Shorts instead of working
  const seatHands = { mouse: () => man.reach('R', V(-.295, .812, .385), V(.02, -.16, 1), V(0, -1, -.12), .40), key: () => man.reach('L', V(.17, .815, .40), V(-.12, -.18, 1), V(0, -1, -.12), .45), chin: () => { const m = man.mouthPos(); man.reach('L', V(m.x + .055, m.y - .175, m.z - .005), V(-.22, 1, .12), V(-.25, .1, -1), .95); }, point: () => man.reach('L', V(.10, 1.06, .40), V(-.30, .38, 1), V(-.75, -.6, 0), .10), lap: () => man.release('L') };
  const toOffice = () => { S.office = S.inside = true; O.scene.add(man.root); man.root.visible = true; man.shade.visible = false; S.cut = true; }, toStreet = () => { S.office = false; scene.add(man.root); S.cut = true; }, pick = a => a[Math.random() * a.length | 0];
  function* during(cur, f) { while (voice.cur === cur && cur) { f?.(cur.t, cur); yield 0; } }
  function* glide(sec, f) { for (let q = 0; q < 1; q += S.dt / sec) { f(smooth(0, 1, q)); yield 0; } f(1); }
  function* sip() { const q = O.cup.position; man.reach('L', V(-(q.x - O.HX) - .03, .84, .50), V(-.1, -.1, 1), V(-1, 0, .1), .8); yield .9; man.cup.visible = true; O.cup.visible = false; for (let t = 0; t < 2.4; t += S.dt) { const m = man.mouthPos(), k = smooth(.7, 1.1, t) * (1 - smooth(2, 2.4, t)); man.reach('L', V(m.x + .115, m.y - .055 + .03 * k, m.z + .055), V(-.95, .12 + .1 * k, .05), V(-.1, .55 * k, -1), .95); yield 0; } man.reach('L', V(-(q.x - O.HX) - .03, .84, .50), V(-.1, -.1, 1), V(-1, 0, .1), .8); yield .8; man.cup.visible = false; O.cup.visible = true; seatHands.key(); }
  function* clip(i) { if (!S.deck.length) { S.deck = [...IDS].sort(() => Math.random() - .5); if (S.deck.at(-1) === Sh.id) S.deck.unshift(S.deck.pop()); } const id = S.deck.pop(); voice.buffer('s_' + id); seatHands.mouse(); man.tap = 1; yield .18; voice.click(2400, .03, .12); Sh.open(id); S.seen++; S.shot = i % 3 === 1 ? 'screen' : 'over'; S.face = 'screen'; man.leanTo = pick([0, .25, -.18]); yield 1.1; const c = voice.say('s_' + id), pose = pick(['chin', 'key', 'lap']); let pt = 0; if (pose !== 'chin') seatHands[pose]();
    yield* during(c, t => { if (pose === 'chin' && t < c.parts[2].at) seatHands.chin(); if (t > c.parts[1].at && !pt) { pt = 1; S.shot = pick(['face2', 'side', 'face2']); if (pose !== 'chin') seatHands.point(); } if (t > c.parts[2].at && pt === 1) { pt = 2; /degetul/.test(c.text) ? seatHands.point() : seatHands.key(); } if (t > c.len - .9) man.laughTo = .9; if (S.leave) voice.stop(); });
    man.laughTo = .9; yield rnd(.5, 1.1); man.laughTo = 0; man.smileTo = .45; yield rnd(.5, 1.2); }
  function* office() {
    toOffice(); const E = Math.PI; S.label = 'Intră la birou'; S.face = null; man.smileTo = .12; S.shot = 'lobby'; S.leave = false; S.skip = false; S.seen = 0; Sh.mode = 'desktop'; Sh.tick = 0; O.setChair(5.14, .6); O.mainTo = 1; const p0 = O.path.getPointAt(0), t0 = O.path.getTangentAt(0); man.root.position.copy(p0); man.yaw = Math.atan2(t0.x, t0.z); man.root.rotation.y = man.yaw; S.s = 0; yield .7;
    for (const y of walk(0, olen, 'birou', 'birou', O.path, olen)) { if (S.s > 2.4) O.mainTo = 0; if (man.root.position.z > -1.4) S.shot = 'room'; yield y; }
    S.label = 'Se așază la birou'; S.shot = 'side'; S.face = 'screen';
    while (turnTo(E, 5) > .04) yield 0;
    const r = man.root.position, entry = r.clone(), seatedZ = entry.z + .38;
    yield* glide(.8, q => {
      O.setChair(lerp(5.14, seatedZ + .02, q), .6 * (1 - q));
      r.x = lerp(entry.x, O.seat.x, q);
    });
    // The feet stay planted as the pelvis moves back. Roll only after contact.
    function* sitDown(down) {
      man.sitTo = down ? 1 : 0;
      yield* glide(.96, q => { r.z = lerp(entry.z, seatedZ, down ? q : 1 - q); });
    }
    function* rollChair(inward) {
      man.rollDistance = seatedZ - O.seat.z;
      yield* glide(1.7, q => {
        man.roll = inward ? q : -q;
        r.z = lerp(seatedZ, O.seat.z, inward ? q : 1 - q);
        O.setChair(r.z + .02);
      });
      man.roll = 0;
    }
    yield* sitDown(true);
    yield* rollChair(true);
    seatHands.mouse(); seatHands.key();
    yield () => !voice.busy;
    yield .3;
    let c = voice.say('asaza'); S.shot = 'over'; yield* during(c, t => { if (t > 1.5 && t < 1.6) man.tap = 1; if (S.leave) voice.stop(); }); S.label = 'Lucrează la Shorts'; const t1 = tSim, stay = rnd(175, 235); let i = 0, worked = rnd(35, 80), away = rnd(55, 100);
    while (tSim - t1 < stay && !S.leave) { yield* clip(i++); if (S.leave) break; const t = tSim - t1;
      if (t > away) { away += rnd(70, 110); S.cutaway = 4.6; }
      if (t > worked) { worked += rnd(80, 130); S.label = 'Se preface că lucrează'; S.shot = 'face2'; S.face = 'door'; man.leanTo = .35; const keep = Sh.t; yield .5; Sh.mode = 'excel'; Sh.t = 0; Sh.tick = 0; c = voice.say('munca'); yield* during(c, q => { const k = n => .012 * Math.max(0, Math.sin(q * 17 + n)); man.reach('L', V(.17, .815 + k(0), .40), V(-.12, -.22, 1), V(0, -1, -.12), .5 + .2 * Math.sin(q * 19)); man.reach('R', V(-.05, .815 + k(2.5), .40), V(.12, -.22, 1), V(0, -1, -.12), .5 + .2 * Math.cos(q * 16)); if (Math.random() < S.dt * 8) voice.click(2600, .02, .05); if (q > 2) S.face = 'screen'; if (q > c.parts[1].at) S.shot = 'over'; if (S.leave) voice.stop(); }); man.leanTo = 0; Sh.mode = 'shorts'; Sh.t = keep; seatHands.mouse(); S.label = 'Lucrează la Shorts'; yield .5; }
      else if (i % 3 === 0) { c = voice.say('reactie'); S.shot = pick(['side', 'face2']); if (/inimioar/.test(c.text)) { man.tap = 1; Sh.liked = 1; } if (/apă/.test(c.text)) { yield 1; yield* sip(); } yield* during(c, () => { if (S.leave) voice.stop(); }); yield .4; } }
    // the cats win: packet from the drawer, back out
    S.leave = false; S.skip = false; S.cutaway = 0; man.laughTo = 0; man.leanTo = .3; S.label = 'Ia un plic din sertar'; S.shot = 'drawer'; S.face = 'drawer'; Sh.mode = 'desktop'; Sh.tick = 0; voice.say('pleaca'); man.release('L'); man.reach('R', V(-.44, .60, .26), V(-.05, -.7, .7), V(0, -.6, -.8), .8); yield .9; voice.click(500, .25, .10); yield* glide(.7, q => { O.drawer.position.z = O.drawerZ + .30 * q; man.reach('R', V(-.44, .62, .26 - .10 * q), V(-.02, -.8, .6), V(0, -.6, -.8), .8); }); yield .5; man.sachetR = true; man.sachet.visible = true; voice.click(3000, .12, .1); yield .3; S.face = 'hand'; man.reach('R', V(-.13, .98, .33), V(.35, .6, .6), V(.3, -.1, -1), .8); yield* glide(.8, q => { O.drawer.position.z = O.drawerZ + .30 * (1 - q); }); yield 1.1; man.reach('R', V(-.27, .60, .05), V(0, -1, .15), V(1, 0, 0), .6); yield .8; man.sachet.visible = false; man.sachetR = false; man.release('R'); man.leanTo = 0; S.shot = 'side'; S.face = null;
    yield* rollChair(false);
    yield* sitDown(false);
    yield* glide(.6, q => {
      O.setChair(lerp(seatedZ + .02, 5.14, q), .6 * q);
      r.x = lerp(O.seat.x, entry.x, q);
    });
    S.label = 'Pleacă la pisici'; S.shot = 'room'; let nb = 0; for (const y of walk(olen, 0, null, null, O.path, olen)) { nb += S.dt; if (man.root.position.z < .8) S.shot = 'lobby'; if (S.s < 4.6) O.mainTo = 1; if (S.s < .5) break; yield y; } O.mainTo = 0; man.speed = 0; yield () => !voice.busy; man.root.visible = false; toStreet(); }
  const reset = () => { voice.stop(); for (const k of ['L', 'R']) { man.release(k); man.hand[k].w = 0; } Object.assign(man, { seat: 0, lower: 0, roll: 0, opening: 0, shift: 0, stretch: 0, sit: 0, sitTo: 0, crouch: 0, crouchTo: 0, lean: 0, leanTo: 0, laughTo: 0, puff: 0, speed: 0, sachetR: false }); for (const o of [man.sachet, man.cig, man.lighter, man.flame, man.cup]) o.visible = false; O.cup.visible = true; O.drawer.position.z = O.drawerZ; O.mainTo = 0; Object.assign(S, { skip: false, leave: false, cutaway: 0, face: null }); waitFor = 0; };
  const jump = to => { reset(); if (to === 'pisici') { toStreet(); if (!gang.hungry && gang.mode !== 'eat') gang.ask(); } routine = day(to); };
  function* day(from) {
    while (true) { if (from === 'birou') { from = null; yield* office(); continue; } from = null;
      S.label = 'În clădire, ia un plic cu mâncare'; S.inside = true; man.root.visible = man.shade.visible = false; S.shot = 'door'; man.root.position.copy(W.doorIn); S.s = 0; S.gated = S.barred = false; yield 1; S.first = false; if (!gang.hungry && gang.mode !== 'eat') gang.ask();
      doorTo = 1; const t0 = path.getTangentAt(0); man.yaw = Math.atan2(t0.x, t0.z); man.root.rotation.y = man.yaw; yield .8; man.root.visible = man.shade.visible = true; S.inside = false; S.label = 'Iese din clădire'; man.smileTo = .15; S.face = null; const out = walk(0, plen, 'mers', 'iesire'); let n = 0;
      for (const y of out) { n += S.dt; if (n > 3.2) doorTo = 0; if (n > 6) S.label = 'Merge spre pisici'; S.shot = near() ? (S.s > plen - 1.6 ? 'photo' : 'vine') : S.s > sGate - 1 ? 'walk' : S.s > 6 ? 'link' : 'door'; yield y; }
      yield* feed(false); yield* smoke(); while (gang.hungry) { yield* feed(true); }
      while (true) { S.label = 'Se întoarce în clădire'; S.face = null; S.shot = 'walk'; man.smileTo = .15; const it = walk(plen, 4.2, 'inapoi'); let r; S.gated = S.barred = false; while (!(r = it.next()).done) { if (S.s < sGate - 2) S.shot = 'link'; yield r.value; } if (r.value !== 'again') break; man.speed = 0; voice.say('iar'); S.label = 'L-au strigat, se întoarce'; const s0 = S.s; const b = walk(s0, plen, 'mers'); for (const y of b) yield y; yield* feed(true); }
      S.shot = 'door'; S.label = 'Intră în clădire'; doorTo = 1; const it = walk(4.2, 0, 'intrare', 'intrare'); voice.say('intrare'); yield* it; man.root.visible = man.shade.visible = false; doorTo = 0; S.inside = true; yield () => !voice.busy; yield* office(); } }
  routine = day(); S.first = true; S.dt = .016;
  function tickRoutine(dt) { S.dt = dt; if (typeof waitFor === 'function') { if (!waitFor()) return; waitFor = 0; } if (waitFor > 0) { waitFor -= dt; if (waitFor > 0) return; } waitFor = routine.next().value; }

  // ---------------------------------------------------------------- camera
  const C = { mode: 'regie', az: 0, el: 0, zoom: 1, idle: 9, p: V(), t: V(), fov: 42, key: '', walkT: 0, walkI: 0 }; const wl = W.wall, S0 = W.S0, UPV = V(0, 1, 0);
  const orbit = (t, az, el, d) => V(t.x + Math.sin(az) * Math.cos(el) * d, t.y + Math.sin(el) * d, t.z + Math.cos(az) * Math.cos(el) * d);
  function shot(dt) { const m = man.root.position, chest = V(m.x, 1.18, m.z), tall = clamp(1.05 / cam.aspect, 1, 1.8), k = C.mode === 'regie' ? (S.cutaway > 0 ? 'pisici' : S.shot) : C.mode, of = (t, p, f, k = 2.4) => ({ t, p, f, k, o: 1 });
    if (S.office && !(k === 'pisici' || k === 'harta')) { const at = O.at, hx = O.HX, w = Math.sin(tSim * .21) * .06; if (k === 'fata') { const h = man.toWorld(man.mouthPos()).add(V(0, .03, 0)), dn = .5 * Math.max(0, man.hp || 0); return of(h, orbit(h, man.yaw + man.hy * .6 - .62, .06 - dn, .98 * tall), 32, 5); }
      if (k === 'lobby') return of(V(m.x, 1.15, m.z), at(.25, 1.62, -1.2), 48); if (k === 'room') return of(V(lerp(m.x, 200, .35), 1.0, Math.max(m.z, 1) * .7 + 1.4), at(3.75, 1.85, 1.75), 52); if (k === 'side') return of(at(hx + .28, 1.0, 4.12), at(hx + 2.1 * tall, 1.42 + w, 5.0), 40);
      if (k === 'over') return of(at(hx + .10, 1.10, 3.6), at(hx + .62 + w, 1.52, 4.47 + .92 * tall), 38); if (k === 'screen') return of(O.screenPos, at(O.screenPos.x - 200 + .07, 1.16, 3.49 + .74 * tall), 40); if (k === 'drawer') return of(at(hx + .30, .78, 4.2), at(hx + 1.45 * tall, 1.30, 5.05), 42);
      return of(at(hx + .02, 1.17, 4.4), at(hx + .84 + w, 1.28, 3.66 - .1 * (tall - 1)), 38 + 10 * (tall - 1)); }
    if (k === 'fata') { const h = man.toWorld(man.mouthPos()).add(V(0, .03, 0)), dn = .5 * Math.max(0, man.hp || 0); return { t: h, p: orbit(h, man.yaw + man.hy * .8 + .30, .02 - dn, 1.25 * tall), f: 30, k: 5 }; }
    if (k === 'pisici') { const c = V(); cats.forEach(q => c.addScaledVector(q.pos, .2)); c.y = .20; return { t: c, p: orbit(c, W.faceWall + 2.45, .28, 2.7 * tall), f: 38, k: 3 }; }
    if (k === 'link') { const t = V(m.x, 1.0, m.z); return { t: t.lerp(W.gate, .28), p: W.linkEye, f: 40, k: 2.4 }; }
    if (k === 'harta') return { t: W.mapC, p: V(W.mapC.x, 96 * tall, W.mapC.z + .6), f: 46, k: 2.2, free: 1 };
    if (k === 'door') { const o = W.doorOut, d = V().subVectors(W.doorOut, W.doorIn).normalize(), a = Math.atan2(d.x, d.z); return { t: V(lerp(o.x, m.x, .6), 1.25, lerp(o.z, m.z, .6)), p: orbit(V(o.x, 1.2, o.z), a - .55, .10, 5.6 * tall), f: 42, k: 3 }; }
    if (k === 'vine') return { t: V(lerp(m.x, W.stand.x, .25), .95, lerp(m.z, W.stand.z, .25)), p: wl(1.6, .95 + .5 * (tall - 1), 1.95), f: 46, k: 2.6 };
    if (k === 'photo') return { t: wl(S0 + .1, 1.35, .74), p: wl(S0 + 5.4 * tall, 3.75, 1.62), f: 34, k: 2.4 };
    if (k === 'pocket') return { t: V(m.x, 1.22, m.z), p: wl(S0 - 2.1 * tall, .78, 1.42), f: 38, k: 2.6 };
    if (k === 'bowls') return { t: wl(S0 - .05, .80 + (tall - 1) * .5, .30 + (tall - 1) * .25), p: wl(S0 - 2.25 * tall, 1.30, .72), f: 40, k: 2.4 };
    if (k === 'eat') return { t: wl(S0 - .05, .80, .14), p: wl(S0 - 1.75 * tall, 1.25 - .25 * Math.sin(man.t * .12), .40), f: 38, k: 2.2 };
    if (k === 'smoke') return { t: V(m.x, 1.50, m.z), p: orbit(V(m.x, 1.46, m.z), man.yaw + .42, .03, 1.75 * tall), f: 36, k: 2.6 };
    if (k === 'smoke2') return { t: V(m.x, 1.15, m.z), p: orbit(V(m.x, 1.1, m.z), man.yaw - .62, .06, 3.3 * tall), f: 38, k: 2.6 };
    C.walkT += dt; if (C.walkT > 10.5) { C.walkT = 0; C.walkI++; } const al = S.s > sGate - 2.5 && S.s < sCorner + 1.5, w = al ? [[.13, .05, 3.3, 42], [3.05, .15, 3.4, 46], [-.16, .02, 1.9, 36]][C.walkI % 3] : [[.38, .05, 3.0, 40], [-1.15, .10, 3.9, 40], [2.75, .24, 4.8, 48], [-.30, .02, 1.75, 36]][C.walkI % 4]; if (w[2] < 2) chest.y = 1.5; return { t: chest, p: orbit(chest, man.yaw + w[0], w[1], w[2] * tall), f: w[3], k: 3.2 }; }
  const clear = (t, p) => { const d = V().subVectors(p, t); let ok = 1; for (let i = 3; i <= 24; i++) { if (W.blocked(V().copy(t).addScaledVector(d, i / 24))) { ok = (i - 1.6) / 24; break; } } return V().copy(t).addScaledVector(d, Math.max(.2, ok)); };
  function camera(dt) { S.cutaway = Math.max(0, S.cutaway - dt); const s = shot(dt), key = C.mode + S.shot + (S.cutaway > 0); if (C.o !== !!s.o) { C.o = !!s.o; S.cut = true; voice.far = C.o; if (voice.ctx) voice.indoor(C.o); } if (C.mode === 'regie' && C.key !== key && C.key.startsWith('regie')) S.cut = true; C.key = key; C.idle += dt; if (C.idle > 5 && C.mode === 'regie') { C.az = damp(C.az, 0, 1.5, dt); C.el = damp(C.el, 0, 1.5, dt); C.zoom = damp(C.zoom, 1, 1.5, dt); }
    const d = V().subVectors(s.p, s.t), L = d.length() * C.zoom, az = Math.atan2(d.x, d.z) + C.az, el = clamp(Math.asin(clamp(d.y / d.length(), -1, 1)) + C.el, -.12, 1.54); let p = orbit(s.t, az, el, L); if (s.o) p = O.keep(p); else if (!s.free && L < 40) p = clear(s.t, p); p.y = Math.max(.14, p.y);
    const far = C.p.distanceTo(p) > 9 && C.mode === 'regie'; if (S.cut || far || C.first === undefined) { C.p.copy(p); C.t.copy(s.t); C.fov = s.f; S.cut = false; C.first = 0; } const a = 1 - Math.exp(-s.k * dt * (C.idle < 1 ? 4 : 1)); C.p.lerp(p, a); C.t.lerp(s.t, 1 - Math.exp(-s.k * 1.3 * dt)); C.fov = lerp(C.fov, s.f, a);
    cam.position.copy(C.p); cam.up.set(0, 1, 0); cam.lookAt(C.t); if (Math.abs(cam.fov - C.fov) > .01) { cam.fov = C.fov; cam.updateProjectionMatrix(); } }
  const ptr = new Map(); let pinch = 0; canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY]); pinch = 0; });
  canvas.addEventListener('pointermove', e => { const q = ptr.get(e.pointerId); if (!q) return; C.idle = 0; if (ptr.size === 1) { C.az -= (e.clientX - q[0]) * .006; C.el = clamp(C.el + (e.clientY - q[1]) * .005, -1.4, 1.5); } q[0] = e.clientX; q[1] = e.clientY; if (ptr.size === 2) { const [a, b] = [...ptr.values()], D = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) C.zoom = clamp(C.zoom * pinch / D, .35, 4); pinch = D; } });
  for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, e => { ptr.delete(e.pointerId); pinch = 0; }); canvas.addEventListener('wheel', e => { e.preventDefault(); C.idle = 0; C.zoom = clamp(C.zoom * Math.exp(e.deltaY * .001), .35, 4); }, { passive: false });
  canvas.addEventListener('keydown', e => { const k = { ArrowLeft: [-.15, 0], ArrowRight: [.15, 0], ArrowUp: [0, .1], ArrowDown: [0, -.1] }[e.key]; if (k) { C.idle = 0; C.az += k[0]; C.el += k[1]; e.preventDefault(); } });

  // ---------------------------------------------------------------- interface
  const setCam = m => { C.mode = m; C.az = C.el = 0; C.zoom = 1; if (m !== 'regie') C.idle = 9; for (const b of document.querySelectorAll('[data-cam]')) b.setAttribute('aria-pressed', b.dataset.cam === m); }; for (const b of document.querySelectorAll('[data-cam]')) b.onclick = () => setCam(b.dataset.cam);
  let paused = false; const press = (b, v) => b.setAttribute('aria-pressed', v); $('snd').onclick = () => { voice.mute(voice.on); press($('snd'), voice.on); }; const setPause = v => { paused = v; voice.pause(v); press($('pau'), v); $('pau').textContent = v ? 'Continuă' : 'Pauză'; }; $('pau').onclick = () => setPause(!paused); $('ask').onclick = () => { gang.ask(); gang.meowIn = 0; if (S.office) S.leave = true; }; $('salt').onclick = () => { const o = S.office; jump(o ? 'pisici' : 'birou'); }; $('skip').onclick = () => { S.skip = true; if (S.office) S.leave = true; };
  const tags = ['El e aici', 'Pisicile'].map(t => { const d = document.createElement('div'); d.className = 'miau'; d.textContent = t; d.style.opacity = 0; document.body.append(d); return d; }), bubbles = []; gang.onMeow = c => { if (!document.body.classList.contains('play')) return; const d = document.createElement('div'); d.className = 'miau'; d.textContent = ['Miau!', 'Miauuu?', 'Mrrau!', 'Miau-miau!', 'Miau.', 'Mau?!'][Math.random() * 6 | 0]; const s = document.createElement('small'); s.textContent = c.info.name; d.append(s); d.style.opacity = 0; document.body.append(d); bubbles.push({ d, c, t: 0 }); };
  const sub = $('sub'), em = document.createElement('em'), restT = document.createTextNode(''); sub.append(em, restT); let lastT = '', lastN = -1, hudT = 0;
  function hud(dt) { const w = voice.words(); if (!w) { sub.hidden = true; lastT = ''; } else { sub.hidden = false; let n = w.n; while (n < w.text.length && w.text[n] !== ' ') n++; if (n !== lastN || w.text !== lastT) { em.textContent = w.text.slice(0, n); restT.data = w.text.slice(n); lastN = n; lastT = w.text; } }
    for (let i = bubbles.length; i--;) { const b = bubbles[i]; b.t += dt; const p = b.c.head.clone(); p.y += .12; const far = p.distanceTo(cam.position); p.project(cam); if (b.t > 1.5) { b.d.remove(); bubbles.splice(i, 1); continue; } const vis = !C.o && p.z < 1 && Math.abs(p.x) < .96 && Math.abs(p.y) < .9 && far < 40; b.d.style.opacity = vis ? smooth(0, .12, b.t) * (1 - smooth(1.2, 1.5, b.t)) : 0; b.d.style.transform = `translate(${(p.x * .5 + .5) * innerWidth}px,${(-p.y * .5 + .5) * innerHeight - 46 - b.t * 14}px) scale(${.6 + .4 * smooth(0, .15, b.t)})`; }
    tags.forEach((d, i) => { const p = (i ? cats[0].home : man.root.position).clone().project(cam); d.style.opacity = C.mode === 'harta' ? 1 : 0; d.style.transform = `translate(${(p.x * .5 + .5) * innerWidth}px,${(-p.y * .5 + .5) * innerHeight - 32}px)`; });
    $('pip').classList.toggle('on', C.o && Sh.mode === 'shorts' && /side|face2|fata/.test(C.mode === 'regie' ? S.shot : C.mode));
    if ((hudT -= dt) < 0) { hudT = .2; $('salt').textContent = S.office ? 'La pisici' : 'La birou'; $('what').textContent = S.label; const g = gang, m = Math.max(0, Math.ceil(g.left)); $('hun').textContent = g.mode === 'rest' ? `Le e foame din nou în ${m} s` : g.mode === 'eat' ? 'Pisicile mănâncă' : 'Pisicile cer mâncare'; $('bar').firstChild.style.transform = `scaleX(${g.mode === 'rest' ? g.left / g.period : g.mode === 'eat' ? clamp(g.eatT / 15) : 0})`; } }

  // ---------------------------------------------------------------- frame
  let playing = false, chirp = 3; const tmp = V();
  function sim(dt) { tSim += dt; const talk = voice.update(dt); if (playing) tickRoutine(dt); door = damp(door, doorTo, 4, dt); W.door.rotation.y = -door * 1.5; W.arm.rotation.z = damp(W.arm.rotation.z, !S.inside && !S.office && playing && man.root.position.distanceTo(W.barrier) < 5.2 ? 1.36 : 0, 2.2, dt); if (S.office || O.warm === undefined) { O.warm = 1; O.tick(dt, tSim, man.root.position); O.blob.visible = S.office && man.sit < .3; O.blob.position.set(man.root.position.x, .012, man.root.position.z); }
    man.look = S.face === 'cats' ? cats[(tSim / 3.1 | 0) % 5].head : S.face === 'hand' ? man.toWorld(man.sachet.visible ? man.sachet.position : man.rig.b.handL.P, tmp) : S.face === 'screen' ? O.screenPos : S.face === 'door' ? O.at(O.DX, 1.5, 0) : S.face === 'drawer' ? O.at(O.HX + .45, .55, 4.2) : S.face === 'tray' ? W.trays[S.tray ?? 1] : S.face === 'far' ? tmp.copy(man.root.position).add(V(Math.sin(man.yaw + .5 * Math.sin(tSim * .35)) * 8, 1.7 + .5 * Math.sin(tSim * .22), Math.cos(man.yaw + .5 * Math.sin(tSim * .35)) * 8)) : playing ? man.look : cam.position;
    man.update(dt, talk, voice.sound); man.root.updateMatrixWorld(); man.toWorld(man.mouthPos(), man.eye); man.shade.position.set(man.root.position.x, .02, man.root.position.z); gang.update(dt, man, !S.inside && near(), man.crouchTo > .5); for (const c of cats) { c.shade.position.set(c.pos.x, .021, c.pos.z); c.shade.rotation.z = c.yaw + Math.PI / 2; }
    if (man.cig.visible && man.ember.material.emissiveIntensity > 0 && Math.random() < dt * 9) puff(man.model.localToWorld(man.ember.position.clone().applyQuaternion(man.cig.quaternion).add(man.cig.position)), V(rnd(-.02, .02), rnd(.10, .16), rnd(-.02, .02)), .018, 1.9, .30);
    for (const q of puffs) if (q.s.visible) { q.a += dt; const u = q.a / q.l; if (u > 1) { q.s.visible = false; continue; } q.v.multiplyScalar(1 - 1.1 * dt); q.v.y += .05 * dt; q.s.position.addScaledVector(q.v, dt); q.s.scale.setScalar(q.z * (1 + u * 4.5)); q.s.material.opacity = q.o * (1 - u) * smooth(0, .06, u); }
    W.update.forEach(f => f(tSim)); skyM.uniforms.t.value = tSim; if ((chirp -= dt) < 0) { chirp = rnd(3, 9); if (!C.o) voice.chirp(); } }
  const lighter = () => { lite = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.map?.dispose(); sun.shadow.map = null; };
  const shadows = () => { if (lite) { R.shadowMap.autoUpdate = false; R.shadowMap.needsUpdate = !(odd ^= 1) || !sun.shadow.map; } };
  function frame(dt) { shadows(); camera(dt); if (C.o) { hud(dt); R.render(O.scene, cam); return; } const c = V().lerpVectors(man.root.position, cam.position, C.mode === 'harta' ? 0 : .35); if (C.mode === 'harta') c.copy(W.mapC); const half = C.mode === 'harta' ? 58 : 26, sc = sun.shadow.camera; if (sc.right !== half) { sc.left = sc.bottom = -half; sc.right = sc.top = half; sc.updateProjectionMatrix(); } const q = half * 2 / sun.shadow.mapSize.x * 8; c.set(Math.round(c.x / q) * q, 0, Math.round(c.z / q) * q); sun.target.position.copy(c); sun.position.copy(c).addScaledVector(sunDir, 70); hud(dt); R.render(scene, cam); }
  // title screen: him with the cats
  man.root.position.copy(W.stand); man.yaw = W.faceWall - 1.86; man.look = cam.position; man.root.rotation.y = man.yaw; man.smileTo = .22; S.inside = false; S.face = null; gang.mode = 'rest'; gang.left = 1e9; { const a = W.wall(S0 + .1, 1.9); [[-.95, .55], [-.55, .25], [.62, .2], [1.0, .5], [-.1, .78]].forEach(([x, z], i) => { const y = man.yaw, c = cats[i]; c.pos.set(man.root.position.x + Math.cos(y) * x + Math.sin(y) * z, 0, man.root.position.z - Math.sin(y) * x + Math.cos(y) * z); c.yaw = y + rnd(-.3, .3); c.goal = null; }); }
  R.compile(O.scene, cam); const title = () => { man.look = cam.position; const m = man.root.position, t = V(m.x, .95, m.z), land = innerWidth > innerHeight; const p = orbit(t, man.yaw + .12 + Math.sin(tSim * .15) * .08, .07, land ? 4.0 : 5.2), rt = V(Math.cos(man.yaw + .12), 0, -Math.sin(man.yaw + .12)); if (land) { t.addScaledVector(rt, -.95); p.addScaledVector(rt, -.95); } else { t.y -= .5; } C.p.copy(p); C.t.copy(t); cam.position.copy(p); cam.fov = 40; cam.lookAt(t); cam.updateProjectionMatrix(); };
  const begin = () => { voice.start(); playing = true; document.body.classList.add('play'); gang.mode = 'hungry'; cats.forEach(c => { c.goal = c.home.clone(); c.face = W.approach; }); S.cut = true; $('c').focus({ preventScroll: true }); }; go.disabled = false; go.textContent = 'Începe'; voice.preload?.(); go.onclick = begin;
  let last = performance.now(), slow = 0, n = 0; function loop(now) { if (window.__hold) return; if (now - last < (document.hasFocus() ? 12.5 : 30)) { requestAnimationFrame(loop); return; }   // about 60 pictures a second, 30 when another window is in front
    const raw = (now - last) / 1000, dt = clamp(raw, 0, .05); last = now; if (!paused) sim(dt); if (playing) frame(paused ? .016 : dt); else { shadows(); title(); const c = man.root.position; sun.target.position.copy(c); sun.position.copy(c).addScaledVector(sunDir, 70); R.render(scene, cam); }
    if (raw < .4 && document.hasFocus() && ++n > 30) { slow = lerp(slow, raw, .04); if (slow > .036 && (R.getPixelRatio() > .62 || (!lite && !small))) { if (!lite && !small) lighter(); pr = Math.max(.6, R.getPixelRatio() * .82); size(); slow = .016; n = 0; if (pr < 1.1) cats.forEach(c => c.fur.geometry.instanceCount = 7); } } requestAnimationFrame(loop); }
  requestAnimationFrame(loop); document.addEventListener('visibilitychange', () => { if (!paused) voice.pause(document.hidden); });
  for (const e of ['pointerup', 'touchend', 'keydown']) addEventListener(e, () => { if (!paused && playing) voice.wake(); }, { passive: true });
  // test hook: step the simulation without waiting for real time
  window.__game = { S, C, man, cats, gang, voice, W, O, R, cam, scene, begin, setCam, jump, run(sec, until, dt = 1 / 30) { let t = 0; while (t < sec) { sim(dt); if (playing) camera(dt); t += dt; if (until && until()) break; } return +t.toFixed(1); }, draw() { if (playing) frame(.001); else { title(); R.render(scene, cam); } }, title };
}
