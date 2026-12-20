// Soundtrack loading and beat detection for the beat sync template. Runs fully in the browser:
// decode with Web Audio, then onset detection on the low end plus a tempo grid.
import { InvalidMedia } from './media.js'

export const MAX_SECONDS = 30
export const AUDIO = ['.mp3', '.m4a', '.aac', '.wav', '.ogg', '.oga', '.opus', '.flac', '.mp4', '.m4v', '.mov', '.webm']
const HOP = 512
const MIN_GAP = .25
const FALLBACK = .5

// Decodes the whole file. Video files give their audio track.
export async function decode(file) {
  const context = new AudioContext()
  try {
    return await context.decodeAudioData(await file.arrayBuffer())
  } catch (error) {
    throw new InvalidMedia('Could not read the audio in this file. Choose another song or video.', { cause: error })
  } finally {
    context.close()
  }
}

// Cuts up to MAX_SECONDS from `start` seconds and finds its beats.
export function prepare(decoded, start = 0) {
  const rate = decoded.sampleRate
  const from = Math.max(0, Math.min(Math.floor(start * rate), decoded.length - rate))
  const length = Math.min(decoded.length - from, MAX_SECONDS * rate)
  if (length < rate) throw new InvalidMedia('Choose a song that is at least one second long.')
  const buffer = new AudioBuffer({ length, sampleRate: rate, numberOfChannels: Math.min(2, decoded.numberOfChannels) })
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    buffer.copyToChannel(decoded.getChannelData(c).subarray(from, from + length), c)
  }
  const duration = length / rate
  const { beats, tempo } = detect(buffer)
  return { buffer, duration, beats, tempo }
}

// Onset strength per hop: rise in log energy of the low-passed signal (kick and bass),
// mixed with a little full-band rise so tracks without much low end still register.
function envelope(buffer) {
  const rate = buffer.sampleRate
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, c) => buffer.getChannelData(c))
  const frames = Math.floor(buffer.length / HOP)
  const strength = new Float32Array(frames)
  const alpha = 1 - Math.exp(-2 * Math.PI * 150 / rate)
  let low = 0, lastLow = 0, lastFull = 0
  for (let f = 0, i = 0; f < frames; f++) {
    let lowEnergy = 0, fullEnergy = 0
    for (let end = i + HOP; i < end; i++) {
      let sample = 0
      for (const data of channels) sample += data[i]
      sample /= channels.length
      low += alpha * (sample - low)
      lowEnergy += low * low
      fullEnergy += sample * sample
    }
    const l = Math.log1p(lowEnergy * 1000), a = Math.log1p(fullEnergy * 1000)
    strength[f] = Math.max(0, l - lastLow) + .3 * Math.max(0, a - lastFull)
    lastLow = l
    lastFull = a
  }
  return strength
}

// Peaks above a moving mean + deviation threshold, at least MIN_GAP apart.
function onsets(strength, hop) {
  const radius = Math.round(.5 / hop)
  const peaks = []
  for (let f = 1; f < strength.length - 1; f++) {
    const value = strength[f]
    if (value <= strength[f - 1] || value < strength[f + 1]) continue
    let sum = 0, squares = 0, n = 0
    for (let j = Math.max(0, f - radius); j < Math.min(strength.length, f + radius); j++) {
      sum += strength[j]
      squares += strength[j] ** 2
      n++
    }
    const mean = sum / n
    const deviation = Math.sqrt(Math.max(0, squares / n - mean * mean))
    if (value < mean + 1.2 * deviation || value < 1e-3) continue
    const time = f * hop
    if (peaks.length && time - peaks.at(-1).time < MIN_GAP) {
      if (value > peaks.at(-1).value) peaks[peaks.length - 1] = { time, value }
    } else {
      peaks.push({ time, value })
    }
  }
  return peaks
}

// Beat period from the envelope's autocorrelation, 70–180 BPM, gently favouring ~120.
function period(strength, hop) {
  let best = 0, bestLag = 0
  for (let lag = Math.round(60 / 180 / hop); lag <= Math.round(60 / 70 / hop); lag++) {
    let sum = 0
    for (let f = lag; f < strength.length; f++) sum += strength[f] * strength[f - lag]
    const bpm = 60 / (lag * hop)
    const score = sum / (strength.length - lag) * Math.exp(-.5 * Math.log2(bpm / 120) ** 2)
    if (score > best) { best = score; bestLag = lag }
  }
  return bestLag * hop
}

export function detect(buffer) {
  const hop = HOP / buffer.sampleRate
  const duration = buffer.length / buffer.sampleRate
  const strength = envelope(buffer)
  const peaks = onsets(strength, hop)
  const fixed = () => ({ beats: grid(FALLBACK, 0, duration), tempo: 0 })
  if (peaks.length < 4) return fixed()
  const step = period(strength, hop)
  if (!step) return fixed()
  // Phase: the grid offset that lands on the most onset strength.
  let phase = 0, best = -1
  for (let offset = 0; offset < step; offset += hop) {
    let sum = 0
    for (let t = offset; t < duration; t += step) sum += strength[Math.round(t / hop)] ?? 0
    if (sum > best) { best = sum; phase = offset }
  }
  // Snap each grid beat to a detected onset within 70 ms so cuts land on the hit.
  const beats = grid(step, phase, duration).map(t => {
    const near = peaks.find(p => Math.abs(p.time - t) < .07)
    return near ? near.time : t
  })
  return { beats, tempo: Math.round(60 / step) }
}

function grid(step, phase, duration) {
  const beats = []
  for (let t = phase; t < duration - .05; t += step) if (t > .05) beats.push(t)
  return beats
}
