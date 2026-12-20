// Netflix — a streaming-service style recap: the intro clip from src/assets, a profile
// picker, a hero title page and a playback screen cycling through the remaining shots.
import { open } from '../common.js'
import { FPS, HEIGHT as H, Source, WIDTH as W } from '../media.js'
import introUrl from '../../assets/netflix_intro.mp4?url'
import { decode } from '../beats.js'

let introBlob
async function introFile() {
  introBlob ??= await (await fetch(introUrl)).blob()
  return new File([introBlob], 'netflix_intro.mp4', { type: 'video/mp4' })
}

const FONT = '"Recap Render"'
const RED = '#f03a47'
const MARK = 'NETFLIX'
const NAMES = ['Highlights', 'Friends', 'Adventures', 'Favorites']
// Scene lengths in frames.
// The intro clip is 4.0 s long.
const INTRO_SECONDS = 4
const INTRO = Math.round(INTRO_SECONDS * FPS)
const PROFILES = Math.round(4.8 * FPS)
const HERO = Math.round(3.0 * FPS)
const SHOT = Math.round(1.2 * FPS)
const END = Math.round(.6 * FPS)
// Files 0–3 are profiles, file 4 is the hero, the rest play back.
const FIRST_SHOT = 5

function length(count) {
  return INTRO + PROFILES + HERO + Math.max(1, count - FIRST_SHOT) * SHOT + END
}

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const span = (t, a, b) => clamp((t - a) / (b - a))
const outCubic = x => 1 - (1 - x) ** 3
const inOutCubic = x => x < .5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2
const mix = (a, b, x) => a + (b - a) * x



// Draw a 16:9 frame cropped to fill the rectangle, optionally zoomed about its center.
function cover(context, image, x, y, w, h, zoom = 1) {
  const scale = Math.max(w / image.width, h / image.height) * zoom
  const sw = w / scale
  const sh = h / scale
  context.drawImage(image, (image.width - sw) / 2, (image.height - sh) / 2, sw, sh, x, y, w, h)
}

function text(context, value, x, y, size, weight = 700, color = '#fff', align = 'left', style = '') {
  context.font = `${style} ${weight} ${size}px ${FONT}`
  context.fillStyle = color
  context.textAlign = align
  context.textBaseline = 'alphabetic'
  context.fillText(value, x, y)
  return context.measureText(value).width
}

function cursor(context, x, y, press = 0) {
  const s = 1.5 * (1 - .15 * press)
  context.save()
  context.translate(x, y)
  context.scale(s, s)
  context.beginPath()
  for (const [px, py] of [[0, 0], [0, 34], [9, 26], [15, 40], [21, 37], [15, 24], [27, 24]]) context.lineTo(px, py)
  context.closePath()
  context.shadowColor = 'rgba(0,0,0,.5)'
  context.shadowBlur = 8
  context.fillStyle = '#fff'
  context.fill()
  context.shadowBlur = 0
  context.lineWidth = 2
  context.strokeStyle = '#000'
  context.stroke()
  context.restore()
}


function black(context, alpha = 1) {
  if (alpha <= 0) return
  context.save()
  context.globalAlpha = Math.min(1, alpha)
  context.fillStyle = '#000'
  context.fillRect(0, 0, W, H)
  context.restore()
}


async function profiles(context, s, sources, year) {
  black(context)
  const size = 250
  const gap = 80
  const left = (W - 4 * size - 3 * gap) / 2
  const pick = 1
  const leave = inOutCubic(span(s, 2.25, 2.85))
  const fade = 1 - span(s, 2.2, 2.6)
  const hover = span(s, 1.45, 1.7)
  context.save()
  context.globalAlpha = span(s, .1, .6) * fade
  text(context, 'Who’s tuning in?', W / 2, H * .3, 64, 700, '#fff', 'center')
  context.globalAlpha = span(s, .5, 1) * fade
  context.strokeStyle = 'rgba(255,255,255,.6)'
  context.lineWidth = 2
  context.strokeRect(W / 2 - 150, H * .8 - 42, 300, 62)
  text(context, `ALL OF ${year}`, W / 2, H * .8, 26, 600, 'rgba(255,255,255,.8)', 'center')
  context.restore()

  for (let i = 0; i < 4; i++) {
    const appear = outCubic(span(s, .2 + i * .1, .7 + i * .1))
    const image = await sources[i].read(s)
    let x = left + i * (size + gap)
    let y = H * .5 - size / 2 + (1 - appear) * 30
    let w = size * (i === pick ? 1 + .06 * hover : 1)
    let alpha = appear * (i === pick ? 1 : fade * (1 - .45 * hover))
    if (i === pick) {
      x = mix(x - (w - size) / 2, W / 2 - 160, leave)
      y = mix(y - (w - size) / 2, H * .42 - 160, leave)
      w = mix(w, 320, leave)
    }
    if (alpha <= 0) continue
    context.save()
    context.globalAlpha = alpha
    context.beginPath()
    context.roundRect(x, y, w, w, 18)
    context.clip()
    cover(context, image, x, y, w, w)
    context.restore()
    if (i === pick && hover > 0 && leave < 1) {
      context.save()
      context.globalAlpha = hover * (1 - leave)
      context.strokeStyle = '#fff'
      context.lineWidth = 6
      context.beginPath()
      context.roundRect(x - 3, y - 3, w + 6, w + 6, 20)
      context.stroke()
      context.restore()
    }
    context.save()
    context.globalAlpha = alpha * fade
    text(context, NAMES[i], left + i * (size + gap) + size / 2, H * .5 + size / 2 + 55, 30, 500,
      i === pick && hover ? '#fff' : 'rgba(255,255,255,.7)', 'center')
    context.restore()
  }

  // Loading spinner under the chosen profile.
  const spin = span(s, 2.8, 3.1) * (1 - span(s, 4.5, 4.8))
  if (spin > 0) {
    context.save()
    context.globalAlpha = spin
    context.strokeStyle = RED
    context.lineWidth = 7
    context.lineCap = 'round'
    const a = s * 7
    context.beginPath()
    context.arc(W / 2, H * .42 + 230, 34, a, a + Math.PI * 1.4)
    context.stroke()
    context.restore()
  }
  black(context, span(s, 4.45, 4.8))

  // Cursor glides to the second profile and clicks it.
  const move = inOutCubic(span(s, .6, 1.6))
  const tx = left + pick * (size + gap) + size * .62
  const ty = H * .5 + size * .1
  const show = span(s, .5, .8) * (1 - span(s, 2.3, 2.6))
  if (show > 0) {
    context.save()
    context.globalAlpha = show
    cursor(context, mix(W * .78, tx, move), mix(H * .9, ty, move), Math.sin(Math.PI * span(s, 1.95, 2.2)))
    context.restore()
  }
}

async function hero(context, s, sources, year) {
  const image = await sources[4].read(s)
  cover(context, image, 0, 0, W, H, mix(1.1, 1.03, s / 3))
  const shade = (x0, y0, x1, y1, stops) => {
    const g = context.createLinearGradient(x0, y0, x1, y1)
    for (const [at, a] of stops) g.addColorStop(at, `rgba(0,0,0,${a})`)
    context.fillStyle = g
    context.fillRect(0, 0, W, H)
  }
  shade(0, 0, W * .7, 0, [[0, .88], [.55, .45], [1, 0]])
  shade(0, 0, 0, H * .22, [[0, .75], [1, 0]])
  shade(0, H, 0, H * .6, [[0, .9], [1, 0]])

  // Top navigation.
  context.save()
  context.globalAlpha = span(s, .2, .6)
  context.font = `900 52px ${FONT}`
  context.fillStyle = RED
  context.textAlign = 'left'
  context.fillText(MARK, 80, 98)
  let x = 80 + context.measureText(MARK).width + 70
  for (const [i, item] of ['Home', 'Shows', 'Movies', 'Trending', 'Saved'].entries()) {
    x += text(context, item, x, 94, 26, i ? 400 : 700, i ? 'rgba(255,255,255,.8)' : '#fff') + 40
  }
  context.beginPath()
  context.roundRect(W - 128, 54, 52, 52, 8)
  context.clip()
  cover(context, await sources[1].read(s + 4.8), W - 128, 54, 52, 52)
  context.restore()

  // Badge, title, details and description slide in.
  const enter = outCubic(span(s, .3, 1))
  context.save()
  context.globalAlpha = enter
  context.translate((1 - enter) * -50, 0)
  context.fillStyle = RED
  context.fillRect(110, 330, 44, 44)
  text(context, MARK[0], 132, 366, 34, 900, '#fff', 'center')
  text(context, 'S E R I E S', 172, 363, 24, 600, 'rgba(255,255,255,.75)')
  context.shadowColor = 'rgba(0,0,0,.5)'
  context.shadowBlur = 20
  text(context, `${year} RECAP`, 104, 530, 168, 900, '#fff', 'left', 'italic')
  context.shadowBlur = 0
  let mx = 110 + text(context, `${year}  •  Recap Memory`, 110, 600, 28, 500, 'rgba(255,255,255,.85)') + 24
  text(context, 'Season 1', mx, 600, 28, 700, '#fff')
  mx += context.measureText('Season 1').width + 24
  context.strokeStyle = 'rgba(255,255,255,.7)'
  context.lineWidth = 2
  context.strokeRect(mx, 574, 50, 34)
  text(context, 'HD', mx + 25, 600, 22, 700, 'rgba(255,255,255,.85)', 'center')
  text(context, 'A season of long drives, late nights and the people who made it count.', 110, 652, 26, 400, 'rgba(255,255,255,.8)')
  text(context, 'Every episode is one of your favorite memories.', 110, 690, 26, 400, 'rgba(255,255,255,.8)')
  context.restore()

  // Buttons.
  const press = Math.sin(Math.PI * span(s, 2.25, 2.5))
  const lit = span(s, 2.25, 2.35)
  context.save()
  context.globalAlpha = span(s, .6, 1.1)
  context.fillStyle = lit ? '#ff3b3f' : RED
  context.beginPath()
  context.roundRect(110, 740, 200, 76, 10)
  context.fill()
  context.fillStyle = '#fff'
  context.beginPath()
  context.moveTo(150, 758)
  context.lineTo(150, 798)
  context.lineTo(182, 778)
  context.fill()
  text(context, 'Play', 200, 790, 32, 700)
  context.fillStyle = 'rgba(109,109,110,.7)'
  context.beginPath()
  context.roundRect(334, 740, 270, 76, 10)
  context.fill()
  context.strokeStyle = '#fff'
  context.lineWidth = 5
  context.lineCap = 'round'
  context.beginPath()
  context.moveTo(374, 756); context.lineTo(374, 790)
  context.moveTo(362, 778); context.lineTo(374, 790); context.lineTo(386, 778)
  context.moveTo(360, 800); context.lineTo(388, 800)
  context.stroke()
  text(context, 'Download', 404, 790, 32, 700)
  context.restore()

  const move = inOutCubic(span(s, 1.2, 2.1))
  const show = span(s, 1.1, 1.3) * (1 - span(s, 2.6, 2.8))
  if (show > 0) {
    context.save()
    context.globalAlpha = show
    cursor(context, mix(W * .55, 228, move), mix(H * .95, 788, move), press)
    context.restore()
  }
  black(context, 1 - span(s, 0, .4))
  black(context, span(s, 2.7, 3))
}

async function playback(context, s, sources, year, total) {
  const k = Math.min(sources.length - 1, FIRST_SHOT + Math.floor(s / (SHOT / FPS)))
  const local = s - (k - FIRST_SHOT) * SHOT / FPS
  cover(context, await sources[k].read(local), 0, 0, W, H, mix(1, 1.05, clamp(local / 2)))
  const g = context.createLinearGradient(0, H, 0, H * .7)
  g.addColorStop(0, 'rgba(0,0,0,.75)')
  g.addColorStop(1, 'rgba(0,0,0,0)')
  context.fillStyle = g
  context.fillRect(0, H * .7, W, H * .3)
  const t = context.createLinearGradient(0, 0, 0, H * .2)
  t.addColorStop(0, 'rgba(0,0,0,.55)')
  t.addColorStop(1, 'rgba(0,0,0,0)')
  context.fillStyle = t
  context.fillRect(0, 0, W, H * .2)

  context.save()
  context.globalAlpha = .95
  context.fillStyle = RED
  context.fillRect(70, 58, 8, 44)
  text(context, `${year} RECAP`, 94, 94, 34, 800)
  // Progress bar.
  const progress = clamp(s / total)
  const bx = 70
  const bw = W - 140
  const by = H - 128
  context.fillStyle = 'rgba(255,255,255,.3)'
  context.fillRect(bx, by - 3, bw, 6)
  context.fillStyle = RED
  context.fillRect(bx, by - 3, bw * progress, 6)
  context.beginPath()
  context.arc(bx + bw * progress, by, 12, 0, Math.PI * 2)
  context.fill()
  // Control labels with simple glyphs.
  const labels = ['Episodes', 'Subtitles', 'Up Next']
  context.font = `600 26px ${FONT}`
  const widths = labels.map(l => context.measureText(l).width + 50)
  let x = (W - widths.reduce((a, b) => a + b, 0) - 2 * 70) / 2
  context.strokeStyle = '#fff'
  context.fillStyle = '#fff'
  context.lineWidth = 3
  for (const [i, label] of labels.entries()) {
    const y = H - 58
    if (i === 0) { context.strokeRect(x, y - 22, 28, 22); context.strokeRect(x + 5, y - 28, 28, 22) }
    if (i === 1) { context.strokeRect(x, y - 26, 34, 26); context.fillRect(x + 6, y - 10, 22, 3) }
    if (i === 2) {
      context.beginPath(); context.moveTo(x, y - 26); context.lineTo(x, y); context.lineTo(x + 20, y - 13); context.fill()
      context.fillRect(x + 24, y - 26, 4, 26)
    }
    text(context, label, x + 50, y, 26, 600)
    x += widths[i] + 70
  }
  context.restore()
}

export default {
  id: 'binge',
  label: 'Netflix — Streaming intro',
  hint: 'Opens with the Netflix intro, then a profile pick and title page, then your shots play like an episode.',

  frameCount: length,

  // The intro clip's own sound plays over its first seconds; the rest is silent.
  async soundtrack() {
    const buffer = await decode(await introFile())
    return { buffer, duration: buffer.duration }
  },

  async* draw(context, files, year, report) {
    const sources = await open(files, 3.2, i => i < 4, report)
    let clip
    try {
      clip = await Source.open(await introFile(), 0, INTRO_SECONDS)
      const shots = Math.max(1, sources.length - FIRST_SHOT)
      const play = (shots * SHOT + END) / FPS
      const total = length(files.length)
      for (let f = 0; f < total; f++) {
        if (f < INTRO) context.drawImage(await clip.read(f / FPS), 0, 0, W, H)
        else if (f < INTRO + PROFILES) await profiles(context, (f - INTRO) / FPS, sources, year)
        else if (f < INTRO + PROFILES + HERO) await hero(context, (f - INTRO - PROFILES) / FPS, sources, year)
        else {
          const s = (f - INTRO - PROFILES - HERO) / FPS
          await playback(context, s, sources, year, play)
          black(context, span(s, play - END / FPS, play))
        }
        yield 1
      }
    } finally {
      clip?.close()
      sources.forEach(source => source.close())
    }
  },
}
