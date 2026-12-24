// Booking sketch: own calendar, no native pickers, nothing leaves the page.
const $ = s => document.querySelector(s)
const NIGHTS = [4, 5, 6], TIMES = ['21:00', '22:00', '23:00', '00:00']
const month = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' }), long = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
const words = ['', 'one light', 'two lights', 'three lights', 'four lights', 'five lights', 'six lights']
// share of the moon's face that is lit, from the mean length of a lunation
const moon = d => { const age = (d.getTime() / 864e5 - 10962.76) % 29.530588853; return (1 - Math.cos(2 * Math.PI * age / 29.530588853)) / 2 }

export function visit() {
  const today = new Date(); today.setHours(0, 0, 0, 0)
  const first = new Date(today.getFullYear(), today.getMonth(), 1)
  let view = new Date(first), n = 2, time = '22:00', day = new Date(today)
  do day.setDate(day.getDate() + 1); while (!NIGHTS.includes(day.getDay()))
  view = new Date(day.getFullYear(), day.getMonth(), 1)
  const same = (a, b) => a.getTime() === b.getTime(), span = () => (view.getFullYear() - first.getFullYear()) * 12 + view.getMonth() - first.getMonth()
  const note = $('#note'), noteText = note.textContent
  function grid(focus) {
    $('#cal-title').textContent = month.format(view)
    const lead = (view.getDay() + 6) % 7, len = new Date(view.getFullYear(), view.getMonth() + 1, 0).getDate()
    const g = $('#grid'); g.replaceChildren(...['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(t => Object.assign(document.createElement('abbr'), { textContent: t })))
    for (let i = 1; i <= len; i++) {
      const d = new Date(view.getFullYear(), view.getMonth(), i), b = document.createElement('button')
      b.type = 'button'; b.className = 'day'; b.textContent = i; b.disabled = d <= today || !NIGHTS.includes(d.getDay()); if (i === 1) b.style.gridColumnStart = lead + 1
      b.setAttribute('aria-label', long.format(d) + (b.disabled ? ', closed' : '')); b.setAttribute('aria-pressed', same(d, day))
      b.onclick = () => { day = d; g.querySelectorAll('[aria-pressed=true]').forEach(x => x.setAttribute('aria-pressed', false)); b.setAttribute('aria-pressed', true); sum() }
      g.append(b)
    }
    $('#prev').disabled = span() <= 0; $('#next').disabled = span() >= 5
  }
  function sum() {
    const m = Math.round(moon(new Date(day.getTime() + 22 * 36e5)) * 100)
    $('#sum').textContent = `${long.format(day)}, ${time === '00:00' ? 'midnight' : time}, ${words[n]}. The moon will be about ${m}% lit, and the hall not at all.`
    $('#n').textContent = n; $('#less').disabled = n <= 1; $('#more').disabled = n >= 6; note.textContent = noteText; note.classList.remove('said')
  }
  $('#prev').onclick = () => { view = new Date(view.getFullYear(), view.getMonth() - 1, 1); grid() }
  $('#next').onclick = () => { view = new Date(view.getFullYear(), view.getMonth() + 1, 1); grid() }
  $('#grid').onkeydown = e => {
    const k = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1 }[e.key]; if (!k) return
    const all = [...$('#grid').querySelectorAll('.day:not(:disabled)')], i = all.indexOf(document.activeElement), to = all[i + k * (e.key.length > 9 || e.key === 'ArrowUp' ? 1 : 1)]
    e.preventDefault(); to?.focus()
  }
  $('#less').onclick = () => { n--; sum() }; $('#more').onclick = () => { n++; sum() }
  $('#times').append(...TIMES.map(t => { const l = document.createElement('label'); l.innerHTML = `<input type="radio" name="time" value="${t}"${t === time ? ' checked' : ''}><span>${t}</span>`; l.firstChild.onchange = () => { time = t; sum() }; return l }))
  $('#plan').onsubmit = e => { e.preventDefault(); note.setAttribute('role', 'status'); note.textContent = 'Nothing was sent, and no night is held. Tallow is a portfolio concept, so the visit ends here.'; note.classList.add('said') }
  grid(); sum()
}
