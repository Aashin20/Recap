// Nested zoom (smooth) — each shot shrinks continuously into the next, year fixed on the left.
import { Caption, inset, onBeats, open } from '../common.js'
import { FPS, surface } from '../media.js'

const FRAMES = 397
// Final inset centers for the successive pullbacks in the reference.
const ANCHORS = [[.247, .355], [.885, .49], [.236, .775], [.875, .246],
  [.287, .36], [.913, .71], [.25, .36], [.883, .51]]
const STARTS = [-.046, .81, 1.71, 2.60, 3.425, 4.30, 5.17, 6.015]
// Each file beyond nine adds one pullback of this many frames.
const EXTRA_FRAMES = 52
// Seconds one pullback takes at normal speed.
const PULL = .83

// Pullback start times, pullback length (seconds) and film length (frames).
// speed below 1 slows the zooms down. With a soundtrack each pullback starts on a beat.
function plan(count, track, speed = 1) {
  const slow = 1 / speed
  const pull = PULL * slow
  if (track) {
    const beats = onBeats(track, count)
    const starts = beats.slice(0, -1)
    const end = Math.max(beats.at(-1), starts.at(-1) + pull + .3)
    return { starts, pull, total: Math.round(end * FPS) }
  }
  let starts = STARTS.slice(0, count - 1)
  if (count === 8) {
    starts = starts.map(s => s * 1.14)
  } else {
    for (let i = 1; i < count - 8; i++) starts.push(STARTS.at(-1) + i * EXTRA_FRAMES / FPS)
  }
  const total = FRAMES + Math.max(0, count - 9) * EXTRA_FRAMES
  return { starts: starts.map(s => s * slow), pull, total: Math.round(total * slow) }
}

function* poses(begin, end, start, pull) {
  for (let f = begin; f < end; f++) {
    const sec = f / FPS
    const progress = Math.min(1, Math.max(0, (sec - start) / pull))
    yield [sec, .20 + .80 * (1 - progress) ** 4.6, 1]
  }
}

export default {
  id: 'zoom',
  label: 'Year — Nested zoom (smooth)',
  hint: 'Each shot shrinks smoothly into the next. Add a song to start each zoom on the beat.',
  orientations: ['landscape', 'portrait'],
  audio: 'optional',
  speed: true,

  frameCount: (count, track, speed) => plan(count, track, speed).total,

  async* draw(context, files, year, report, track, speed) {
    // The anchors are fractions of the frame, so the same layout works in 16:9 and 9:16.
    const { width: W, height: H } = context.canvas
    const { starts, pull, total } = plan(files.length, track, speed)
    // Each file is on screen from the pullback that reveals it until the one after it ends.
    const times = [0, ...starts, total / FPS]
    const seconds = Math.max(2.2, ...files.map((_, k) => (times[k + 2] ?? times.at(-1)) - times[k]))
    const sources = await open(files, seconds, () => false, report, [W, H])
    try {
      const title = new Caption(context, String(year), 64, 400, Math.round(W * .034))
      const outgoing = surface(W, H)
      const previous = surface(W / 5, H / 5)
      let hasPrevious = false
      // Each pullback is a camera move over the incoming shot. The outgoing
      // window keeps playing and carries its own already-composited inset.
      for (const [k, start] of starts.entries()) {
        // The first shot holds full frame until the first pullback starts.
        const begin = k ? Math.round(start * FPS) : 0
        const end = k + 1 < starts.length ? Math.round(starts[k + 1] * FPS) : total
        const [ax, ay] = ANCHORS[k % ANCHORS.length]
        // A zoom never runs into the next one: it lands before the next pullback starts.
        const length = Math.min(pull, (starts[k + 1] ?? Infinity) - start)
        let drawn = false
        for (const [sec, width, hold] of poses(begin, end, start, length)) {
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
          previous.context.drawImage(outgoing.canvas, 0, 0, W / 5, H / 5)
          hasPrevious = true
        }
      }
    } finally {
      sources.forEach(source => source.close())
    }
  },
}
