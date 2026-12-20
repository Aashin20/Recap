// Beat sync — hard cuts to the next shot on the soundtrack's beats.
import { Caption, open } from '../common.js'
import { MAX_SECONDS } from '../beats.js'
import { FPS, HEIGHT as H, WIDTH as W } from '../media.js'

// Beats closer than this to the previous cut are skipped so no shot is a flicker.
const MIN_SHOT = .15

function length(count, track) {
  return Math.round((track?.duration ?? MAX_SECONDS) * FPS)
}

// Start times of each shot: the first shot, then every Nth beat.
function shots(beats, duration, every) {
  const starts = [0]
  for (const [i, t] of beats.entries()) {
    if (i % every === 0 && t - starts.at(-1) >= MIN_SHOT && t < duration - .2) starts.push(t)
  }
  return starts
}

export default {
  id: 'beat-sync',
  label: 'Beat sync — Cuts on the music',
  hint: 'Each beat switches to the next shot. Shots repeat if the song outlasts them.',
  audio: true,
  minFiles: 2,

  frameCount: length,

  async* draw(context, files, year, report, track) {
    const sources = await open(files, MAX_SECONDS, () => false, report)
    try {
      const total = length(files.length, track)
      const starts = shots(track.beats, track.duration, Math.max(1, track.every ?? 1))
      // Each repeat of a clip continues where its last shot left off.
      const offsets = []
      const used = new Array(sources.length).fill(0)
      for (const [s, start] of starts.entries()) {
        offsets.push(used[s % sources.length])
        used[s % sources.length] += (starts[s + 1] ?? track.duration) - start
      }
      const title = new Caption(context, String(year), 150, 600)
      let shot = 0
      for (let f = 0; f < total; f++) {
        const sec = f / FPS
        while (shot + 1 < starts.length && sec >= starts[shot + 1]) shot++
        const frame = await sources[shot % sources.length].read(sec - starts[shot] + offsets[shot])
        context.drawImage(frame, 0, 0, W, H)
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
