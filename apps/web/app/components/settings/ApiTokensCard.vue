<script setup lang="ts">
import { PAT_SCOPES, type PatScope } from '@qrim/shared';
import { ref } from 'vue';
import { useTokens } from '~/composables/use-tokens';

const { tokens, isPending, error, isCreating, isRevoking, createToken, revokeToken, refetch } =
  useTokens();

const isFormOpen = ref(false);
const tokenName = ref('');
const selectedScopes = ref<PatScope[]>(['decks:read', 'srs:read']);
const expiryOption = ref<'never' | '30' | '90' | '365'>('90');
const formError = ref<string | null>(null);
const actionError = ref<string | null>(null);

const revealedSecret = ref<{
  tokenId: string;
  name: string;
  plaintextToken: string;
} | null>(null);
const copiedSecret = ref(false);

const confirmingRevokeId = ref<string | null>(null);

const EXPIRY_OPTIONS: ReadonlyArray<{ value: 'never' | '30' | '90' | '365'; label: string }> = [
  { value: 'never', label: 'No expiration' },
  { value: '30', label: '30 days' },
  { value: '90', label: '90 days' },
  { value: '365', label: '1 year' },
];

function toggleScope(scope: PatScope): void {
  if (selectedScopes.value.includes(scope)) {
    selectedScopes.value = selectedScopes.value.filter((item) => item !== scope);
  } else {
    selectedScopes.value = [...selectedScopes.value, scope];
  }
}

function openCreateForm(): void {
  formError.value = null;
  actionError.value = null;
  isFormOpen.value = true;
}

function cancelCreateForm(): void {
  isFormOpen.value = false;
  formError.value = null;
}

async function handleCreate(): Promise<void> {
  formError.value = null;
  actionError.value = null;

  const trimmedName = tokenName.value.trim();
  if (trimmedName.length === 0) {
    formError.value = 'Token name is required.';
    return;
  }
  if (selectedScopes.value.length === 0) {
    formError.value = 'Select at least one scope.';
    return;
  }

  const expiresInDays =
    expiryOption.value === 'never' ? undefined : Number.parseInt(expiryOption.value, 10);

  try {
    const response = await createToken({
      name: trimmedName,
      scopes: selectedScopes.value,
      ...(expiresInDays !== undefined ? { expiresInDays } : {}),
    });
    revealedSecret.value = {
      tokenId: response.token.id,
      name: response.token.name,
      plaintextToken: response.plaintextToken,
    };
    copiedSecret.value = false;
    tokenName.value = '';
    isFormOpen.value = false;
  } catch (err) {
    formError.value = err instanceof Error ? err.message : 'Failed to create token.';
  }
}

async function copySecret(): Promise<void> {
  if (!revealedSecret.value) {
    return;
  }
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      await navigator.clipboard.writeText(revealedSecret.value.plaintextToken);
      copiedSecret.value = true;
    }
  } catch {
    actionError.value = 'Could not copy automatically. Please copy the token manually.';
  }
}

function dismissSecret(): void {
  revealedSecret.value = null;
  copiedSecret.value = false;
}

async function confirmRevoke(id: string): Promise<void> {
  actionError.value = null;
  try {
    await revokeToken(id);
    if (confirmingRevokeId.value === id) {
      confirmingRevokeId.value = null;
    }
    if (revealedSecret.value?.tokenId === id) {
      dismissSecret();
    }
  } catch (err) {
    actionError.value = err instanceof Error ? err.message : 'Failed to revoke token.';
  }
}

function formatDate(iso: string | null): string {
  if (!iso) {
    return 'Never';
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return date.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}
</script>

<template>
  <UCard class="bg-surface-card">
    <div class="space-y-5">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div class="space-y-1">
          <h2 class="text-lg font-semibold tracking-tight">Personal Access Tokens</h2>
          <p class="text-sm text-zinc-600 dark:text-zinc-400">
            Create scoped tokens for CLI tools, scripts, and external integrations.
          </p>
        </div>

        <UButton
          v-if="!isFormOpen"
          type="button"
          color="primary"
          variant="soft"
          class="min-h-11"
          data-testid="open-create-token"
          @click="openCreateForm"
        >
          New Token
        </UButton>
      </div>

      <div
        v-if="revealedSecret !== null"
        role="status"
        class="rounded-lg border border-amber-500/40 bg-surface-subtle p-4 space-y-3"
        data-testid="revealed-token-banner"
      >
        <div class="space-y-1">
          <p class="text-sm font-semibold text-amber-800 dark:text-amber-300">
            Copy "{{ revealedSecret.name }}" now — you will not be able to view this token again.
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <code
            class="flex-1 break-all rounded bg-white px-3 py-2 font-mono text-xs text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100"
            data-testid="revealed-token-value"
          >
            {{ revealedSecret.plaintextToken }}
          </code>

          <UButton
            type="button"
            color="primary"
            class="min-h-11"
            data-testid="copy-token-button"
            @click="copySecret"
          >
            {{ copiedSecret ? 'Copied' : 'Copy' }}
          </UButton>

          <UButton
            type="button"
            color="neutral"
            variant="ghost"
            class="min-h-11"
            data-testid="dismiss-token-button"
            @click="dismissSecret"
          >
            Done
          </UButton>
        </div>
      </div>

      <UAlert
        v-if="actionError !== null"
        color="error"
        variant="soft"
        :title="actionError"
        role="alert"
      />

      <form
        v-if="isFormOpen"
        class="space-y-4 rounded-lg border border-zinc-200 p-4 dark:border-zinc-800"
        data-testid="create-token-form"
        @submit.prevent="handleCreate"
      >
        <UFormField label="Token Name" name="tokenName" required>
          <UInput
            id="tokenName"
            v-model="tokenName"
            type="text"
            placeholder="e.g. CLI import script"
            maxlength="100"
            class="w-full"
            size="lg"
          />
        </UFormField>

        <div class="space-y-2">
          <p class="text-sm font-medium">Scopes</p>
          <div class="flex flex-wrap gap-2">
            <UButton
              v-for="scope in PAT_SCOPES"
              :key="scope"
              type="button"
              size="sm"
              class="min-h-11 font-mono text-xs"
              :variant="selectedScopes.includes(scope) ? 'solid' : 'outline'"
              :color="selectedScopes.includes(scope) ? 'primary' : 'neutral'"
              :aria-pressed="selectedScopes.includes(scope)"
              :data-scope="scope"
              @click="toggleScope(scope)"
            >
              {{ scope }}
            </UButton>
          </div>
        </div>

        <div class="space-y-2">
          <p class="text-sm font-medium">Expiration</p>
          <div class="flex flex-wrap gap-2">
            <UButton
              v-for="opt in EXPIRY_OPTIONS"
              :key="opt.value"
              type="button"
              size="sm"
              class="min-h-11"
              :variant="expiryOption === opt.value ? 'solid' : 'outline'"
              :color="expiryOption === opt.value ? 'primary' : 'neutral'"
              :aria-pressed="expiryOption === opt.value"
              @click="expiryOption = opt.value"
            >
              {{ opt.label }}
            </UButton>
          </div>
        </div>

        <UAlert
          v-if="formError !== null"
          color="error"
          variant="soft"
          :title="formError"
          role="alert"
        />

        <div class="flex flex-wrap items-center gap-3 pt-1">
          <UButton
            type="submit"
            color="primary"
            class="min-h-11"
            :loading="isCreating"
            :disabled="isCreating"
            data-testid="submit-create-token"
          >
            {{ isCreating ? 'Creating…' : 'Create Token' }}
          </UButton>

          <UButton
            type="button"
            variant="ghost"
            color="neutral"
            class="min-h-11"
            :disabled="isCreating"
            @click="cancelCreateForm"
          >
            Cancel
          </UButton>
        </div>
      </form>

      <div v-if="isPending" class="py-2 text-sm text-zinc-500" data-testid="tokens-loading">
        Loading personal access tokens…
      </div>

      <UAlert
        v-else-if="error !== null"
        color="error"
        variant="soft"
        :title="error.message"
        role="alert"
        data-testid="tokens-error"
      >
        <template #actions>
          <UButton type="button" size="sm" variant="outline" class="min-h-11" @click="refetch()">
            Retry
          </UButton>
        </template>
      </UAlert>

      <div
        v-else-if="tokens.length === 0"
        class="rounded-lg bg-surface-subtle p-4 text-sm text-zinc-600 dark:text-zinc-400"
        data-testid="tokens-empty"
      >
        No personal access tokens yet. Create one to authenticate scripts or external tools.
      </div>

      <ul v-else class="divide-y divide-zinc-200 dark:divide-zinc-800" data-testid="tokens-list">
        <li
          v-for="token in tokens"
          :key="token.id"
          class="flex flex-col gap-3 py-4 first:pt-0 last:pb-0"
          :data-token-id="token.id"
        >
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div class="space-y-1">
              <div class="flex flex-wrap items-center gap-2">
                <span class="font-medium">{{ token.name }}</span>
                <code class="rounded bg-surface-subtle px-2 py-0.5 font-mono text-xs">
                  {{ token.prefix }}…
                </code>
                <UBadge v-if="token.revokedAt !== null" color="error" variant="soft" size="sm">
                  Revoked
                </UBadge>
              </div>

              <p class="text-xs text-zinc-500 dark:text-zinc-400">
                Created {{ formatDate(token.createdAt) }}
                · Last used {{ formatDate(token.lastUsedAt) }}
                · Expires {{ token.expiresAt ? formatDate(token.expiresAt) : 'Never' }}
              </p>

              <div class="flex flex-wrap gap-1.5 pt-1">
                <UBadge
                  v-for="scope in token.scopes"
                  :key="scope"
                  color="neutral"
                  variant="subtle"
                  size="sm"
                  class="font-mono text-xs"
                >
                  {{ scope }}
                </UBadge>
              </div>
            </div>

            <div v-if="token.revokedAt === null" class="flex flex-wrap items-center gap-2">
              <template v-if="confirmingRevokeId === token.id">
                <UButton
                  type="button"
                  color="error"
                  size="sm"
                  class="min-h-11"
                  :loading="isRevoking"
                  :disabled="isRevoking"
                  data-testid="confirm-revoke-token"
                  @click="confirmRevoke(token.id)"
                >
                  Confirm Revoke
                </UButton>
                <UButton
                  type="button"
                  color="neutral"
                  variant="ghost"
                  size="sm"
                  class="min-h-11"
                  :disabled="isRevoking"
                  @click="confirmingRevokeId = null"
                >
                  Cancel
                </UButton>
              </template>
              <UButton
                v-else
                type="button"
                color="error"
                variant="outline"
                size="sm"
                class="min-h-11"
                data-testid="revoke-token-button"
                @click="confirmingRevokeId = token.id"
              >
                Revoke
              </UButton>
            </div>
          </div>
        </li>
      </ul>
    </div>
  </UCard>
</template>
