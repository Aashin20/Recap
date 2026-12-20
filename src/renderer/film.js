// Landscape edits measured from the supplied WhatsApp clips, rendered in the browser.
// Each template lives in its own file under ./templates and is listed below.
import { AudioBufferSource, BufferTarget, CanvasSource, Mp4OutputFormat, Output, canEncodeVideo, getFirstEncodableAudioCodec } from 'mediabunny'
import { loadFont } from './common.js'
import { FPS, InvalidMedia, SIZES, surface } from './media.js'
import beatSync from './templates/beat-sync.js'
import collage from './templates/collage.js'
import zoom from './templates/zoom.js'
import zoomStepped from './templates/zoom-stepped.js'
import binge from './templates/binge.js'

export { InvalidMedia }
// The first template is the default.
export const TEMPLATES = [collage, zoom, zoomStepped, beatSync, binge]
export const MAX_FILES = 15
const BITRATE = 32_000_000
const AUDIO_BITRATE = 192_000

const find = id => TEMPLATES.find(t => t.id === id)

export const minFiles = id => find(id).minFiles ?? 8

// Orientations a template can render; the first is its default.
export const orientations = id => find(id).orientations ?? ['landscape']
export { SIZES }

export function frameCount(count, id, track) {
  return find(id).frameCount(count, track)
}

// Renders the film and returns it as an MP4 blob.
// report(text) receives progress messages; signal can abort the render.
// track ({ buffer, duration, beats }) is the soundtrack for templates with audio.
// orientation ('landscape' or 'portrait') must be one the template supports.
export async function render(files, year, id, { report = () => {}, signal, track, orientation } = {}) {
  const template = find(id)
  if (!template) throw new InvalidMedia('Choose a valid template.')
  orientation ??= orientations(id)[0]
  if (!orientations(id).includes(orientation)) throw new InvalidMedia('This template cannot render that format.')
  const [W, H] = SIZES[orientation]
  const least = template.minFiles ?? 8
  if (files.length < least || files.length > MAX_FILES) throw new InvalidMedia(`Choose ${least} to ${MAX_FILES} photos or videos.`)
  if (template.audio && !track) throw new InvalidMedia('Choose a song or video for the soundtrack.')
  // Templates with built-in sound (e.g. an intro clip) supply their own soundtrack.
  const sound = template.audio ? track : await template.soundtrack?.()
  if (typeof VideoEncoder === 'undefined' || typeof OffscreenCanvas === 'undefined'
      || !(await canEncodeVideo('avc', { width: W, height: H, bitrate: BITRATE }))) {
    throw new InvalidMedia('This browser cannot encode H.264 video. Use a current version of Chrome, Edge or Safari.')
  }
  await loadFont()

  const main = surface(W, H)
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() })
  const video = new CanvasSource(main.canvas, { codec: 'avc', bitrate: BITRATE, keyFrameInterval: 2 })
  output.addVideoTrack(video, { frameRate: FPS })
  let audio = null
  if (sound) {
    const options = { numberOfChannels: sound.buffer.numberOfChannels, sampleRate: sound.buffer.sampleRate, bitrate: AUDIO_BITRATE }
    const codec = await getFirstEncodableAudioCodec(['aac', 'opus'], options)
    if (!codec) throw new InvalidMedia('This browser cannot encode audio. Use a current version of Chrome, Edge or Safari.')
    audio = new AudioBufferSource({ codec, bitrate: AUDIO_BITRATE })
    output.addAudioTrack(audio)
  }
  await output.start()
  // Audio is added one second ahead of the video so both tracks stay interleaved.
  let queued = 0
  const feed = async until => {
    while (audio && queued < Math.min(until, sound.duration)) {
      const end = Math.min(sound.duration, queued + 1)
      await audio.add(slice(sound.buffer, queued, end))
      queued = end
    }
  }

  const total = template.frameCount(files.length)
  const timeline = template.draw(main.context, files, year, report, track)
  let frame = 0
  try {
    for await (const hold of timeline) {
      for (let i = 0; i < hold; i++) {
        if (signal?.aborted) throw new DOMException('Render cancelled', 'AbortError')
        if (frame % FPS === 0) await feed(frame / FPS + 1)
        await video.add(frame / FPS, 1 / FPS)
        frame++
      }
      report(`Creating your recap… ${Math.round(frame / total * 100)}%`)
    }
    await feed(Infinity)
    report('Finishing your film…')
    await output.finalize()
  } catch (error) {
    await output.cancel()
    throw error
  }
  return new Blob([output.target.buffer], { type: 'video/mp4' })
}

// Copies [from, to) seconds of an AudioBuffer into a new one.
function slice(buffer, from, to) {
  const rate = buffer.sampleRate
  const start = Math.round(from * rate)
  const end = Math.min(buffer.length, Math.round(to * rate))
  const part = new AudioBuffer({ length: Math.max(1, end - start), sampleRate: rate, numberOfChannels: buffer.numberOfChannels })
  for (let c = 0; c < buffer.numberOfChannels; c++) part.copyToChannel(buffer.getChannelData(c).subarray(start, end), c)
  return part
}
