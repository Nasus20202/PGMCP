<script lang="ts">
  import Shared from '@mcp-commons/web/components/ConnectStep.svelte';

  import { CREDENTIAL_PLACEHOLDER } from '../lib/constants';
  import { session } from '../lib/session.svelte';
  import { snippetConfig } from '../lib/snippets';

  const apiUrl = $derived(
    session.apiUrl && session.apiUrl !== session.defaultApiUrl ? session.apiUrl : undefined,
  );
</script>

<Shared
  config={snippetConfig}
  credential={session.credential}
  {apiUrl}
  oauth={session.oauth}
  placeholder={CREDENTIAL_PLACEHOLDER}
  labels={{
    apiLabel: 'mPG API (change it from the default)',
    credentialLabel: 'Credential',
  }}
/>
