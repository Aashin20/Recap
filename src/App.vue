<script setup>
import { computed, markRaw, onBeforeUnmount, ref, shallowRef } from 'vue'
import Icon from './Icon.vue'
import MediaArt from './MediaArt.vue'
import { InvalidMedia, MAX_FILES, SIZES, TEMPLATES, adjustsSpeed, frameCount, minFiles, needsSong, orientations, render, takesSong } from './renderer/film.js'
import { AUDIO, MAX_SECONDS, decode, prepare } from './renderer/beats.js'

const input = ref(null)
const songInput = ref(null)
const help = ref(null)
const dragging = ref(false)
const items = ref([])
const currentYear = new Date().getFullYear()
const year = ref(currentYear)
const result = ref('')
const busy = ref(false)
const stage = ref('')
const error = ref('')
const template = ref(TEMPLATES[0].id)
const hint = computed(() => TEMPLATES.find(t => t.id === template.value).hint)
// Beat sync needs a soundtrack; the nested zooms can take one to start each zoom on the beat.
const songRequired = computed(() => needsSong(template.value))
const songOptional = computed(() => takesSong(template.value) && !songRequired.value)
// Templates that bring their own sound, like the Netflix intro.
const builtInSound = computed(() => !!TEMPLATES.find(t => t.id === template.value).soundtrack)
const least = computed(() => minFiles(template.value))
// 16:9 or 9:16, for templates that offer both.
const FORMATS = { landscape: '16:9 landscape', portrait: '9:16 portrait' }
const choices = computed(() => orientations(template.value))
const chosenOrientation = ref('landscape')
const orientation = computed(() => choices.value.includes(chosenOrientation.value) ? chosenOrientation.value : choices.value[0])
const size = computed(() => SIZES[orientation.value].join(' × '))
// Soundtrack for audio templates: the decoded file, where to start, and its beats.
const song = shallowRef(null)
const songStart = ref(0)
// Beat sync changes to the next shot every Nth beat.
const beatEvery = ref(1)
const track = shallowRef(null)
const reading = ref(false)
// The soundtrack this template will use, if any.
const withAudio = computed(() => takesSong(template.value) && !!track.value)
// The nested zooms can be slowed down: 1 is the reference speed.
const SPEEDS = [[1, 'Normal'], [.75, '75%'], [.5, '50%'], [.33, '33%'], [.25, '25%']]
const speed = ref(1)
const withSpeed = computed(() => adjustsSpeed(template.value))
const limit = MAX_FILES
const remaining = computed(() => limit - items.value.length)
const ready = computed(() => items.value.length >= least.value && items.value.length <= limit && (!songRequired.value || !!track.value))
const formats = '.jpg,.jpeg,.png,.webp,.mov,.mp4,.m4v,.webm'
const selectedTemplate = computed(() => TEMPLATES.find(t => t.id === template.value))
const outputLabel = computed(() => selectedTemplate.value?.width === 1080 ? '1080 × 1920 MP4' : '1920 × 1080 MP4')
const duration = computed(() => {
  const count = Math.max(least.value, items.value.length)
  const beats = withAudio.value ? { ...track.value, every: beatEvery.value } : undefined
  return (frameCount(count, template.value, beats, withSpeed.value ? speed.value : 1) / 60).toFixed(1) + ' seconds'
})
const details = computed(() => [['photos', `${least.value}–${limit} files`], ['clock', duration.value], ['square', FORMATS[orientation.value]],
  withAudio.value || songRequired.value ? ['music', track.value?.tempo ? `${track.value.tempo} BPM soundtrack` : 'Your soundtrack']
    : builtInSound.value ? ['music', 'Intro sound'] : ['silent', 'No audio']])
const details = computed(() => [['photos', `${least.value}–${limit} files`], ['clock', duration.value], ['square', selectedTemplate.value?.width === 1080 ? '9:16 portrait' : '16:9 landscape'],
  withAudio.value ? ['music', track.value?.tempo ? `${track.value.tempo} BPM soundtrack` : 'Your soundtrack'] : ['silent', 'No audio']])
let controller

function select(files) {
  dragging.value = false
  if (busy.value || result.value) return
  error.value = ''
  const chosen = Array.from(files)
  input.value.value = ''
  if (chosen.length > remaining.value) {
    error.value = remaining.value ? `Please choose up to ${remaining.value} more files.` : 'Remove a file before adding another.'
    return
  }
  const total = [...items.value.map(item => item.file), ...chosen].reduce((size, file) => size + file.size, 0)
  if (total > 512 * 1024 * 1024) {
    error.value = 'Choose smaller files. The total limit is 512 MB.'
    return
  }
  if (chosen.some(f => !f.size || !formats.split(',').includes(f.name.slice(f.name.lastIndexOf('.')).toLowerCase()))) {
    error.value = 'Choose non-empty JPG, PNG, WebP, MOV, MP4, M4V or WebM files.'
    return
  }
  items.value.push(...chosen.map(file => ({
    file, url: URL.createObjectURL(file), video: /\.(mp4|mov|m4v|webm)$/i.test(file.name),
  })))
}

async function chooseSong(files) {
  const file = files[0]
  songInput.value.value = ''
  if (!file || busy.value || reading.value) return
  error.value = ''
  if (!file.size || !AUDIO.includes(file.name.slice(file.name.lastIndexOf('.')).toLowerCase())) {
    error.value = 'Choose an MP3, M4A, AAC, WAV, OGG, Opus, FLAC, MP4, MOV or WebM file for the soundtrack.'
    return
  }
  reading.value = true
  try {
    const decoded = markRaw(await decode(file))
    song.value = { name: file.name, decoded, length: decoded.duration }
    songStart.value = 0
    analyse()
  } catch (failure) {
    console.error(failure)
    error.value = failure instanceof InvalidMedia ? failure.message : 'Could not read the soundtrack. Choose another file.'
  } finally {
    reading.value = false
  }
}

function analyse() {
  if (!song.value) return
  try {
    track.value = markRaw(prepare(song.value.decoded, Number(songStart.value) || 0))
  } catch (failure) {
    track.value = null
    error.value = failure instanceof InvalidMedia ? failure.message : 'Could not find the beats in this soundtrack.'
  }
}

function removeSong() {
  song.value = null
  track.value = null
  error.value = ''
}

function move(index, delta) {
  items.value.splice(index + delta, 0, ...items.value.splice(index, 1))
  error.value = ''
}

function remove(index) {
  URL.revokeObjectURL(items.value.splice(index, 1)[0].url)
  error.value = ''
}

function edit() {
  if (result.value) URL.revokeObjectURL(result.value)
  result.value = ''
}

function reset() {
  edit()
  while (items.value.length) remove(0)
}

async function create() {
  if (busy.value || !ready.value) return
  error.value = ''
  busy.value = true
  stage.value = 'Reading files…'
  controller = new AbortController()
  try {
    const film = await render(items.value.map(item => item.file), year.value, template.value, {
      signal: controller.signal,
      orientation: orientation.value,
      track: withAudio.value ? { ...track.value, every: beatEvery.value } : undefined,
      speed: withSpeed.value ? speed.value : 1,
      report: text => { stage.value = text },
    })
    result.value = URL.createObjectURL(film)
  } catch (failure) {
    if (failure?.name === 'AbortError') return
    console.error(failure)
    error.value = failure instanceof InvalidMedia ? failure.message : 'Rendering failed. Please try again or replace the affected clip.'
  } finally {
    busy.value = false
  }
}

onBeforeUnmount(() => {
  controller?.abort()
  reset()
})
</script>

<template>
  <header>
    <div class="brand"><img src="/mark.svg" alt="" width="34" height="34">Recap</div>
    <button class="help" @click="help.showModal()"><Icon name="help" :size="18"/> How it works</button>
  </header>

  <main :class="{ compact: items.length }">
    <input ref="input" type="file" multiple :accept="formats" hidden @change="select($event.target.files)">
    <input ref="songInput" type="file" :accept="AUDIO.join(',')" hidden @change="chooseSong($event.target.files)">
    <template v-if="result">
      <h1>Your <em>{{ year }} recap</em></h1>
      <video class="result" :class="orientation" :src="result" controls playsinline loop preload="auto"></video>
      <p class="export">{{ size }} MP4 · {{ withAudio ? 'Cut to your soundtrack' : builtInSound ? 'With intro sound' : 'Silent · Ready for your own music' }}</p>
      <video class="result" :src="result" controls playsinline loop preload="auto"></video>
      <p class="export">{{ withAudio ? `${outputLabel} · Cut to your soundtrack` : `${outputLabel} · Silent · Ready for your own music` }}</p>
      <div class="actions">
        <button class="plain" @click="edit">Edit files</button>
        <a class="primary" :href="result" :download="`recap-${year}.mp4`"><Icon name="download"/>Download MP4</a>
      </div>
      <button class="plain restart" @click="reset">Start over</button>
    </template>

    <template v-else>
      <h1>Your year in <em>motion.</em></h1>
      <p class="subtitle">Template
        <select v-model="template" aria-label="Template" :disabled="busy" @change="error = ''">
          <option v-for="t in TEMPLATES" :key="t.id" :value="t.id">{{ t.label }}</option>
        </select>
        <template v-if="choices.length > 1">
          Format
          <select :value="orientation" aria-label="Format" :disabled="busy" @change="chosenOrientation = $event.target.value">
            <option v-for="o in choices" :key="o" :value="o">{{ FORMATS[o] }}</option>
          </select>
        </template>
      </p>
      <section class="panel" :class="{ dragging }" @dragover.prevent="dragging = !busy"
               @dragleave.self="dragging = false" @drop.prevent="select($event.dataTransfer.files)">
        <div v-if="busy" class="drop busy" role="status">
          <img src="/mark.svg" width="60" height="60" alt="">
          <h2>{{ stage }}</h2>
          <p>Keep this tab open while your film renders.</p>
        </div>
        <div v-else-if="!items.length" class="drop" @click="input.click()">
          <MediaArt/>
          <h2>{{ dragging ? 'Drop your files here' : 'Drop photos and videos here' }}</h2>
          <p class="formats">JPG, PNG, WebP, MP4, MOV, M4V or WebM</p>
          <button class="primary" @click.stop="input.click()"><Icon name="plus" :size="22"/>Choose files</button>
        </div>
        <div v-else class="editor">
          <div class="selection">
            <h2>{{ items.length }} files</h2>
            <label>Year
              <select v-model="year">
                <option v-for="n in currentYear - 1899" :key="n" :value="currentYear + 1 - n">{{ currentYear + 1 - n }}</option>
              </select>
            </label>
          </div>
          <p class="hint">{{ hint }}</p>
          <div v-if="songRequired || songOptional || withSpeed" class="selection settings">
            <button v-if="songRequired || songOptional" class="plain" :disabled="reading" @click="songInput.click()"><Icon name="music" :size="18"/>
              {{ reading ? 'Finding the beats…' : song ? song.name : songOptional ? 'Add a song to zoom on the beat' : 'Choose a song or video for the soundtrack' }}</button>
            <button v-if="songOptional && song && !reading" class="plain" aria-label="Remove the song" @click="removeSong"><Icon name="close" :size="16"/>No song</button>
            <label v-if="(songRequired || songOptional) && song && song.length > MAX_SECONDS">Start at
              <select v-model="songStart" @change="analyse">
                <option v-for="n in Math.floor((song.length - 1) / 5) + 1" :key="n" :value="(n - 1) * 5">{{ (n - 1) * 5 }} s</option>
              </select>
            </label>
            <label v-if="songRequired || (songOptional && song)">{{ songOptional ? 'Zoom' : 'Change photo' }}
              <select v-model.number="beatEvery">
                <option v-for="n in 4" :key="n" :value="n">{{ n === 1 ? 'every beat' : `every ${['', '', '2nd', '3rd', '4th'][n]} beat` }}</option>
              </select>
            </label>
            <label v-if="withSpeed">Zoom speed
              <select v-model.number="speed">
                <option v-for="[value, name] in SPEEDS" :key="value" :value="value">{{ name }}</option>
              </select>
            </label>
          </div>
          <div class="grid">
            <div v-for="(item, index) in items" :key="item.url" class="tile" :title="item.file.name">
              <video v-if="item.video" :src="item.url + '#t=0.05'" muted playsinline preload="metadata"></video>
              <img v-else :src="item.url" alt="">
              <span class="position">{{ index + 1 }}</span>
              <button class="remove" :aria-label="`Remove file ${index+1}`" @click="remove(index)"><Icon name="close" :size="16"/></button>
              <div class="sort">
                <button :disabled="index === 0" :aria-label="`Move file ${index+1} earlier`" @click="move(index, -1)"><Icon name="left" :size="16"/></button>
                <span>{{ item.file.name }}</span>
                <button :disabled="index === items.length - 1" :aria-label="`Move file ${index+1} later`" @click="move(index, 1)"><Icon name="right" :size="16"/></button>
              </div>
            </div>
            <button v-for="n in Math.min(remaining, Math.max(1, least - items.length))" :key="n" class="empty" aria-label="Add files" @click="input.click()"><Icon name="plus" :size="24"/></button>
          </div>
          <div class="actions">
            <button class="plain" @click="reset">Clear all</button>
            <button v-if="items.length < least" class="primary" @click="input.click()"><Icon name="plus"/>Add files</button>
            <button v-if="ready" class="primary" @click="create"><Icon name="spark"/>Create recap</button>
          </div>
        </div>
        <p v-if="error" role="alert">{{ error }}</p>
        <div class="details">
          <span v-for="[icon, label] in details" :key="icon"><Icon :name="icon" :size="18"/>{{ label }}</span>
        </div>
      </section>
      <p class="privacy"><Icon name="lock" :size="15"/>Processed locally. Your originals stay untouched.</p>
    </template>
  </main>

  <dialog ref="help" aria-labelledby="help-title" @click.self="help.close()">
    <article>
      <button class="dismiss" aria-label="Close" @click="help.close()"><Icon name="close"/></button>
      <h2 id="help-title">How it works</h2>
      <h3>Choose your moments</h3>
      <p>Mix photos and videos up to 512 MB total. Each shot is zoomed and center-cropped to fill the frame: 16:9, or 9:16 for the nested zooms. Short videos loop.</p>
      <h3>Set the order and year</h3>
      <p>Choose 8–15 files. The collage starts with the background. Both zooms show the year on the left. Choose smooth for continuous motion or reference for a stepped look, in 16:9 landscape or 9:16 portrait. Lower the zoom speed for slower transitions, or add a song to start each zoom on the beat; the film then keeps the song, fading out when the last zoom ends. Beat sync takes 2–15 files plus a song or video, uses up to 30 seconds of its audio and cuts on the beat. Netflix plays the intro, then your first four files become profiles, the fifth is the title page and the rest play as the episode.</p>
      <h3>Create and save</h3>
      <p>Preview the result, then download the MP4: 1920 × 1080, or 1080 × 1920 in portrait. Beat sync films and zooms with a song include the soundtrack and Netflix keeps its intro sound; the others are silent so you can add your own music later.</p>
      <p>Preview the result, then download the selected MP4 format. Globe films are 1080 × 1920; other films are 1920 × 1080. Beat sync films include the soundtrack; the others are silent so you can add your own music later.</p>
      <button class="primary" @click="help.close()">Got it</button>
    </article>
  </dialog>
</template>
