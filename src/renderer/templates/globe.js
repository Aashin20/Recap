// "Fall dump" — an oval globe of photo tiles pops in on a dark background; every file fills a tile.
import { Caption, inset, open } from '../common.js'
import { FPS } from '../media.js'

const FRAMES = 720
const W = 1080
const H = 1920

const BG = '#05090c'
const RX = 620                 // globe half-width on screen (px); wider than half the frame (540) so the sides reach the edges
const RY = 760                 // globe half-height (px)
const PLANE_RX = 760           // half-width of the flat grid wrapped onto the globe (px)
const PLANE_RY = 900           // half-height of the flat grid (px)
const BULGE = 1.25             // how far around the sphere the grid wraps (radians)
const TILE_W = 300             // flat tile width (px), 16:9
const STEP_X = 322             // flat grid spacing
const STEP_Y = 192
const COLS = 7                 // cells computed either side of centre
const ROWS = 5
const BUILD_END = .62          // portion of the timeline used to pop tiles in
const POP = .07                // how long a single tile takes to pop in
const TILE_K = .93             // tile size multiplier; lower = wider dark gutters between photos
const RIM_FADE = .045          // tiles fade out only over the last bit of the radius, so the edges stay full

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const easeOutBack = x => 1 + 2.70158 * Math.pow(x - 1, 3) + 1.70158 * Math.pow(x - 1, 2)
const hash = (a, b) => {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453
  return s - Math.floor(s)
}

// Fixed grid cells (stable identity), ranked by a mix of distance from centre and noise.
function buildCells(count) {
  const cells = []
  for (let iy = -ROWS; iy <= ROWS; iy++) {
    for (let ix = -COLS; ix <= COLS; ix++) {
      const px = ix * STEP_X
      const py = iy * STEP_Y
      const r = Math.hypot(px / PLANE_RX, py / PLANE_RY)
      if (r > 1.45) continue
      cells.push({
        ix, iy, px, py,
        src: (((ix * 5 + iy * 3) % count) + count) % count,
        key: r * .55 + hash(ix, iy) * .45,
      })
    }
  }
  const order = [...cells].sort((a, b) => a.key - b.key)
  order.forEach((c, i) => { c.delay = (i / order.length) * (BUILD_END - POP) })
  return cells
}

export default {
  id: 'globe',
  label: 'Globe',
  hint: 'Every file fills a tile on a rotating oval globe of photos.',
  width: W,
  height: H,

  frameCount() {
    return FRAMES
  },

  async* draw(context, files, year, report) {
    const sources = await open(files, FRAMES / FPS, () => true, report)
    try {
      const cells = buildCells(sources.length)
      const title = new Caption(context, 'my 2026', 110, 610, null, W, H)
      const sinM = Math.sin(BULGE)

      for (let f = 0; f < FRAMES; f++) {
        const sec = f / FPS
        const t = f / (FRAMES - 1)

        context.fillStyle = BG
        context.fillRect(0, 0, W, H)

        // read each source once per frame, reuse for every tile that shares it
        const images = []
        for (let i = 0; i < sources.length; i++) images.push(await sources[i].read(sec))

        const zoom = .9 + .1 * clamp(t / .7)          // slow zoom into the globe
        const drift = -t * STEP_X * 1.2               // grid slides sideways = globe spins
        const driftY = t * STEP_Y * .4

        for (const c of cells) {
          const p = clamp((t - c.delay) / POP)
          if (p <= 0) continue

          const px = c.px + drift
          const py = c.py + driftY
          const nx = px / PLANE_RX
          const ny = py / PLANE_RY
          const r = Math.hypot(nx, ny)
          if (r > 1) continue

          const phi = r * BULGE
          const k = Math.sin(phi) / sinM                // 0..1 distance from centre on screen
          const dirX = r ? nx / r : 0
          const dirY = r ? ny / r : 0
          const sx = W / 2 + dirX * k * RX * zoom
          const sy = H / 2 + dirY * k * RY * zoom

          // tangential and radial squeeze -> tiles shrink toward the rim
          const tang = phi ? (BULGE * Math.sin(phi)) / (sinM * phi) : BULGE / sinM
          const radial = BULGE * Math.cos(phi) / sinM
          const lens = Math.sqrt(Math.max(.02, tang * radial))

          const pop = easeOutBack(p)
          const width = (TILE_W * TILE_K * zoom * lens * pop) / W
          if (width <= 0) continue
          const height = (TILE_W * TILE_K * zoom * lens * pop * 9 / 16) / H

          context.save()
          context.globalAlpha = clamp(p * 3) * clamp((1 - r) / RIM_FADE)
          inset(context, images[c.src], sx / W, sy / H, width, height, W, H)
          context.restore()
        }

        // lighter dark rim (elliptical) pushed outward so the sides aren't darkened like an edge
        context.save()
        context.translate(W / 2, H / 2)
        context.scale(RX / RY, 1)
        const grad = context.createRadialGradient(0, 0, RY * zoom * .9, 0, 0, RY * zoom * 1.12)
        grad.addColorStop(0, 'rgba(5, 9, 12, 0)')
        grad.addColorStop(1, BG)
        context.fillStyle = grad
        context.fillRect(-W * 2, -H * 2, W * 4, H * 4)
        context.restore()

        title.draw(context)
        yield 1
      }
    } finally {
      sources.forEach(source => source.close())
    }
  },
}