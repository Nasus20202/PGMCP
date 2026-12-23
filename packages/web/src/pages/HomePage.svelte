<script lang="ts">
  import AgentSetup from '@mcp-commons/web/components/AgentSetup.svelte';
  import Step from '@mcp-commons/web/components/Step.svelte';
  import ToolList from '@mcp-commons/web/components/ToolList.svelte';
  import { agentPrompt } from '@mcp-commons/web/lib/snippets.ts';
  import { onMount } from 'svelte';

  import ConnectStep from '../components/ConnectStep.svelte';
  import PageLayout from '../components/PageLayout.svelte';
  import TokenStep from '../components/TokenStep.svelte';
  import { fetchTools } from '../lib/api';
  import { loadDefaultApi, session } from '../lib/session.svelte';
  import { snippetConfig } from '../lib/snippets';

  onMount(() => {
    loadDefaultApi().catch(() => {
      // the API field stays empty; the user can type the mPG API's URL
    });
  });

  const prompt = $derived(
    agentPrompt(snippetConfig, {
      apiUrl: session.apiUrl && session.apiUrl !== session.defaultApiUrl ? session.apiUrl : undefined,
    }),
  );
</script>

<PageLayout>
  <Step n={1} title="Connect your Moja PG account">
    <TokenStep />
  </Step>
  <Step n={2} title="Add it to your agent">
    <AgentSetup config={snippetConfig} {prompt} />
    <div class="my-8 flex items-center gap-3 text-xs tracking-wide text-slate-500 uppercase">
      <span class="h-px flex-1 bg-slate-200 dark:bg-slate-700"></span>
      or add it by hand
      <span class="h-px flex-1 bg-slate-200 dark:bg-slate-700"></span>
    </div>
    <ConnectStep />
  </Step>
  <Step n={3} title="What your agent can do"><ToolList {fetchTools} /></Step>
</PageLayout>
