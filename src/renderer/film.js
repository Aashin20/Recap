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
import globe from './templates/globe.js'

export { InvalidMedia }
// The first template is the default.
export const TEMPLATES = [collage, zoom, zoomStepped, beatSync, binge, globe]
export const MAX_FILES = 15
const BITRATE = 32_000_000
const AUDIO_BITRATE = 192_000

const find = id => TEMPLATES.find(t => t.id === id)

export const minFiles = id => find(id).minFiles ?? 8

// Orientations a template can render; the first is its default.
export const orientations = id => find(id).orientations ?? ['landscape']
export { SIZES }

// Templates with `audio: true` need a soundtrack; with `audio: 'optional'` one can be added
// to time the film to its beats. Templates with `speed: true` can be slowed down.
export const needsSong = id => find(id).audio === true
export const takesSong = id => !!find(id).audio
export const adjustsSpeed = id => !!find(id).speed

export function frameCount(count, id, track, speed = 1) {
  return find(id).frameCount(count, track, speed)
function outputSize(template) {
  return {
    width: template.width ?? W,
    height: template.height ?? H,
  }
}

export function frameCount(count, id, track) {
  return find(id).frameCount(count, track)
}

// Renders the film and returns it as an MP4 blob.
// report(text) receives progress messages; signal can abort the render.
// track ({ buffer, duration, beats }) is the soundtrack for templates with audio.
// orientation ('landscape' or 'portrait') must be one the template supports.
// speed (at most 1) slows down templates that allow it.
export async function render(files, year, id, { report = () => {}, signal, track, orientation, speed = 1 } = {}) {
  const template = find(id)
  if (!template) throw new InvalidMedia('Choose a valid template.')
  orientation ??= orientations(id)[0]
  if (!orientations(id).includes(orientation)) throw new InvalidMedia('This template cannot render that format.')
  const [W, H] = SIZES[orientation]
  const least = template.minFiles ?? 8
  if (files.length < least || files.length > MAX_FILES) throw new InvalidMedia(`Choose ${least} to ${MAX_FILES} photos or videos.`)
  if (template.audio === true && !track) throw new InvalidMedia('Choose a song or video for the soundtrack.')
  // Templates with built-in sound (e.g. an intro clip) supply their own soundtrack.
  if (!template.audio) track = undefined
  if (!template.speed) speed = 1
  const sound = template.audio ? track : await template.soundtrack?.()
  if (template.audio && !track) throw new InvalidMedia('Choose a song or video for the soundtrack.')
  const { width, height } = outputSize(template)
  if (typeof VideoEncoder === 'undefined' || typeof OffscreenCanvas === 'undefined'
      || !(await canEncodeVideo('avc', { width, height, bitrate: BITRATE }))) {
    throw new InvalidMedia('This browser cannot encode H.264 video. Use a current version of Chrome, Edge or Safari.')
  }
  await loadFont()

  const main = surface(width, height)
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
  const total = template.frameCount(files.length, track, speed)
  // The sound stops with the film, fading out if the film ends first.
  const stop = sound ? Math.min(sound.duration, total / FPS) : 0
  const fade = stop < sound?.duration - .01 ? Math.min(.5, stop) : 0
  // Audio is added one second ahead of the video so both tracks stay interleaved.
  let queued = 0
  const feed = async until => {
    while (audio && queued < Math.min(until, stop)) {
      const end = Math.min(stop, queued + 1)
      await audio.add(slice(sound.buffer, queued, end, stop - fade, stop))
      queued = end
    }
  }

  const timeline = template.draw(main.context, files, year, report, track, speed)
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

// Copies [from, to) seconds of an AudioBuffer into a new one, fading out linearly
// between fadeFrom and fadeTo seconds when they are apart.
function slice(buffer, from, to, fadeFrom = Infinity, fadeTo = Infinity) {
  const rate = buffer.sampleRate
  const start = Math.round(from * rate)
  const end = Math.min(buffer.length, Math.round(to * rate))
  const part = new AudioBuffer({ length: Math.max(1, end - start), sampleRate: rate, numberOfChannels: buffer.numberOfChannels })
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const data = buffer.getChannelData(c).slice(start, end)
    if (fadeTo > fadeFrom) {
      for (let i = Math.max(0, Math.round(fadeFrom * rate) - start); i < data.length; i++) {
        data[i] *= Math.max(0, (fadeTo - (start + i) / rate) / (fadeTo - fadeFrom))
      }
    }
    part.copyToChannel(data, c)
  }
  return part
}
