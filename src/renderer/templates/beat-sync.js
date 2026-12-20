// Beat sync — hard cuts on the soundtrack's beats with a small zoom punch on every beat.
import { Caption, open } from '../common.js'
import { MAX_SECONDS } from '../beats.js'
import { FPS, HEIGHT as H, WIDTH as W } from '../media.js'

// Shortest shot, so fast songs cut every second or fourth beat instead of every beat.
const MIN_SHOT = .6

function length(count, track) {
  return Math.round((track?.duration ?? MAX_SECONDS) * FPS)
}

// Start times of each shot: every Nth beat, N a power of two.
function shots(beats, duration) {
  const gaps = beats.slice(1).map((b, i) => b - beats[i]).sort((a, b) => a - b)
  const beat = gaps.length ? gaps[gaps.length >> 1] : .5
  let every = 1
  while (every < 8 && beat * every < MIN_SHOT) every *= 2
  const starts = [0, ...beats.filter((_, i) => i % every === 0)]
    .filter((t, i, all) => i === 0 || (t - all[i - 1] > MIN_SHOT / 2 && t < duration - .2))
  return starts
}

export default {
  id: 'beat-sync',
  label: 'Beat sync — Cuts on the music',
  hint: 'Each beat cuts to the next shot. Shots repeat if the song outlasts them.',
  audio: true,
  minFiles: 2,

  frameCount: length,

  async* draw(context, files, year, report, track) {
    const sources = await open(files, MAX_SECONDS, () => false, report)
    try {
      const total = length(files.length, track)
      const starts = shots(track.beats, track.duration)
      // Each repeat of a clip continues where its last shot left off.
      const offsets = []
      const used = new Array(sources.length).fill(0)
      for (const [s, start] of starts.entries()) {
        offsets.push(used[s % sources.length])
        used[s % sources.length] += (starts[s + 1] ?? track.duration) - start
      }
      const title = new Caption(context, String(year), 150, 600)
      let shot = 0, beat = -1
      for (let f = 0; f < total; f++) {
        const sec = f / FPS
        while (shot + 1 < starts.length && sec >= starts[shot + 1]) shot++
        while (beat + 1 < track.beats.length && sec >= track.beats[beat + 1]) beat++
        const frame = await sources[shot % sources.length].read(sec - starts[shot] + offsets[shot])
        const since = beat < 0 ? Infinity : sec - track.beats[beat]
        const zoom = 1 + .035 * Math.exp(-since / .1)
        context.drawImage(frame, (W - W * zoom) / 2, (H - H * zoom) / 2, W * zoom, H * zoom)
        const cut = sec - starts[shot]
        if (shot > 0 && cut < .15) {
          context.save()
          context.globalAlpha = .2 * Math.exp(-cut / .05)
          context.fillStyle = '#fff'
          context.fillRect(0, 0, W, H)
          context.restore()
        }
        if (shot === 0) title.draw(context)
        yield 1
      }
    } finally {
      sources.forEach(source => source.close())
    }
  },
}
