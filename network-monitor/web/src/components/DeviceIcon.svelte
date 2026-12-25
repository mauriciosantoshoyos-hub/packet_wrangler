<script>
  // Line icons for the network map, drawn in a 24×24 box around (0,0).
  let { kind = 'unknown', size = 24 } = $props();
</script>

<g transform="scale({size / 24}) translate(-12 -12)" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
  {#if kind === 'router'}
    <rect x="3" y="13" width="18" height="6" rx="2" />
    <path d="M7 16h.01M11 16h.01" /><path d="M8 9a6 6 0 0 1 8 0" /><path d="M5.5 6.5a10 10 0 0 1 13 0" /><path d="M12 13v-2" />
  {:else if kind === 'computer'}
    <rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8M12 16v4" />
  {:else if kind === 'phone'}
    <rect x="7" y="2.5" width="10" height="19" rx="2.5" /><path d="M11 18.5h2" />
  {:else if kind === 'printer'}
    <path d="M6 9V3h12v6" /><rect x="3" y="9" width="18" height="8" rx="2" /><rect x="7" y="14" width="10" height="7" />
  {:else if kind === 'tv'}
    <rect x="2.5" y="5" width="19" height="12" rx="2" /><path d="M8 21h8M9 2l3 3 3-3" />
  {:else if kind === 'iot'}
    <circle cx="12" cy="12" r="3" /><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1" />
  {:else}
    <circle cx="12" cy="12" r="9" /><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5v.7M12 17h.01" />
  {/if}
</g>
