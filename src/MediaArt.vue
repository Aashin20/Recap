<template>
  <svg class="art" viewBox="0 0 240 150" fill="none" aria-hidden="true">
    <g transform="rotate(-22 120 75)">
      <g stroke="#d1ff39" stroke-width="1.25">
        <ellipse v-for="i in 19" :key="i" :cx="120 + 2.6 * (i - 10)" cy="75"
                 rx="59" ry="42" :transform="`rotate(${(i-10)*4} ${120+2.6*(i-10)} 75)`"/>
      </g>
      <ellipse cx="120" cy="75" rx="117" ry="30" stroke="#f5f5ed" stroke-width="1.3"/>
      <circle r="6.5" fill="#f5f5ed" cx="20" cy="59"/>
      <circle r="4.5" fill="#d1ff39" cx="214" cy="93"/>
    </g>
  </svg>
</template>
