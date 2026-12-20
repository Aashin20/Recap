// Center-crop each file to the film's frame (16:9 by default). Video frames are decoded on demand at 30 fps.
import { ALL_FORMATS, BlobSource, Input, VideoSampleSink } from 'mediabunny'
import Pica from 'pica'

export const FPS = 60
export const WIDTH = 1920
export const HEIGHT = 1080
// Frame size for each orientation a template can render.
export const SIZES = { landscape: [WIDTH, HEIGHT], portrait: [HEIGHT, WIDTH] }
export const PHOTOS = ['.jpg', '.jpeg', '.png', '.webp']
export const VIDEOS = ['.mp4', '.mov', '.webm', '.m4v']

export class InvalidMedia extends Error {}

export const extension = name => name.slice(name.lastIndexOf('.')).toLowerCase()

export function surface(width, height) {
  const canvas = new OffscreenCanvas(width, height)
  const context = canvas.getContext('2d', { alpha: false })
  context.imageSmoothingQuality = 'high'
  return { canvas, context }
}

let resizer
// Center-crop to the target size, then resample with Lanczos3 like the original Pillow renderer.
// Canvas drawImage scaling is noticeably softer.
async function photo(file, width, height) {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  let crop
  try {
    if (bitmap.width * bitmap.height > 50_000_000) throw new InvalidMedia('photo too large')
    const scale = Math.max(width / bitmap.width, height / bitmap.height)
    const sw = Math.min(bitmap.width, Math.round(width / scale))
    const sh = Math.min(bitmap.height, Math.round(height / scale))
    crop = await createImageBitmap(bitmap, (bitmap.width - sw) >> 1, (bitmap.height - sh) >> 1, sw, sh)
    const { canvas, context } = surface(width, height)
    if (resizer !== false) {
      try {
        resizer ??= new Pica()
        await resizer.resize(crop, canvas, { filter: 'lanczos3' })
        return canvas
      } catch (error) {
        // Pica rejects browsers that add noise to canvas reads (Brave shields,
        // Firefox resistFingerprinting). Fall back to the browser's own resampler.
        console.warn('Pica unavailable, using built-in resize', error)
        resizer = false
      }
    }
    const scaled = await createImageBitmap(crop, { resizeWidth: width, resizeHeight: height, resizeQuality: 'high' })
    context.drawImage(scaled, 0, 0)
    scaled.close()
    return canvas
  } finally {
    bitmap.close()
    crop?.close()
  }
}

export class Source {
  // seconds: how much of a video is used before it loops.
  // size: the full-resolution [width, height] the file is cropped to.
  static async open(file, position, seconds, thumbnail = false, size = SIZES.landscape) {
    const source = new Source(position)
    const [width, height] = thumbnail ? [640, 360] : size
    try {
      const type = extension(file.name)
      if (PHOTOS.includes(type)) {
        source.frame = await photo(file, width, height)
      } else if (VIDEOS.includes(type)) {
        await source.video(file, width, height, seconds)
      } else {
        throw new InvalidMedia('unsupported')
      }
    } catch (error) {
      source.close()
      if (error?.message === 'photo too large') throw new InvalidMedia(`File ${position} is over 50 megapixels. Choose a smaller photo.`)
      throw new InvalidMedia(`Could not read file ${position}. Replace it and try again.`, { cause: error })
    }
    return source
  }

  constructor(position) {
    this.position = position
    this.frame = null
    this.sink = null
  }

  async video(file, width, height, seconds) {
    this.input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS })
    const track = await this.input.getPrimaryVideoTrack()
    if (!track || !(await track.canDecode())) throw new InvalidMedia('undecodable')
    this.first = await track.getFirstTimestamp()
    const length = Math.min((await track.computeDuration()) - this.first, seconds)
    this.count = Math.max(1, Math.round(length * 30))
    this.sink = new VideoSampleSink(track)
    const { canvas, context } = surface(width, height)
    this.frame = canvas
    this.context = context
    this.cached = -1
    await this.read(0)
  }

  async restart() {
    await this.samples?.return()
    this.next?.close()
    this.next = null
    this.samples = this.sink.samples(this.first)
    this.shown = -Infinity
  }

  // Returns the frame shown `seconds` into this file, looping short videos.
  async read(seconds) {
    if (!this.sink) return this.frame
    const index = Math.floor(Math.max(0, seconds) * 30 + 1e-6) % this.count
    if (index === this.cached) return this.frame
    const time = this.first + index / 30
    if (!this.samples || time < this.shown) await this.restart()
    let latest = null
    const showing = this.shown > -Infinity
    for (;;) {
      if (!this.next) {
        const step = await this.samples.next()
        if (step.done) break
        this.next = step.value
      }
      // Keep the frame on screen until the next one is due.
      if ((latest || showing) && this.next.timestamp > time + 1e-6) break
      latest?.close()
      latest = this.next
      this.next = null
    }
    if (latest) {
      this.context.fillRect(0, 0, this.frame.width, this.frame.height)
      latest.drawWithFit(this.context, { fit: 'cover' })
      this.shown = latest.timestamp
      latest.close()
    } else if (this.cached < 0) {
      throw new InvalidMedia('no frames')
    }
    this.cached = index
    return this.frame
  }

  close() {
    this.next?.close()
    this.samples?.return()
    this.input?.dispose?.()
  }
}
