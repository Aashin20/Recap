// Helpers shared by every template: the title font, captions, insets and file opening.
import fontUrl from './assets/DMSans.ttf?url'
import { HEIGHT as H, Source, WIDTH as W } from './media.js'

let fontReady
export function loadFont() {
  fontReady ??= new FontFace('Recap Render', `url(${fontUrl})`, { weight: '100 1000' }).load()
    .then(face => { document.fonts.add(face) })
  return fontReady
}

export class Caption {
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

export async function open(files, seconds, thumbnail, report) {
  const sources = []
  try {
    for (const [i, file] of files.entries()) {
      report(`Reading files… ${i + 1}/${files.length}`)
      sources.push(await Source.open(file, i + 1, seconds, thumbnail(i)))
    }
    return sources
  } catch (error) {
    sources.forEach(source => source.close())
    throw error
  }
}
