# Recap

Create silent 16:9 recaps from photos and videos, entirely in the browser. Vue handles selection, ordering, preview and download. The renderer in `src/renderer` draws each frame on a canvas and encodes the film with WebCodecs through [Mediabunny](https://mediabunny.dev). Photos are resized with Lanczos3 via [pica](https://github.com/nodeca/pica). Nothing is uploaded and there is no server-side code.

## Run

Use Node 22.18+ or 24.12+.

```powershell
npm ci
npm run dev
```

Open the URL Vite prints. To serve a production build, run `npm run build` and host the `dist` folder on any static file server, or run `npm run preview`.

Rendering needs a browser with WebCodecs H.264 encoding, such as a current version of Chrome, Edge or Safari.

## Templates

Choose the template, arrange the files and select **Create recap**. Download the result before leaving the page.

All three templates accept 8–15 files.

Each template is one self-contained file in `src/renderer/templates`. To add one, create a file there that exports `{ id, label, hint, frameCount(count), draw(context, files, year, report) }` and add it to `TEMPLATES` in `src/renderer/film.js`.

- **What a year!** lasts 7.9 seconds. The first file is the full-screen background. The rest fill outward-moving windows.
- **Nested zoom (smooth)** keeps continuous motion with the year fixed on the left. Eight or nine files last 6.6 seconds. Additional files extend the sequence by about 0.87 seconds each.
- **Nested zoom (reference)** holds six poses per pullback for about seven visual updates per second. Nine files match the 6.6-second reference.

- JPG, PNG, WebP, MP4, MOV, M4V or WebM. Up to 512 MiB combined and 50 megapixels per photo. Videos must use a codec the browser can decode.
- Photos and videos fill a 16:9 frame with a center crop. Short videos loop. All templates export 1920 × 1080 H.264 MP4 at 60 fps without an audio stream.

## Assets

The renderer uses DM Sans with its SIL Open Font License in `src/renderer/assets`. The interface serves DM Sans locally via Fontsource.
