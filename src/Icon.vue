<script setup>
defineProps({ name: String, size: { type: Number, default: 20 } })
const paths = {
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4.4 2.65C12.2 12.3 12 13 12 14m0 3h.01',
  plus: 'M12 5v14M5 12h14',
  close: 'm6 6 12 12M6 18 18 6',
  photos: 'M8 3h12q1.5 0 1.5 1.5v12q0 1.5-1.5 1.5H8q-1.5 0-1.5-1.5v-12Q6.5 3 8 3ZM2.5 7v12q0 3 3 3h12M7 15l4-4 2.5 2.5L17 10l4.5 4.5M11 7.5h.1',
  clock: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
  square: 'M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2Z',
  silent: 'M3 9h4l5-4v14l-5-4H3ZM16 10l5 5m-5 0 5-5',
  music: 'M9 18V5l12-2v13M9 18a3 3 0 1 1-6 0 3 3 0 1 1 6 0m12-2a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  lock: 'M6 10h12q2 0 2 2v8q0 2-2 2H6q-2 0-2-2v-8q0-2 2-2ZM7 10V7a5 5 0 0 1 10 0v3m-5 5v2',
  download: 'M12 3v12m-5-5 5 5 5-5M4 16v3q0 2 2 2h12q2 0 2-2v-3',
  spark: 'M10 4Q10 13 2 13q8 0 8 9 0-9 8-9-8 0-8-9ZM19 2v6m-3-3h6',
  left: 'M15 5l-7 7 7 7', right: 'M9 5l7 7-7 7',
}
</script>
<template>
  <svg :width="size" :height="size" viewBox="0 0 24 24" fill="none" stroke="currentColor"
       stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path :d="paths[name]" />
  </svg>
</template>
