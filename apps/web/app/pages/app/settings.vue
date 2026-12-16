<script setup lang="ts">
import { ref, watch } from 'vue';
import { useProfile } from '~/composables/use-profile';
import { useSession } from '~/composables/use-session';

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
  <main>
    <header>
      <h1>Study Settings</h1>
      <nav>
        <NuxtLink to="/">Home</NuxtLink>
      </nav>
    </header>

    <p v-if="sessionPending">Checking session…</p>

    <section v-else-if="!isAuthenticated">
      <p>You need to sign in to edit your study settings.</p>
      <NuxtLink to="/login">Sign In</NuxtLink>
    </section>

    <section v-else>
      <p v-if="profilePending">Loading profile…</p>
      <p v-else-if="error !== null" role="alert">{{ error.message }}</p>

      <form v-else @submit.prevent="handleSave">
        <div>
          <label for="displayName">Display Name</label>
          <input id="displayName" v-model="displayName" type="text" required />
        </div>

        <div>
          <label for="timezone">Timezone</label>
          <input id="timezone" v-model="timezone" type="text" required />
        </div>

        <div>
          <label for="dayCutoff">Day Cutoff Offset (minutes after midnight)</label>
          <input
            id="dayCutoff"
            v-model.number="dayCutoffOffsetMins"
            type="number"
            min="0"
            max="720"
            required
          />
        </div>

        <p v-if="statusMessage !== null">{{ statusMessage }}</p>

        <button type="submit" :disabled="isSaving">
          {{ isSaving ? 'Saving…' : 'Save Settings' }}
        </button>
      </form>

      <button type="button" @click="signOut()">Sign Out</button>
    </section>
  </main>
</template>
