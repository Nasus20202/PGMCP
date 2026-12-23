<script lang="ts">
  let { class: className = '' }: { class?: string } = $props();
</script>

<!-- A graduation cap on a blue tile, with a small check mark. -->
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" class={className} aria-hidden="true">
  <defs>
    <linearGradient id="logo-gradient" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#38bdf8" />
      <stop offset="1" stop-color="#1d4ed8" />
    </linearGradient>
  </defs>
  <rect width="64" height="64" rx="14" fill="url(#logo-gradient)" />
  <path d="M32 16 8 27l24 11 24-11z" fill="#fff" />
  <path d="M18 33v10c0 4 6 8 14 8s14-4 14-8V33l-14 6.5z" fill="#fff" fill-opacity=".85" />
  <path d="M52 28v11" stroke="#fff" stroke-width="3" stroke-linecap="round" />
</svg>
