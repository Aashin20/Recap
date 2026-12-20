// Nested zoom (smooth) — each shot shrinks continuously into the next, year fixed on the left.
import { Caption, inset, open } from '../common.js'
import { FPS, surface } from '../media.js'

const FRAMES = 397
// Final inset centers for the successive pullbacks in the reference.
const ANCHORS = [[.247, .355], [.885, .49], [.236, .775], [.875, .246],
  [.287, .36], [.913, .71], [.25, .36], [.883, .51]]
const STARTS = [-.046, .81, 1.71, 2.60, 3.425, 4.30, 5.17, 6.015]
// Each file beyond nine adds one pullback of this many frames.
const EXTRA_FRAMES = 52

function length(count) {
  return FRAMES + Math.max(0, count - 9) * EXTRA_FRAMES
}

function* poses(begin, end, start) {
  for (let f = begin; f < end; f++) {
    const sec = f / FPS
    const progress = Math.min(1, Math.max(0, (sec - start) / .83))
    yield [sec, .20 + .80 * (1 - progress) ** 4.6, 1]
  }
}

export default {
  id: 'zoom',
  label: 'Year — Nested zoom (smooth)',
  hint: 'Each shot shrinks smoothly into the next.',
  orientations: ['landscape', 'portrait'],

  frameCount: length,

  async* draw(context, files, year, report) {
    // The anchors are fractions of the frame, so the same layout works in 16:9 and 9:16.
    const { width: W, height: H } = context.canvas
    const sources = await open(files, 2.2, () => false, report, [W, H])
    try {
      let starts = STARTS.slice(0, sources.length - 1)
      if (files.length === 8) {
        starts = starts.map(s => s * 1.14)
      } else {
        for (let i = 1; i < files.length - 8; i++) starts.push(STARTS.at(-1) + i * EXTRA_FRAMES / FPS)
      }
      const total = length(files.length)
      const title = new Caption(context, String(year), 64, 400, Math.round(W * .034))
      const outgoing = surface(W, H)
      const previous = surface(W / 5, H / 5)
      let hasPrevious = false
      // Each pullback is a camera move over the incoming shot. The outgoing
      // window keeps playing and carries its own already-composited inset.
      for (const [k, start] of starts.entries()) {
        const begin = Math.max(0, Math.round(start * FPS))
        const end = k + 1 < starts.length ? Math.round(starts[k + 1] * FPS) : total
        const [ax, ay] = ANCHORS[k % ANCHORS.length]
        let drawn = false
        for (const [sec, width, hold] of poses(begin, end, start)) {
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
