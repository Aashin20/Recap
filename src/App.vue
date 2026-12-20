<script setup>
import { computed, onBeforeUnmount, ref } from 'vue'
import Icon from './Icon.vue'
import MediaArt from './MediaArt.vue'
import { InvalidMedia, MAX_FILES, frameCount, render } from './renderer/film.js'

const input = ref(null)
const help = ref(null)
const dragging = ref(false)
const items = ref([])
const currentYear = new Date().getFullYear()
const year = ref(currentYear)
const result = ref('')
const busy = ref(false)
const stage = ref('')
const error = ref('')
const template = ref('collage')
const collage = computed(() => template.value === 'collage')
const limit = MAX_FILES
const remaining = computed(() => limit - items.value.length)
const ready = computed(() => items.value.length >= 8 && items.value.length <= limit)
const formats = '.jpg,.jpeg,.png,.webp,.mov,.mp4,.m4v,.webm'
const duration = computed(() => {
  const count = Math.max(8, items.value.length)
  return (frameCount(count, template.value) / 60).toFixed(1) + ' seconds'
})
const details = computed(() => [['photos', `8–${limit} files`], ['clock', duration.value], ['square', '16:9 landscape'], ['silent', 'No audio']])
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
    <template v-if="result">
      <h1>Your <em>{{ year }} recap</em></h1>
      <video class="result" :src="result" controls playsinline loop preload="auto"></video>
      <p class="export">1920 × 1080 MP4 · Silent · Ready for your own music</p>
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
          <option value="collage">What a year! — Collage</option>
          <option value="zoom">Year — Nested zoom (smooth)</option>
          <option value="zoom_stepped">Year — Nested zoom (reference)</option>
        </select>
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
          <p class="hint">{{ collage ? 'The first file is the background. Each additional file fills a window.' : template === 'zoom_stepped' ? 'Stepped motion at about 7 frames per second. Use 9 files to match the reference length.' : 'Each shot shrinks smoothly into the next.' }}</p>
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
            <button v-for="n in Math.min(remaining, Math.max(1, 8 - items.length))" :key="n" class="empty" aria-label="Add files" @click="input.click()"><Icon name="plus" :size="24"/></button>
          </div>
          <div class="actions">
            <button class="plain" @click="reset">Clear all</button>
            <button v-if="items.length < 8" class="primary" @click="input.click()"><Icon name="plus"/>Add files</button>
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
      <p>Mix photos and videos up to 512 MB total. Each shot is zoomed and center-cropped to fill 16:9. Short videos loop.</p>
      <h3>Set the order and year</h3>
      <p>Choose 8–15 files. The collage starts with the background. Both zooms show the year on the left. Choose smooth for continuous motion or reference for a stepped look.</p>
      <h3>Create and save</h3>
      <p>Preview the result, then download the silent 1920 × 1080 MP4 to add your own music later.</p>
      <button class="primary" @click="help.close()">Got it</button>
    </article>
  </dialog>
</template>
