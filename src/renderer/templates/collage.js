// "What a year!" — the first file is the background, the rest fill outward-moving windows.
import { Caption, inset, open } from '../common.js'
import { FPS, HEIGHT as H, WIDTH as W } from '../media.js'

const FRAMES = 474

// Centers and widths in the active picture, ordered to balance smaller sets.
// The last value controls how fast the tile travels out from the title.
const TILES = [
  [.196, .164, .158, 1.43], [.897, .176, .158, 1.37],
  [.141, .536, .186, 1.48], [.898, .544, .153, 1.51],
  [.285, .789, .194, 1.57], [.877, .844, .181, 1.32],
  [.456, .150, .156, 1.43], [.494, .916, .137, 1.64],
  [.222, .347, .134, 1.66], [.731, .462, .128, 1.69],
  [.710, .775, .116, 1.44], [.349, .316, .120, 1.45],
  [.590, .311, .113, 1.50], [.797, .251, .121, 1.40],
]

export default {
  id: 'collage',
  label: 'What a year! — Collage',
  hint: 'The first file is the background. Each additional file fills a window.',

  frameCount() {
    return FRAMES
  },

  async* draw(context, files, year, report) {
    const sources = await open(files, FRAMES / FPS, i => i > 0, report)
    try {
      const title = new Caption(context, 'what a year!', 92, 665)
      for (let f = 0; f < FRAMES; f++) {
        const sec = f / FPS
        const t = f / (FRAMES - 1)
        context.drawImage(await sources[0].read(sec), 0, 0, W, H)
        context.fillStyle = 'rgba(0, 0, 0, .38)'
        context.fillRect(0, 0, W, H)
        for (const [i, [cx, cy, width, endScale]] of TILES.slice(0, sources.length - 1).entries()) {
          const scale = 1 + (endScale - 1) * t
          const x = .5 + (cx - .5) * scale
          const y = .5 + (cy - .5) * scale
          inset(context, await sources[i + 1].read(sec), x, y, width * scale)
        }
        title.draw(context)
        yield 1
      }
    } finally {
      sources.forEach(source => source.close())
    }
  },
}
