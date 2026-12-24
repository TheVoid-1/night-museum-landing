import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { MeshoptDecoder } from 'meshoptimizer/decoder'
import * as G from './shaders.js'
import { WORKS, STOPS } from './stops.js'

const rad = Math.PI / 180, mix = (a, b, k) => a + (b - a) * k
const smooth = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x) }

export async function createHall(canvas, { reduced = false } = {}) {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance', stencil: false })
  if (!gl) throw new Error('no webgl2')
  const r = new T.WebGLRenderer({ canvas, context: gl, antialias: true })
  r.autoClear = false; r.setClearColor(0, 1); r.info.autoReset = false
  const phone = Math.min(screen.width, screen.height) < 600
  const coarse = matchMedia('(pointer:coarse)').matches
  const floatRT = !!gl.getExtension('EXT_color_buffer_float')

  // Quality steps change what a pixel costs, never how many pixels there are.
  const tiers = [
    { taps: 30, map: 2048, lod: phone || coarse ? 'md' : 'hi' },
    { taps: 16, map: 1536, lod: phone || coarse ? 'md' : 'hi' },
    { taps: 11,  map: 1024, lod: 'md' },
    { taps: 8,  map: 1024, lod: 'md' },
  ]
  let tier = phone ? 1 : 0
  const scene = new T.Scene(), casters = new T.Scene()
  const cam = new T.PerspectiveCamera(30, 1, .03, 60), scam = new T.PerspectiveCamera(110, 1, .02, 14)
  let rt = null
  function makeMap() {
    rt?.dispose(); rt?.depthTexture?.dispose()
    const n = tiers[tier].map, d = new T.DepthTexture(n, n, T.UnsignedIntType)
    d.compareFunction = T.LessEqualCompare; d.minFilter = d.magFilter = T.LinearFilter
    rt = new T.WebGLRenderTarget(n, n, { format: T.RedFormat, type: floatRT ? T.FloatType : T.HalfFloatType, minFilter: T.NearestFilter, magFilter: T.NearestFilter, depthTexture: d, generateMipmaps: false })
    U.uShadow.value = d; U.uDist.value = rt.texture; U.uTaps.value = tiers[tier].taps
  }
  const U = {
    uCam: { value: cam.position }, uLight: { value: new T.Vector3() }, uAim: { value: new T.Vector3() },
    uTint: { value: new T.Vector3(1.0, .87, .70) }, uPower: { value: 1 }, uCone0: { value: Math.cos(14 * rad) }, uCone1: { value: Math.cos(53 * rad) },
    uSize: { value: .012 }, uNear: { value: .02 }, uFill: { value: .0022 }, uShadowM: { value: new T.Matrix4() }, uShadowPx: { value: new T.Vector2() },
    uShadow: { value: null }, uDist: { value: null }, uTaps: { value: 16 },
  }
  makeMap()

  const loader = new T.TextureLoader()
  const tex = url => new Promise((ok, no) => loader.load(url, t => { t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = Math.min(8, r.capabilities.getMaxAnisotropy()); t.colorSpace = T.NoColorSpace; ok(t) }, undefined, no))
  const black = new T.DataTexture(new Uint8Array([127, 127, 40, 255]), 1, 1); black.needsUpdate = true
  const uStone = { value: null }, uFloor = { value: black }

  const raw = (vs, fs, u, o = {}) => new T.RawShaderMaterial({ glslVersion: T.GLSL3, vertexShader: vs, fragmentShader: fs, uniforms: u, ...o })
  const caster = u => raw('precision highp float;' + G.casterVert, G.casterFrag, { uLight: U.uLight, ...u }, { side: T.DoubleSide })

  // --- floor and plinths
  const floor = new T.Mesh(new T.PlaneGeometry(60, 40).rotateX(-Math.PI / 2), raw('precision highp float;' + G.blockVert, G.floorFrag, { ...U, uFloor, uMirror: { value: 0 } },
    { blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.SrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor, transparent: false }))
  floor.position.set(5, 0, 0); floor.renderOrder = 10; scene.add(floor)
  const list = []
  for (const [id, w] of Object.entries(WORKS)) {
    const g = new T.Group(); g.position.set(w.x, w.plinth[1], 0); g.rotation.y = w.rot * rad
    const box = new RoundedBoxGeometry(...w.plinth, 3, .006).translate(w.x, w.plinth[1] / 2, 0)
    const b = [0, 1].map(m => { const k = new T.Mesh(box, raw('precision highp float;' + G.blockVert, G.blockFrag, { ...U, uStone, uMirror: { value: m } }, { side: m ? T.BackSide : T.FrontSide })); k.renderOrder = m ? 1 : 6; k.frustumCulled = false; scene.add(k); return k })
    const bc = new T.Mesh(box, caster({ uPacked: { value: 0 }, uMin: { value: new T.Vector3() }, uScale: { value: 1 } })); bc.frustumCulled = false; casters.add(bc)
    list.push({ id, w, g, b, bc, lod: {}, want: null, busy: {}, mesh: null }); g.updateMatrixWorld()
  }
  const by = Object.fromEntries(list.map(i => [i.id, i]))

  // --- meshes: a light version first, the dense one when it arrives
  await MeshoptDecoder.ready
  try { MeshoptDecoder.useWorkers(Math.min(3, Math.max(1, (navigator.hardwareConcurrency || 4) - 2))) } catch {}
  async function fetchLod(it, lod) {
    if (it.lod[lod]) return it.lod[lod]
    return it.busy[lod] ??= (async () => {
      const buf = await (await fetch(`./models/${it.id}-${lod}.bin`)).arrayBuffer()
      const n = new DataView(buf).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)))
      let p = 4 + n; const part = k => { const a = new Uint8Array(buf, p, h.sizes[k]); p += h.sizes[k]; return a }
      const jobs = [MeshoptDecoder.decodeGltfBufferAsync(h.v, 8, part(0), 'ATTRIBUTES'), MeshoptDecoder.decodeGltfBufferAsync(h.v, 8, part(1), 'ATTRIBUTES')]
      if (h.color) jobs.push(MeshoptDecoder.decodeGltfBufferAsync(h.v, 4, part(2), 'ATTRIBUTES'))
      jobs.push(MeshoptDecoder.decodeGltfBufferAsync(h.i, 4, part(h.color ? 3 : 2), 'TRIANGLES'))
      const a = await Promise.all(jobs), i = a.pop(), geo = new T.BufferGeometry()
      geo.setAttribute('aPos', new T.BufferAttribute(new Uint16Array(a[0].buffer, a[0].byteOffset, h.v * 4), 4))
      geo.setAttribute('aNor', new T.BufferAttribute(new Int16Array(a[1].buffer, a[1].byteOffset, h.v * 4), 4))
      if (h.color) geo.setAttribute('aCol', new T.BufferAttribute(a[2], 4, true))
      geo.setIndex(new T.BufferAttribute(new Uint32Array(i.buffer, i.byteOffset, h.i), 1))
      geo.boundingSphere = new T.Sphere(new T.Vector3(0, .5, 0), 3)
      it.lod[lod] = { geo, h }; delete it.busy[lod]
      if (!it.mesh) build(it, it.lod[lod])
      pick(it); dirty = shadowDirty = true
      return it.lod[lod]
    })().catch(() => { it.failed = true; delete it.busy[lod]; kick() })
  }
  function build(it, { geo, h }) {
    const min = { value: new T.Vector3(...h.min) }, sc = { value: h.scale }
    const own = m => ({ ...U, uStone, uMin: min, uScale: sc, uMirror: { value: m }, uHasCol: { value: h.color ? 1 : 0 }, uTile: { value: it.w.tile }, uGrain: { value: it.w.grain } })
    it.min = min; it.sc = sc
    const mk = (m, side) => { const k = new T.Mesh(geo, raw('precision highp float;' + G.statueVert, G.statueFrag, own(m), { side })); k.frustumCulled = false; k.matrixAutoUpdate = false; k.matrixWorld.copy(it.g.matrixWorld); k.matrixWorldAutoUpdate = false; k.renderOrder = m ? 0 : 5; scene.add(k); return k }
    it.mesh = mk(0, T.FrontSide); it.mir = mk(1, T.BackSide)
    it.cast = new T.Mesh(geo, caster({ uPacked: { value: 1 }, uMin: { value: min.value.clone() }, uScale: { value: h.scale } }))
    it.cast.frustumCulled = false; it.cast.matrixAutoUpdate = it.cast.matrixWorldAutoUpdate = false; it.cast.matrixWorld.copy(it.g.matrixWorld); casters.add(it.cast)
  }
  const order = ['lo', 'md', 'hi']
  function pick(it) {
    if (!it.mesh) return
    let w = order.indexOf(it.want || 'lo'), l
    for (; w >= 0 && !(l = it.lod[order[w]]); w--);
    if (!l) l = it.lod[order.find(o => it.lod[o])]
    it.mesh.geometry = l.geo; it.min.value.set(...l.h.min); it.sc.value = l.h.scale; it.now = l.h.i / 3
    const s = it.lod.lo || l; it.mir.geometry = it.cast.geometry = s.geo
    const c = it.cast.material.uniforms; c.uMin.value.set(...s.h.min); c.uScale.value = s.h.scale
    // the mirrored copy shares quantisation uniforms only when it is the same mesh
    const m = it.mir.material.uniforms; m.uMin = { value: new T.Vector3(...s.h.min) }; m.uScale = { value: s.h.scale }; it.mir.material.uniformsNeedUpdate = true
  }

  // --- camera path
  let W = 1, H = 1, tall = false, scale = 1
  const A = {}, tgt = new T.Vector3(), at = new T.Vector3(), dir = new T.Vector3(), right = new T.Vector3(), up = new T.Vector3()
  function stop(i) {
    const s = STOPS[i], v = tall && s.tall ? { ...s, ...s.tall } : s, it = v.w && by[v.w]
    const asp = W / H, fit = tall ? Math.max(.82, Math.min(1.25, .5 / asp)) : Math.max(1, 1.55 / asp)
    return { glow: 1, ...v, x: v.t[0] + (it ? it.w.x : 0), y: v.t[1] + (it ? it.w.plinth[1] : 0), z: v.t[2], d: v.d * fit }
  }
  function sample(p) {
    p = Math.max(0, Math.min(STOPS.length - 1, p)); const i = Math.min(STOPS.length - 2, Math.floor(p)), k = reduced ? (p - i < .5 ? 0 : 1) : p - i
    const a = stop(i), b = stop(i + 1), same = a.w === b.w; let daz = b.az - a.az; if (!same) { daz = ((daz + 540) % 360) - 180 }
    for (const n of ['x', 'y', 'z', 'el', 'd', 'reach', 'glow']) A[n] = mix(a[n], b[n], k)
    A.az = a.az + daz * k; A.sx = mix(a.shift[0], b.shift[0], k); A.sy = mix(a.shift[1], b.shift[1], k)
    A.lx = mix(a.light[0], b.light[0], k); A.ly = mix(a.light[1], b.light[1], k)
    const mid = Math.sin(Math.PI * k); 
    // between two works: step back and look along the row, so one of them is always in sight
    if (!same && a.w && b.w && !reduced) { A.x = mix(a.x, b.x, smooth(.1, .9, k)); A.d += mid * (tall ? 3.4 : 2.7); A.reach += mid * 1.5; A.az += mid * ((tall ? -66 : -38) - A.az); A.sx *= 1 - mid; }
    A.dim = reduced ? smooth(0, .22, Math.abs((p - i) - .5)) : same ? 1 : 1 - .2 * mid
    A.i = Math.round(p); A.a = i; A.p = p; return A
  }

  // --- state
  const hand = { x: 0, y: 0, tx: 0, ty: 0, own: 0, ownT: 0 }
  let prog = 0, want = 0, power = 0, powerT = 1, dirty = true, shadowDirty = true, last = 0, drift = !reduced, driftT = 0, intro = 0, enabled = false
  const plane = new T.Plane(), ray = new T.Raycaster(), hit = new T.Vector3(), v2 = new T.Vector2()
  const api = {
    lit: { x: 0, y: 0 }, stats: { ms: 0, tier, frames: 0, moving: false },
    setProgress(p) { want = p; if (reduced) prog = p; kick() },
    jump(p) { want = prog = p; kick() },
    setHand(x, y) { hand.tx = x; hand.ty = y; hand.ownT = 1; drift = false; kick() },
    nudge(x, y) { if (!hand.ownT) { hand.tx = hand.x; hand.ty = hand.y } api.setHand(Math.max(-1, Math.min(1, hand.tx + x)), Math.max(-1, Math.min(1, hand.ty + y))) },
    release() { hand.ownT = 0; kick() },
    resize() {
      W = canvas.clientWidth; H = canvas.clientHeight; tall = W / H < .85; scale = Math.min(window.devicePixelRatio || 1, 3)
      r.setPixelRatio(scale); r.setSize(W, H, false); cam.aspect = W / H; dirty = shadowDirty = true; kick()
    },
    onframe: null, project(id) { const i = by[id]; hit.set(i.w.x, 0, 0).project(cam); return (hit.x + 1) / 2 * W }, get at() { return prog }, has(i) { const w = STOPS[i].w; return !w || !!by[w].mesh || !!by[w].failed }, get tier() { return tier }, get scale() { return scale }, renderer: r, hand,
    start() { enabled = true; kick() },
    // for stills and tests: settle everything at once
    settle(p, x, y) { drift = false; want = prog = p; const s = sample(p); hand.x = hand.tx = x ?? s.lx; hand.y = hand.ty = y ?? s.ly; hand.own = hand.ownT = 1; power = powerT = 1; intro = 9; dirty = shadowDirty = true; draw(); return { size: [canvas.width, canvas.height], tris: r.info.render.triangles } },
    land() { drift = false; prog = want; power = 1; place(); hand.x = hand.tx; hand.y = hand.ty; dirty = shadowDirty = true; draw() },
    full: (lod) => Promise.all(list.map(i => { i.want = lod; return fetchLod(i, lod).then(() => pick(i)) })),
    cost(n = 6, move = true) { const px = new Uint8Array(4); const t = performance.now(); for (let i = 0; i < n; i++) { shadowDirty = move; dirty = true; draw(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px) } return (performance.now() - t) / n },
    setTier(t) { tier = t; makeMap(); for (const i of list) if (i.want && i.want !== 'lo') { i.want = tiers[t].lod; pick(i) } dirty = shadowDirty = true; kick() },
  }

  function place() {
    const s = sample(prog)
    const a = s.az * rad, e = s.el * rad
    dir.set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)); tgt.set(s.x, s.y, s.z)
    cam.position.copy(tgt).addScaledVector(dir, s.d); cam.position.y = Math.max(.12, cam.position.y); cam.lookAt(tgt)
    cam.near = Math.max(.02, s.d * .08); cam.far = s.d * 3 + 16
    cam.clearViewOffset(); cam.updateProjectionMatrix()
    // move the work off centre without bending the perspective
    cam.projectionMatrix.elements[8] = -s.sx; cam.projectionMatrix.elements[9] = -s.sy; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); cam.updateMatrixWorld()
    right.setFromMatrixColumn(cam.matrixWorld, 0); up.setFromMatrixColumn(cam.matrixWorld, 1)

    // the hand: pointer on a plane through the work, held back by `reach`, a little above
    const restX = s.lx + (drift ? Math.sin(driftT * .42) * .16 : 0), restY = s.ly + (drift ? Math.sin(driftT * .31 + 1) * .10 : 0)
    if (!hand.ownT) { hand.tx = restX; hand.ty = restY }
    plane.setFromNormalAndCoplanarPoint(dir, tgt); ray.setFromCamera(v2.set(hand.x, hand.y), cam); ray.ray.intersectPlane(plane, hit) || hit.copy(tgt)
    const off = hit.distanceTo(tgt) / s.d, far = smooth(.10, .42, off)
    const L = U.uLight.value.copy(hit).addScaledVector(dir, s.reach * mix(1, .38, far)).addScaledVector(up, s.reach * .22)
    L.y = Math.max(L.y, .12)
    at.copy(hit).lerp(tgt, mix(.25, .8, far)); U.uAim.value.copy(at)
    U.uSize.value = s.reach * .034
    U.uPower.value = s.reach * s.reach * 6.6 * power * s.dim * s.glow
    return s
  }

  const db = new T.Vector2()
  function draw() {
    const s = place(); r.info.reset()
    const cur = STOPS[s.a].w, nxt = STOPS[s.a + 1]?.w, wide = !cur || !nxt
    for (const it of list) {
      const on = wide || it.id === cur || it.id === nxt || Math.abs(it.w.x - tgt.x) < s.d * 1.1
      if (it.mesh) { it.mesh.visible = it.mir.visible = on; it.cast.visible = U.uLight.value.distanceTo(it.g.position) < 6 }
    }
    if (shadowDirty) {
      scam.fov = 112; scam.near = Math.max(.012, s.reach * .06); scam.far = s.reach * 9 + 2; scam.aspect = 1; scam.updateProjectionMatrix()
      scam.position.copy(U.uLight.value); scam.up.set(0, 1, 0); dir.subVectors(at, scam.position).normalize(); if (Math.abs(dir.y) > .97) scam.up.set(0, 0, 1); scam.lookAt(at); scam.updateMatrixWorld()
      U.uShadowPx.value.set(1 / rt.width, Math.tan(scam.fov * .5 * rad))
      U.uShadowM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(scam.projectionMatrix).multiply(scam.matrixWorldInverse)
      r.setRenderTarget(rt); r.setClearColor(0xffffff, 1); gl.clearColor(100, 0, 0, 1); r.state.buffers.color.setClear(100, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); r.render(casters, scam); r.setRenderTarget(null); r.setClearColor(0, 1)
    }
    r.clear(); r.render(scene, cam)
    // where the light is on screen, for the lettering
    hit.copy(U.uLight.value).project(cam); api.lit.x = (hand.x + 1) / 2 * W; api.lit.y = (1 - hand.y) / 2 * H; api.lit.p = power * s.dim
    dirty = shadowDirty = false; api.stats.frames++; api.onframe?.(s)
  }

  // progressive loading, nearest first
  function feed() {
    const c = STOPS[Math.round(want)]?.w, n = STOPS[Math.min(STOPS.length - 1, Math.round(want) + 1)]?.w, best = tiers[tier].lod
    for (const it of list) { const k = it.id === c || it.id === n ? best : (it.want || 'lo'); if (it.want !== k) { it.want = k; pick(it) } if (it.id === c) it.mesh ? fetchLod(it, k) : fetchLod(it, 'lo').then(() => fetchLod(it, k)) }
    const later = window.requestIdleCallback || (f => setTimeout(f, 300))
    if (n && n !== c) later(() => by[c]?.lod[best] && fetchLod(by[n], best))
  }
  let looping = false, slow = 0, quick = 0, ema = 16
  function kick() { if (!looping && enabled) { looping = true; last = 0; requestAnimationFrame(loop) } }
  function loop(t) {
    const raw = last ? t - last : 16; last = t; const dt = Math.min(.05, raw / 1000)
    const k = 1 - Math.exp(-dt * 5.2), kh = 1 - Math.exp(-dt * 11)
    const before = [prog, hand.x, hand.y, power, U.uAim.value.x]
    prog += (want - prog) * (reduced ? 1 : k); if (Math.abs(want - prog) < .0002) prog = want
    hand.x += (hand.tx - hand.x) * (hand.ownT ? kh : k * .7); hand.y += (hand.ty - hand.y) * (hand.ownT ? kh : k * .7)
    intro += dt; power += (powerT - power) * (1 - Math.exp(-dt * 1.7)); if (powerT - power < .001) power = powerT
    if (drift) driftT += dt
    const moving = drift || Math.abs(prog - before[0]) + Math.abs(hand.x - before[1]) + Math.abs(hand.y - before[2]) + Math.abs(power - before[3]) > .00012
    if (moving || dirty) {
      shadowDirty = true; draw()
      // frames too slow: make each pixel cheaper. Resolution is never touched.
      if (raw < 400) { ema += (raw - ema) * .08; api.stats.ms = ema; if (ema > 27 && api.stats.frames > 40) { if (++slow > 45 && tier < 3) { slow = 0; ema = 16; api.setTier(tier + 1) } } else slow = 0 }
    }
    api.stats.moving = moving; api.stats.tier = tier
    if (moving || dirty) requestAnimationFrame(loop); else { looping = false; api.onframe?.(A) }
  }
  const ready = (async () => {
    uStone.value = await tex(phone ? './tex/marble-1k.webp' : './tex/marble.webp')
    await fetchLod(by.zenobia, 'lo')
    for (const m of [by.zenobia.mesh]) m.visible = true
    if (r.compileAsync) { place(); await r.compileAsync(scene, cam) }
    tex('./tex/floor.webp').then(t => { uFloor.value = t; dirty = true; kick() })
    fetchLod(by.waterston, 'lo').then(() => { fetchLod(by.arrow, 'lo'); fetchLod(by.tecumseh, 'lo'); fetchLod(by.zenobia, tiers[tier].lod) })
  })()
  api.ready = ready; api.feed = feed; api.STOPS = STOPS
  api.resize(); prog = 0; const s0 = sample(0); hand.x = hand.tx = s0.lx + (reduced ? 0 : (tall ? -.5 : .5)); hand.y = hand.ty = s0.ly - (reduced ? 0 : .5)
  return api
}
