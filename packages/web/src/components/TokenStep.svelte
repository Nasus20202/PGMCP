<script lang="ts">
  import { parsePairingLink } from '@pg-mcp/shared';

  import { checkCredential, pairDevice } from '../lib/api';
  import { casConnectUrl } from '../lib/constants';
  import { session } from '../lib/session.svelte';
  import CopyButton from './CopyButton.svelte';
  import QRDropzone from './QRDropzone.svelte';

  type Tab = 'qr' | 'browser' | 'paste';

  let tab = $state<Tab>('qr');
  let link = $state('');
  let pasted = $state('');
  let tid = $state('');
  let error = $state('');
  let busy = $state(false);

  const connectUrl = $derived(tid ? casConnectUrl(session.apiUrl || session.defaultApiUrl, tid) : '');

  function newTid() {
    const alphabet = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXTZabcdefghiklmnopqrstuvwxyz';
    let value = '';
    for (let i = 0; i < 40; i += 1) value += alphabet[Math.floor(Math.random() * alphabet.length)];
    tid = value;
  }

  async function pair(text: string) {
    error = '';
    if (!parsePairingLink(text)) {
      error = 'That is not an mPG pairing link. Scan the QR code or copy the mobilepg:// link.';
      return;
    }
    busy = true;
    try {
      session.credential = await pairDevice(text.trim());
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    } finally {
      busy = false;
    }
  }

  async function check() {
    error = '';
    busy = true;
    try {
      await checkCredential(pasted.trim());
      session.credential = pasted.trim();
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    } finally {
      busy = false;
    }
  }

  const openConnect = () => {
    newTid();
    window.open(casConnectUrl(session.apiUrl || session.defaultApiUrl, tid), '_blank', 'noopener');
  };
</script>

<div class="space-y-4">
  <label class="block">
    <span class="eyebrow mb-1 block">mPG API</span>
    <input class="input" type="url" spellcheck="false" bind:value={session.apiUrl} />
  </label>

  <div class="tabs" role="tablist">
    <button
      role="tab"
      aria-selected={tab === 'qr'}
      class="tab"
      class:tab-active={tab === 'qr'}
      onclick={() => (tab = 'qr')}
    >
      QR screenshot
    </button>
    <button
      role="tab"
      aria-selected={tab === 'browser'}
      class="tab"
      class:tab-active={tab === 'browser'}
      onclick={() => (tab = 'browser')}
    >
      Browser sign-in
    </button>
    <button
      role="tab"
      aria-selected={tab === 'paste'}
      class="tab"
      class:tab-active={tab === 'paste'}
      onclick={() => (tab = 'paste')}
    >
      Paste a credential
    </button>
  </div>

  {#if tab === 'qr'}
    <ol class="muted list-decimal space-y-2 pl-5">
      <li>
        Open <a class="link" href="https://moja.pg.edu.pl/auth/account" target="_blank" rel="noreferrer">
          Moje konto
        </a> in Moja PG and sign in.
      </li>
      <li>On the <strong>Urządzenia mobilne</strong> tab choose <strong>Dodaj nowe urządzenie</strong>.</li>
      <li>
        Take a screenshot of the QR code and drop, paste (<kbd class="kbd">Ctrl</kbd>+<kbd class="kbd">
          V
        </kbd>) or pick it here.
      </li>
    </ol>
    <QRDropzone active={tab === 'qr'} onText={pair} onError={(message: string) => (error = message)} />
    <p class="mt-2 text-xs text-slate-500">
      The image is decoded in your browser and never uploaded. Only the one-time pairing key is sent to this
      server to obtain your credential.
    </p>
  {:else if tab === 'browser'}
    <ol class="muted list-decimal space-y-2 pl-5">
      <li>
        <button class="btn btn-primary" onclick={openConnect} disabled={!session.apiUrl}>
          Open mPG sign-in ↗
        </button>
      </li>
      <li>Sign in with your university account and allow the mPG app access.</li>
      <li>
        The page shows a <strong>Wróć do aplikacji</strong> button linking to
        <code>mobilepg://connect?…</code>. Right-click it, choose <strong>Copy link address</strong>, and
        paste it below.
      </li>
    </ol>
    {#if connectUrl}
      <p class="muted text-xs break-all">
        Session: <code>{connectUrl}</code>
        <CopyButton text={connectUrl} label="Copy" />
      </p>
    {/if}
    <textarea
      rows="2"
      class="input mt-3"
      placeholder="mobilepg://connect?tid=…&n=…"
      spellcheck="false"
      bind:value={link}
      oninput={() => link.trim() && pair(link)}></textarea>
  {:else}
    <p class="muted">
      If you already paired a device, paste the credential this server gave you (<code>pgc1.…</code>).
    </p>
    <label class="block">
      <span class="eyebrow mb-1 block">Credential</span>
      <input
        class="input"
        type="password"
        autocomplete="off"
        spellcheck="false"
        placeholder="pgc1.…"
        bind:value={pasted}
      />
    </label>
    <button class="btn btn-primary mt-3" onclick={check} disabled={busy || !pasted.trim()}>
      {busy ? 'Checking…' : 'Check credential'}
    </button>
  {/if}

  {#if error}<p class="alert alert-error" role="alert">{error}</p>{/if}
  {#if session.credential}<p class="alert alert-success">
      ✓ Credential ready, continue with the next step.
    </p>{/if}
</div>
