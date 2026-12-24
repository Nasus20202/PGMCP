<script lang="ts">
  import type { AuthorizeContextResponse } from '@pg-mcp/shared';
  import { onMount } from 'svelte';

  import PageLayout from '../components/PageLayout.svelte';
  import { fetchAuthorizeContext, pairDevice, submitConsent } from '../lib/api';
  import { requestFields } from '../lib/consent';
  import { isPairingLink, resolveCredential } from '../lib/credential';
  import { onLinkClick } from '../lib/router.svelte';

  const query = window.location.search;

  let context = $state<AuthorizeContextResponse>();
  let loadError = $state('');
  let apiUrl = $state('');
  let credential = $state('');
  let error = $state('');
  let busy = $state(false);
  let extracting = $state(false);

  /** A pairing link pasted here is traded for a credential right away, so the user sees what will be sent. */
  async function extract() {
    error = '';
    if (!isPairingLink(credential)) return;
    extracting = true;
    try {
      credential = await pairDevice(credential.trim(), undefined, apiUrl);
    } catch (e) {
      error = e instanceof Error ? e.message : 'Could not pair that link.';
    } finally {
      extracting = false;
    }
  }

  onMount(() => {
    const robots = document.createElement('meta');
    robots.name = 'robots';
    robots.content = 'noindex';
    document.head.append(robots);

    fetchAuthorizeContext<AuthorizeContextResponse>(query).then(
      (loaded) => {
        context = loaded;
        apiUrl = loaded.defaultApiUrl;
      },
      (e: unknown) => {
        loadError = e instanceof Error ? e.message : 'Invalid authorization request.';
      },
    );
    return () => robots.remove();
  });

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    busy = true;
    error = '';
    try {
      const resolved = await resolveCredential(credential, (link) => pairDevice(link, undefined, apiUrl));
      window.location.assign(await submitConsent({ ...requestFields(query), apiUrl, credential: resolved }));
    } catch (e) {
      error = e instanceof Error ? e.message : 'Something went wrong.';
      busy = false;
    }
  }
</script>

<PageLayout>
  <section class="card mx-auto max-w-2xl">
    {#if loadError}
      <h2 class="text-xl font-semibold tracking-tight">Cannot connect</h2>
      <p class="alert alert-error" role="alert">{loadError}</p>
      <a class="link mt-4 inline-block" href="/" onclick={onLinkClick}>Back to setup</a>
    {:else if !context}
      <div class="skeleton" aria-busy="true"></div>
    {:else}
      <h2 class="text-xl font-semibold tracking-tight">Connect your Moja PG account</h2>
      <p class="muted mt-1">
        <code>{context.redirectHost}</code> wants to read your grades, timetable and messages through this server,
        as you.
      </p>

      <h3 class="eyebrow mt-5">How do I get a credential?</h3>
      <ol class="muted mt-2 list-decimal space-y-2 pl-5">
        <li>
          On the <a class="link" href="/" target="_blank" rel="noopener">setup page</a>, pair a device (QR
          code or browser sign-in).
        </li>
        <li>
          Copy the credential it shows (starts with <code>pgc1.</code>) and paste it below, or paste the
          pairing link from the QR code or the browser sign-in (<code>mojapg://…</code>,
          <code>mobilepg://…</code>): it is paired automatically.
        </li>
      </ol>

      {#if error}<p class="alert alert-error" role="alert">{error}</p>{/if}

      <form class="mt-5 space-y-4" onsubmit={submit}>
        <label class="block space-y-1">
          <span class="eyebrow">mPG API</span>
          <input class="input" type="url" required spellcheck="false" bind:value={apiUrl} />
        </label>
        <label class="block space-y-1">
          <span class="eyebrow">Credential or pairing link</span>
          <input
            class="input"
            type="password"
            autocomplete="off"
            spellcheck="false"
            placeholder="pgc1.… or mobilepg://connect?…"
            bind:value={credential}
            oninput={extract}
          />
        </label>
        {#if extracting}<p class="muted text-xs">Pairing the device…</p>{/if}
        <button class="btn btn-primary w-full py-2" type="submit" disabled={busy || extracting}>
          Allow access
        </button>
      </form>
      <p class="alert alert-note">
        🔒 The credential is checked against mPG, then sealed into an encrypted access token for your
        assistant. This server stores nothing.
      </p>
    {/if}
  </section>
</PageLayout>
