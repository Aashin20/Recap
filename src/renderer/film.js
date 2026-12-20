// Landscape edits measured from the supplied WhatsApp clips, rendered in the browser.
import { BufferTarget, CanvasSource, Mp4OutputFormat, Output, canEncodeVideo } from 'mediabunny'
import fontUrl from './assets/DMSans.ttf?url'
import { FPS, HEIGHT as H, InvalidMedia, Source, WIDTH as W, surface } from './media.js'

export { InvalidMedia }
export const TEMPLATES = ['collage', 'zoom', 'zoom_stepped']
export const MAX_FILES = 15
const COLLAGE_FRAMES = 474
const ZOOM_FRAMES = 397
const BITRATE = 20_000_000

// Centers and widths in the active picture, ordered to balance smaller sets.
// The last value controls how fast the tile travels out from the title.
const TILES = [
  [.196, .164, .158, 1.43], [.897, .176, .158, 1.37],
  [.141, .536, .186, 1.48], [.898, .544, .153, 1.51],
  [.285, .789, .194, 1.57], [.877, .844, .181, 1.32],
  [.456, .150, .156, 1.43], [.494, .916, .137, 1.64],
  [.222, .347, .134, 1.66], [.731, .462, .128, 1.69],
  [.710, .775, .116, 1.44], [.349, .316, .120, 1.45],
  [.590, .311, .113, 1.50], [.797, .251, .121, 1.40],
]
// Final inset centers for the successive pullbacks in the second reference.
const ANCHORS = [[.247, .355], [.885, .49], [.236, .775], [.875, .246],
  [.287, .36], [.913, .71], [.25, .36], [.883, .51]]
const STARTS = [-.046, .81, 1.71, 2.60, 3.425, 4.30, 5.17, 6.015]
// The 60 fps recording holds six poses per pullback. Preserve the short
// opening and final holds, inserting complete cycles for additional uploads.
const POSE_WIDTHS = [.81, .49, .333, .247, .204, .20]
const POSE_HOLDS = [10, 8, 8, 10, 8, 8]
const EXTRA_FRAMES = POSE_HOLDS.reduce((a, b) => a + b)

export function zoomLength(count, stepped) {
  const extra = stepped ? count - 9 : Math.max(0, count - 9)
  return ZOOM_FRAMES + extra * EXTRA_FRAMES
}

export function frameCount(count, template) {
  return template === 'collage' ? COLLAGE_FRAMES : zoomLength(count, template === 'zoom_stepped')
}

let fontReady
function loadFont() {
  fontReady ??= new FontFace('Recap Render', `url(${fontUrl})`, { weight: '100 1000' }).load()
    .then(face => { document.fonts.add(face) })
  return fontReady
}

class Caption {
  constructor(context, text, size, weight, x = null) {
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

// Place a hard-edged moving 16:9 window, clipping at the canvas edges.
function inset(context, image, cx, cy, width) {
  const w = Math.max(1, Math.round(width * W))
  const h = Math.max(1, Math.round(width * H))
  context.drawImage(image, Math.round(cx * W - w / 2), Math.round(cy * H - h / 2), w, h)
}

async function open(files, seconds, thumbnail, report) {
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

async function* collage(context, files, report) {
  const sources = await open(files, COLLAGE_FRAMES / FPS, i => i > 0, report)
  try {
    const title = new Caption(context, 'what a year!', 92, 665)
    for (let f = 0; f < COLLAGE_FRAMES; f++) {
      const sec = f / FPS
      const t = f / (COLLAGE_FRAMES - 1)
      context.drawImage(await sources[0].read(sec), 0, 0, W, H)
      context.fillStyle = 'rgba(0, 0, 0, .38)'
      context.fillRect(0, 0, W, H)
      for (const [i, [cx, cy, width, endScale]] of TILES.slice(0, sources.length - 1).entries()) {
        const scale = 1 + (endScale - 1) * t
        const x = .5 + (cx - .5) * scale
        const y = .5 + (cy - .5) * scale
        inset(context, await sources[i + 1].read(sec), x, y, width * scale)
      }
      title.draw(context)
      yield 1
    }
  } finally {
    sources.forEach(source => source.close())
  }
}

function* zoomPoses(begin, end, start, stepped) {
  if (stepped) {
    for (const [i, width] of POSE_WIDTHS.entries()) {
      if (begin >= end) break
      const hold = begin === 0 ? 4 : POSE_HOLDS[i]
      yield [begin / FPS, width, Math.min(hold, end - begin)]
      begin += hold
    }
  } else {
    for (let f = begin; f < end; f++) {
      const sec = f / FPS
      const progress = Math.min(1, Math.max(0, (sec - start) / .83))
      yield [sec, .20 + .80 * (1 - progress) ** 4.6, 1]
    }
  }
}

async function* nestedZoom(context, files, year, stepped, report) {
  const sources = await open(files, 2.2, () => false, report)
  try {
    let starts = STARTS.slice(0, sources.length - 1)
    if (stepped) {
      starts = [0, ...Array.from({ length: files.length - 2 }, (_, i) => (46 + EXTRA_FRAMES * i) / FPS)]
    } else if (files.length === 8) {
      starts = starts.map(s => s * 1.14)
    } else {
      for (let i = 1; i < files.length - 8; i++) starts.push(STARTS.at(-1) + i * EXTRA_FRAMES / FPS)
    }
    const length = zoomLength(files.length, stepped)
    const title = new Caption(context, String(year), 64, 400, Math.round(W * .034))
    const outgoing = surface(W, H)
    const previous = surface(384, 216)
    let hasPrevious = false
    // Each pullback is a camera move over the incoming shot. The outgoing
    // window keeps playing and carries its own already-composited inset.
    for (const [k, start] of starts.entries()) {
      const begin = Math.max(0, Math.round(start * FPS))
      const end = k + 1 < starts.length ? Math.round(starts[k + 1] * FPS) : length
      const [ax, ay] = ANCHORS[k % ANCHORS.length]
      let drawn = false
      for (const [sec, width, hold] of zoomPoses(begin, end, start, stepped)) {
        const zoom = width / .20
        const cx = .5 + (ax - .5) * (1 - width) / .8
        const cy = .5 + (ay - .5) * (1 - width) / .8
        // Register the new image to its final inset position throughout the zoom.
        const dx = Math.max(1 - zoom, Math.min(0, cx - ax * zoom))
        const dy = Math.max(1 - zoom, Math.min(0, cy - ay * zoom))
        context.drawImage(await sources[k + 1].read(sec - start), dx * W, dy * H, zoom * W, zoom * H)
        outgoing.context.drawImage(await sources[k].read(sec - (k ? starts[k - 1] : 0)), 0, 0, W, H)
        if (hasPrevious) inset(outgoing.context, previous.canvas, ...ANCHORS[(k - 1) % ANCHORS.length], .2)
        inset(context, outgoing.canvas, cx, cy, width)
        title.draw(context)
        drawn = true
        yield hold
      }
      if (drawn) {
        previous.context.drawImage(outgoing.canvas, 0, 0, 384, 216)
        hasPrevious = true
      }
    }
  } finally {
    sources.forEach(source => source.close())
  }
}

// Renders the film and returns it as an MP4 blob.
// report(text) receives progress messages; signal can abort the render.
export async function render(files, year, template, { report = () => {}, signal } = {}) {
  if (!TEMPLATES.includes(template)) throw new InvalidMedia('Choose a valid template.')
  if (files.length < 8 || files.length > MAX_FILES) throw new InvalidMedia(`Choose 8 to ${MAX_FILES} photos or videos.`)
  if (typeof VideoEncoder === 'undefined' || typeof OffscreenCanvas === 'undefined'
      || !(await canEncodeVideo('avc', { width: W, height: H, bitrate: BITRATE }))) {
    throw new InvalidMedia('This browser cannot encode H.264 video. Use a current version of Chrome, Edge or Safari.')
  }
  await loadFont()

  const main = surface(W, H)
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() })
  const video = new CanvasSource(main.canvas, { codec: 'avc', bitrate: BITRATE, keyFrameInterval: 2 })
  output.addVideoTrack(video, { frameRate: FPS })
  await output.start()

  const total = frameCount(files.length, template)
  const timeline = template === 'collage'
    ? collage(main.context, files, report)
    : nestedZoom(main.context, files, year, template === 'zoom_stepped', report)
  let frame = 0
  try {
    for await (const hold of timeline) {
      for (let i = 0; i < hold; i++) {
        if (signal?.aborted) throw new DOMException('Render cancelled', 'AbortError')
        await video.add(frame / FPS, 1 / FPS)
        frame++
      }
      report(`Creating your recap… ${Math.round(frame / total * 100)}%`)
    }
    report('Finishing your film…')
    await output.finalize()
  } catch (error) {
    await output.cancel()
    throw error
  }
  return new Blob([output.target.buffer], { type: 'video/mp4' })
}
