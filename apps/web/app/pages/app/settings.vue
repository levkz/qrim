<script setup lang="ts">
import { ref, watch } from 'vue';
import ApiTokensCard from '~/components/settings/ApiTokensCard.vue';
import { useProfile } from '~/composables/use-profile';
import { useSession } from '~/composables/use-session';

definePageMeta({
  layout: 'app',
});

const { isAuthenticated, isPending: sessionPending, signOut } = useSession();
const { profile, isPending: profilePending, isSaving, error, updateProfile } = useProfile();

const displayName = ref('');
const timezone = ref('UTC');
const dayCutoffOffsetMins = ref(240);
const statusMessage = ref<string | null>(null);

watch(
  profile,
  (next) => {
    if (!next) {
      return;
    }
    displayName.value = next.displayName;
    timezone.value = next.timezone;
    dayCutoffOffsetMins.value = next.dayCutoffOffsetMins;
  },
  { immediate: true },
);

async function handleSave(): Promise<void> {
  statusMessage.value = null;
  await updateProfile({
    displayName: displayName.value,
    timezone: timezone.value,
    dayCutoffOffsetMins: Number(dayCutoffOffsetMins.value),
  });
  statusMessage.value = 'Profile saved.';
}
</script>

<template>
  <div class="mx-auto max-w-2xl space-y-6">
    <div class="flex items-center justify-between gap-4">
      <h1 class="text-2xl font-semibold tracking-tight">Study Settings</h1>
      <UButton to="/" variant="ghost" color="neutral" class="min-h-11">
        Home
      </UButton>
    </div>

    <UCard v-if="sessionPending" class="bg-surface-card">
      <p class="text-sm text-zinc-500">Checking session…</p>
    </UCard>

    <UCard v-else-if="!isAuthenticated" class="bg-surface-card">
      <div class="space-y-4">
        <p class="text-sm text-zinc-600 dark:text-zinc-300">
          You need to sign in to edit your study settings.
        </p>
        <UButton to="/login" color="primary" class="min-h-11">
          Sign In
        </UButton>
      </div>
    </UCard>

    <UCard v-else class="bg-surface-card">
      <p v-if="profilePending" class="text-sm text-zinc-500">Loading profile…</p>
      <UAlert
        v-else-if="error !== null"
        color="error"
        variant="soft"
        :title="error.message"
        role="alert"
      />

      <form v-else class="space-y-5" @submit.prevent="handleSave">
        <UFormField label="Display Name" name="displayName" required>
          <UInput
            id="displayName"
            v-model="displayName"
            type="text"
            required
            class="w-full"
            size="lg"
          />
        </UFormField>

        <UFormField label="Timezone" name="timezone" required>
          <UInput id="timezone" v-model="timezone" type="text" required class="w-full" size="lg" />
        </UFormField>

        <UFormField
          label="Day Cutoff Offset (minutes after midnight)"
          name="dayCutoff"
          required
        >
          <UInput
            id="dayCutoff"
            v-model.number="dayCutoffOffsetMins"
            type="number"
            min="0"
            max="720"
            required
            class="w-full"
            size="lg"
          />
        </UFormField>

        <UAlert
          v-if="statusMessage !== null"
          color="success"
          variant="soft"
          :title="statusMessage"
        />

        <div class="flex flex-wrap items-center justify-between gap-3 pt-2">
          <UButton
            type="submit"
            color="primary"
            class="min-h-11"
            :loading="isSaving"
            :disabled="isSaving"
          >
            {{ isSaving ? 'Saving…' : 'Save Settings' }}
          </UButton>

          <UButton
            type="button"
            variant="outline"
            color="neutral"
            class="min-h-11"
            @click="signOut()"
          >
            Sign Out
          </UButton>
        </div>
      </form>
    </UCard>

    <ApiTokensCard v-if="!sessionPending && isAuthenticated" />
  </div>
</template>
