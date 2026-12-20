// Helpers shared by every template: the title font, captions, insets and file opening.
import fontUrl from './assets/DMSans.ttf?url'
import { SIZES, Source } from './media.js'

let fontReady
export function loadFont() {
  fontReady ??= new FontFace('Recap Render', `url(${fontUrl})`, { weight: '100 1000' }).load()
    .then(face => { document.fonts.add(face) })
  return fontReady
}

export class Caption {
  constructor(context, text, size, weight, x = null) {
    const { width: W, height: H } = context.canvas
  constructor(context, text, size, weight, x = null, canvasWidth = W, canvasHeight = H) {
    this.text = text
    this.font = `${weight} ${size}px "Recap Render"`
    context.save()
    context.font = this.font
    const m = context.measureText(text)
    context.restore()
    // Match the padded text mask of the original renderer: center its ink box.
    const width = Math.ceil(m.actualBoundingBoxLeft + m.actualBoundingBoxRight) + 16
    const height = Math.ceil(m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) + 16
    const left = x ?? Math.floor((canvasWidth - width) / 2)
    const top = Math.floor((canvasHeight - height) / 2)
    this.x = left + 8 + m.actualBoundingBoxLeft
    this.y = top + 8 + m.actualBoundingBoxAscent
  }

  draw(context) {
    context.save()
    context.font = this.font
    context.fillStyle = '#fff'
    context.shadowColor = 'rgba(0, 0, 0, .54)'
    context.shadowBlur = 6
    context.fillText(this.text, this.x, this.y)
    context.restore()
  }
}

// Place a hard-edged moving window shaped like the canvas, clipping at its edges.
export function inset(context, image, cx, cy, width) {
  const { width: W, height: H } = context.canvas
  const w = Math.max(1, Math.round(width * W))
  const h = Math.max(1, Math.round(width * H))
  context.drawImage(image, Math.round(cx * W - w / 2), Math.round(cy * H - h / 2), w, h)
// Place a hard-edged moving 16:9 window, clipping at the canvas edges.
export function inset(context, image, cx, cy, width, height = null, canvasWidth = W, canvasHeight = H) {
  const w = Math.max(1, Math.round(width * canvasWidth))
  const h = Math.max(1, Math.round((height ?? width) * canvasHeight))
  context.drawImage(
    image,
    Math.round(cx * canvasWidth - w / 2),
    Math.round(cy * canvasHeight - h / 2),
    w,
    h,
  )
}

export async function open(files, seconds, thumbnail, report, size = SIZES.landscape) {
  const sources = []
  try {
    for (const [i, file] of files.entries()) {
      report(`Reading files… ${i + 1}/${files.length}`)
      sources.push(await Source.open(file, i + 1, seconds, thumbnail(i), size))
    }
    return sources
  } catch (error) {
    sources.forEach(source => source.close())
    throw error
  }
}

// `count` start times on every Nth beat (track.every) of a soundtrack, at least `gap` seconds apart.
// Past the song's last beat they continue at the same spacing.
export function onBeats(track, count, gap = .3) {
  const every = Math.max(1, track.every ?? 1)
  const starts = []
  for (const [i, t] of track.beats.entries()) {
    if (starts.length === count) break
    if (i % every === 0 && t - (starts.at(-1) ?? -Infinity) >= gap) starts.push(t)
  }
  const step = Math.max(gap, every * (track.tempo ? 60 / track.tempo : .5))
  while (starts.length < count) starts.push((starts.at(-1) ?? 0) + step)
  return starts
}
