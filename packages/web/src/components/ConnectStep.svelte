<script lang="ts">
  import { API_URL_HEADER, normalizeApiUrl } from '@pg-mcp/shared';

  import { CREDENTIAL_PLACEHOLDER, MASK, mcpEndpoint } from '../lib/constants';
  import { session } from '../lib/session.svelte';
  import { type ConnectionDetails, headerExamples, oauthExamples } from '../lib/snippets';
  import CopyButton from './CopyButton.svelte';
  import ExampleList from './ExampleList.svelte';

  let reveal = $state(false);

  const hasCredential = $derived(session.credential !== '');
  const apiUrl = $derived(
    normalizeApiUrl(session.apiUrl) !== normalizeApiUrl(session.defaultApiUrl)
      ? normalizeApiUrl(session.apiUrl)
      : undefined,
  );
  const details = (credential: string): ConnectionDetails => ({ credential, apiUrl });

  const realCredential = $derived(session.credential || CREDENTIAL_PLACEHOLDER);
  const shownCredential = $derived(hasCredential && !reveal ? MASK : realCredential);
</script>

<p class="muted mb-4">
  Any agent or IDE that supports remote MCP servers (Streamable HTTP) will work. Add a server with the URL
  below, then authenticate in one of two ways.
</p>

<dl class="mb-5">
  <dt class="eyebrow mb-1">Server URL</dt>
  <dd class="flex items-center gap-2">
    <code class="value">{mcpEndpoint()}</code>
    <CopyButton text={mcpEndpoint()} />
  </dd>
</dl>

<div class="space-y-6">
  {#if session.oauth}
    <section>
      <h3 class="mb-1 font-semibold">Option A: sign in with OAuth</h3>
      <p class="muted">
        For clients that cannot send custom headers, such as ChatGPT or claude.ai connectors. Add the server
        URL only, with no header. When the client asks you to sign in, it opens a page on this server where
        you paste the credential from step 1. Your assistant then receives an encrypted access token, valid
        for 12 hours and renewed automatically.
      </p>
      <p class="muted mt-2">
        If the client offers a choice, pick <strong>automatic (dynamic) client registration</strong>, or leave
        the OAuth client ID and secret empty. Do not enter your mPG credential there: it is only pasted on the
        sign-in page.
      </p>
      <p class="muted mt-2">On the sign-in page, enter:</p>
      <dl class="mt-2 space-y-3">
        {#if apiUrl}
          <div>
            <dt class="eyebrow mb-1">mPG API (change it from the default)</dt>
            <dd class="flex items-center gap-2">
              <code class="value">{apiUrl}</code>
              <CopyButton text={apiUrl} label="Copy API" />
            </dd>
          </div>
        {/if}
        <div>
          <dt class="eyebrow mb-1">Credential</dt>
          <dd class="flex items-center gap-2">
            <code class="value">{shownCredential}</code>
            {#if hasCredential}
              <button type="button" class="btn btn-secondary" onclick={() => (reveal = !reveal)}>
                {reveal ? 'Hide' : 'Show'}
              </button>
            {/if}
            <CopyButton text={realCredential} label="Copy credential" disabled={!hasCredential} />
          </dd>
        </div>
      </dl>
      <details class="mt-3">
        <summary class="link cursor-pointer text-sm">Config examples</summary>
        <div class="mt-3"><ExampleList shown={oauthExamples()} /></div>
      </details>
    </section>
  {/if}

  <section>
    <h3 class="mb-2 font-semibold">{session.oauth ? 'Option B: send a header' : 'Send a header'}</h3>
    <p class="muted mb-3">Send the header{apiUrl ? 's' : ''} below with every request.</p>

    <dl class="space-y-3">
      <div>
        <dt class="eyebrow mb-1">Authorization header</dt>
        <dd class="flex items-center gap-2">
          <code class="value">Authorization: Bearer {shownCredential}</code>
          {#if hasCredential}
            <button type="button" class="btn btn-secondary" onclick={() => (reveal = !reveal)}>
              {reveal ? 'Hide' : 'Show'}
            </button>
          {/if}
          <CopyButton text={`Bearer ${realCredential}`} label="Copy value" disabled={!hasCredential} />
        </dd>
      </div>
      {#if apiUrl}
        <div>
          <dt class="eyebrow mb-1">mPG API header</dt>
          <dd class="flex items-center gap-2">
            <code class="value">{API_URL_HEADER}: {apiUrl}</code>
            <CopyButton text={apiUrl} label="Copy value" />
          </dd>
        </div>
      {/if}
    </dl>

    <details class="mt-3">
      <summary class="link cursor-pointer text-sm">Config examples</summary>
      <div class="mt-3">
        <ExampleList
          shown={headerExamples(details(shownCredential))}
          copy={headerExamples(details(realCredential))}
          copyDisabled={!hasCredential}
        />
      </div>
    </details>

    <p class="alert alert-note mt-5">
      🔒 Treat the credential like a password. To revoke it, remove the device under <em>
        Moje konto → Urządzenia mobilne
      </em> in Moja PG.
    </p>
  </section>
</div>
