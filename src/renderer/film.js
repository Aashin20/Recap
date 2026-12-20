// Landscape edits measured from the supplied WhatsApp clips, rendered in the browser.
// Each template lives in its own file under ./templates and is listed below.
import { BufferTarget, CanvasSource, Mp4OutputFormat, Output, canEncodeVideo } from 'mediabunny'
import { loadFont } from './common.js'
import { FPS, HEIGHT as H, InvalidMedia, WIDTH as W, surface } from './media.js'
import collage from './templates/collage.js'
import zoom from './templates/zoom.js'
import zoomStepped from './templates/zoom-stepped.js'
import binge from './templates/binge.js'

export { InvalidMedia }
// The first template is the default.
export const TEMPLATES = [collage, zoom, zoomStepped, binge]
export const MAX_FILES = 15
const BITRATE = 32_000_000

const find = id => TEMPLATES.find(t => t.id === id)

export function frameCount(count, id) {
  return find(id).frameCount(count)
}

// Renders the film and returns it as an MP4 blob.
// report(text) receives progress messages; signal can abort the render.
export async function render(files, year, id, { report = () => {}, signal } = {}) {
  const template = find(id)
  if (!template) throw new InvalidMedia('Choose a valid template.')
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

  const total = template.frameCount(files.length)
  const timeline = template.draw(main.context, files, year, report)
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
