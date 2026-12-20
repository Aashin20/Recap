// Nested zoom (reference) — six held poses per pullback, about seven visual updates per second.
import { Caption, inset, open } from '../common.js'
import { FPS, surface } from '../media.js'

const FRAMES = 397
// Final inset centers for the successive pullbacks in the reference.
const ANCHORS = [[.247, .355], [.885, .49], [.236, .775], [.875, .246],
  [.287, .36], [.913, .71], [.25, .36], [.883, .51]]
// The 60 fps recording holds six poses per pullback. Preserve the short
// opening and final holds, inserting complete cycles for additional uploads.
const POSE_WIDTHS = [.81, .49, .333, .247, .204, .20]
const POSE_HOLDS = [10, 8, 8, 10, 8, 8]
const EXTRA_FRAMES = POSE_HOLDS.reduce((a, b) => a + b)

function length(count) {
  return FRAMES + (count - 9) * EXTRA_FRAMES
}

function* poses(begin, end) {
  for (const [i, width] of POSE_WIDTHS.entries()) {
    if (begin >= end) break
    const hold = begin === 0 ? 4 : POSE_HOLDS[i]
    yield [begin / FPS, width, Math.min(hold, end - begin)]
    begin += hold
  }
}

export default {
  id: 'zoom_stepped',
  label: 'Year — Nested zoom (reference)',
  hint: 'Stepped motion at about 7 frames per second. Use 9 files to match the reference length.',
  orientations: ['landscape', 'portrait'],

  frameCount: length,

  async* draw(context, files, year, report) {
    // The anchors are fractions of the frame, so the same layout works in 16:9 and 9:16.
    const { width: W, height: H } = context.canvas
    const sources = await open(files, 2.2, () => false, report, [W, H])
    try {
      const starts = [0, ...Array.from({ length: files.length - 2 }, (_, i) => (46 + EXTRA_FRAMES * i) / FPS)]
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
        for (const [sec, width, hold] of poses(begin, end)) {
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
