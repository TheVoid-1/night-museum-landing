import './style.css'
import { visit } from './visit.js'
const $ = s => document.querySelector(s), root = document.documentElement
const reduced = matchMedia('(prefers-reduced-motion:reduce)').matches, q = new URLSearchParams(location.search)
visit()

const stops = [...document.querySelectorAll('.stop')], lits = [...document.querySelectorAll('.lit')].map(el => ({ el, on: false }))
const io = new IntersectionObserver(es => es.forEach(e => { lits.find(l => l.el === e.target).on = e.isIntersecting })); lits.forEach(l => io.observe(l.el))
const ease = x => { x = Math.min(1, Math.max(0, (x - .16) / .68)); return x * x * (3 - 2 * x) }
let marks = []
function measure() { // the scroll position at which each room is centred
  const vh = innerHeight, max = root.scrollHeight - vh
  marks = stops.map((s, i) => { const r = s.getBoundingClientRect(), t = r.top + scrollY; return i === 0 ? 0 : i === stops.length - 1 ? max : matchMedia('(max-aspect-ratio:85/100)').matches ? t + r.height - vh * 1.02 : t + r.height / 2 - vh / 2 })
}
const spot = i => stops[i].id === 'visit' ? stops[i].firstElementChild.getBoundingClientRect().top + scrollY - Math.max(76, (innerHeight - stops[i].firstElementChild.offsetHeight) / 2) : marks[i]
addEventListener('click', e => { // links lead to the point where a room is centred
  const a = e.target.closest?.('a[href^="#"]'); if (!a) return
  const i = stops.findIndex(s => '#' + s.id === a.hash); if (i < 0) return
  e.preventDefault(); measure(); scrollTo({ top: spot(i), behavior: reduced ? 'auto' : 'smooth' }); history.replaceState(null, '', a.hash)
  const f = stops[i].querySelector('h1,h2,h3'); f.tabIndex = -1; f.focus({ preventScroll: true })
})
function where() { const y = scrollY; let i = 0; while (i < marks.length - 2 && y > marks[i + 1]) i++; const k = (y - marks[i]) / Math.max(1, marks[i + 1] - marks[i]); return i + ease(k) }
const lightText = (x, y) => { for (const l of lits) if (l.on) { const r = l.el.getBoundingClientRect(); l.el.style.setProperty('--x', (x - r.left).toFixed(1) + 'px'); l.el.style.setProperty('--y', (y - r.top).toFixed(1) + 'px') } }

function flat() {
  root.classList.add('flat'); stops.forEach(s => s.style.setProperty('--pic', `url(${new URL(`stills/${s.id}${innerWidth / innerHeight < .85 ? '-tall' : ''}.webp`, document.baseURI)})`))
  addEventListener('pointermove', e => lightText(e.clientX, e.clientY)); lightText(innerWidth * .4, innerHeight * .3)
}

async function boot() {
  measure(); if (q.has('flat')) return flat()
  let hall
  try { const { createHall } = await import('./hall.js'); hall = await createHall($('#hall'), { reduced }); await hall.ready } catch (e) { console.warn('Showing stills instead of 3D:', e?.message); return flat() }
  window.__hall = hall
  const names = [...document.querySelectorAll('.works li')].map(li => [li, li.firstElementChild.hash.slice(1)])
  hall.onframe = s => { lightText(hall.lit.x, hall.lit.y); if (Math.abs(s?.p - 8) < .5) for (const [li, id] of names) li.style.setProperty('--at', hall.project(id).toFixed(1) + 'px') }
  const place = () => { hall.setProgress(where()); hall.feed(); lightText(hall.lit.x, hall.lit.y) }
  measure(); if (location.hash) { const i = stops.findIndex(s => '#' + s.id === location.hash); if (i > 0) scrollTo({ top: spot(i), behavior: 'instant' }) }
  addEventListener('scroll', place, { passive: true })
  let w = innerWidth, h = innerHeight
  addEventListener('resize', () => { measure(); if (innerWidth !== w || Math.abs(innerHeight - h) > 140) { w = innerWidth; h = innerHeight; hall.resize() } place() })
  new ResizeObserver(() => { measure() }).observe(document.body); document.fonts?.ready.then(measure)
  const hold = (x, y) => hall.setHand(x / $('#hall').clientWidth * 2 - 1, 1 - y / $('#hall').clientHeight * 2)
  addEventListener('pointermove', e => { if (e.pointerType !== 'touch') hold(e.clientX, e.clientY) }, { passive: true })
  // fingers: the light follows the touch, even while the page scrolls, and rests again in the next room
  const touch = e => { const t = e.touches[0]; if (t && !e.target.closest('form')) hold(t.clientX, t.clientY - 46) }
  addEventListener('touchstart', touch, { passive: true }); addEventListener('touchmove', touch, { passive: true })
  let room = 0; if (matchMedia('(hover:none)').matches) addEventListener('scroll', () => { const r = Math.round(where()); if (r !== room) { room = r; hall.release() } }, { passive: true })
  // keys
  const lamp = $('.lamp'); lamp.onfocus = () => lamp.classList.add('on'); lamp.onblur = () => lamp.classList.remove('on')
  lamp.onkeydown = e => { const m = { ArrowLeft: [-.12, 0], ArrowRight: [.12, 0], ArrowUp: [0, .14], ArrowDown: [0, -.14] }[e.key]; if (m) { e.preventDefault(); hall.nudge(...m) } if (e.key === 'Escape') lamp.blur() }
  $('#hall').addEventListener('webglcontextlost', e => { e.preventDefault(); root.classList.remove('live'); flat() })
  hall.jump(where()); hall.feed(); hall.start(); requestAnimationFrame(() => root.classList.add('live'))
  if (q.get('fps') === '1') {
    const box = $('#fps'), g = hall.renderer.getContext(), x = g.getExtension('WEBGL_debug_renderer_info'), name = g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER); box.hidden = false
    setInterval(() => { const c = hall.renderer.domElement, s = hall.stats; box.textContent = `frame   ${s.moving ? s.ms.toFixed(1) + ' ms' : 'at rest, nothing drawn'}\nrender  ${c.width} x ${c.height}, scale ${hall.scale.toFixed(2)} (fixed)\nshadow  quality ${4 - hall.tier} of 4\ndrawn   ${(hall.renderer.info.render.triangles / 1e6).toFixed(2)}M triangles\ngpu     ${name}` }, 300)
  }
}
boot()
