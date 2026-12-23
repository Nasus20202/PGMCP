<script lang="ts">
  import { pageTitles, Route, routeOf } from '@mcp-commons/web/lib/route.ts';
  import { router } from '@mcp-commons/web/lib/router.svelte.ts';

  import ConnectPage from './pages/ConnectPage.svelte';
  import HomePage from './pages/HomePage.svelte';
  import NotFoundPage from './pages/NotFoundPage.svelte';

  const pageTitle = pageTitles('Moja PG MCP');

  // The Worker serves this app for every unknown path, so the path alone decides the page.
  const route = $derived(routeOf(router.path));

  $effect(() => {
    document.title = pageTitle(router.path);
  });
</script>

{#if route === Route.Home}
  <HomePage />
{:else if route === Route.Connect}
  <ConnectPage />
{:else}
  <NotFoundPage />
{/if}
