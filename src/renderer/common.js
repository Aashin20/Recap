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
    this.text = text
    this.font = `${weight} ${size}px "Recap Render"`
    context.save()
    context.font = this.font
    const m = context.measureText(text)
    context.restore()
    // Match the padded text mask of the original renderer: center its ink box.
    const width = Math.ceil(m.actualBoundingBoxLeft + m.actualBoundingBoxRight) + 16
    const height = Math.ceil(m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) + 16
    const left = x ?? Math.floor((W - width) / 2)
    const top = Math.floor((H - height) / 2)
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
