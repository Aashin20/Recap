// Nested zoom (reference) — six held poses per pullback, about seven visual updates per second.
import { Caption, inset, onBeats, open } from '../common.js'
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

// Pullback start times (seconds), how much to stretch the pose holds, and film length (frames).
// speed below 1 slows the zooms down. With a soundtrack each pullback starts on a beat.
function plan(count, track, speed = 1) {
  const slow = 1 / speed
  if (track) {
    const beats = onBeats(track, count)
    const starts = beats.slice(0, -1)
    const end = Math.max(beats.at(-1), starts.at(-1) + (EXTRA_FRAMES * slow + 18) / FPS)
    return { starts, slow, total: Math.round(end * FPS), opening: false }
  }
  const starts = [0, ...Array.from({ length: count - 2 }, (_, i) => (46 + EXTRA_FRAMES * i) / FPS * slow)]
  return { starts, slow, total: Math.round(length(count) * slow), opening: true }
}

// The six poses from frame `begin`, each held `scale` times its reference length.
// The last pose stays until `end`; poses that do not fit before `end` are cut.
function* poses(begin, end, scale, opening) {
  for (const [i, width] of POSE_WIDTHS.entries()) {
    if (begin >= end) break
    const hold = i === POSE_WIDTHS.length - 1 ? end - begin
      : Math.max(1, Math.round((opening && i === 0 ? 4 : POSE_HOLDS[i]) * scale))
    yield [begin / FPS, width, Math.min(hold, end - begin)]
    begin += hold
  }
}

export default {
  id: 'zoom_stepped',
  label: 'Year — Nested zoom (reference)',
  hint: 'Stepped motion at about 7 frames per second. Use 9 files to match the reference length, or add a song to start each zoom on the beat.',
  orientations: ['landscape', 'portrait'],
  audio: 'optional',
  speed: true,

  frameCount: (count, track, speed) => plan(count, track, speed).total,

  async* draw(context, files, year, report, track, speed) {
    // The anchors are fractions of the frame, so the same layout works in 16:9 and 9:16.
    const { width: W, height: H } = context.canvas
    const { starts, slow, total, opening } = plan(files.length, track, speed)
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
        const begin = Math.max(0, Math.round(start * FPS))
        const end = k + 1 < starts.length ? Math.round(starts[k + 1] * FPS) : total
        const [ax, ay] = ANCHORS[k % ANCHORS.length]
        // On the beat, squeeze the poses when the next beat comes before they finish.
        const scale = opening ? slow : Math.min(slow, (end - begin) / EXTRA_FRAMES)
        // The first shot holds full frame until the first pullback starts.
        const steps = poses(begin, end, scale, opening && k === 0)
        let drawn = false
        for (const [sec, width, hold] of k === 0 && begin > 0 ? [[0, 1, begin], ...steps] : steps) {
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
