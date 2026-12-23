<script lang="ts">
  import Shared from '@mcp-commons/web/components/PageLayout.svelte';
  import type { Snippet } from 'svelte';

  import { REPO_URL } from '../lib/constants';
  import Logo from './Logo.svelte';

  let { children }: { children: Snippet } = $props();
</script>

<Shared
  title="Moja PG MCP"
  tagline="Let your AI agent read your Moja PG (mPG) grades, timetable and dean's office messages, plus campus news, events and the staff directory. Stateless: your credential is never stored."
  repoUrl={REPO_URL}
  gradient="bg-gradient-to-br from-sky-800 via-blue-800 to-indigo-950"
>
  {#snippet logo()}
    <Logo class="hidden size-32 shrink-0 drop-shadow-2xl sm:block lg:size-40" />
  {/snippet}
  {@render children()}
</Shared>
