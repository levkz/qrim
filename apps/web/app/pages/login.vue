<script setup lang="ts">
import { ref } from 'vue';
import { useSession } from '~/composables/use-session';

const { isAuthenticated, user, signInWithEmail, signUpWithEmail, signOut } = useSession();

const mode = ref<'signin' | 'signup'>('signin');
const name = ref('');
const email = ref('');
const password = ref('');
const errorMessage = ref<string | null>(null);
const submitting = ref(false);

async function handleSubmit(): Promise<void> {
  errorMessage.value = null;
  submitting.value = true;
  try {
    if (mode.value === 'signin') {
      await signInWithEmail({ email: email.value, password: password.value });
    } else {
      await signUpWithEmail({
        email: email.value,
        password: password.value,
        name: name.value,
      });
    }
    await navigateTo('/app/settings');
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : 'Authentication failed';
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <div class="mx-auto max-w-md py-6">
    <UCard class="bg-surface-card">
      <template #header>
        <div class="flex items-center justify-between gap-2">
          <h1 class="text-xl font-semibold tracking-tight">
            {{ mode === 'signin' ? 'Sign In' : 'Create Account' }}
          </h1>
          <UButton to="/" variant="ghost" color="neutral" size="sm" class="min-h-11">
            Home
          </UButton>
        </div>
      </template>

      <div v-if="isAuthenticated && user" class="space-y-4">
        <p class="text-sm text-zinc-600 dark:text-zinc-300">
          Signed in as <span class="font-medium text-zinc-900 dark:text-zinc-100">{{ user.name }}</span>
          ({{ user.email }}).
        </p>
        <div class="flex flex-wrap gap-3">
          <UButton to="/app/settings" color="primary" class="min-h-11">
            Go to Settings
          </UButton>
          <UButton variant="outline" color="neutral" class="min-h-11" @click="signOut()">
            Sign Out
          </UButton>
        </div>
      </div>

      <form v-else class="space-y-4" @submit.prevent="handleSubmit">
        <UFormField v-if="mode === 'signup'" label="Name" name="name" required>
          <UInput id="name" v-model="name" type="text" required class="w-full" size="lg" />
        </UFormField>

        <UFormField label="Email" name="email" required>
          <UInput id="email" v-model="email" type="email" required class="w-full" size="lg" />
        </UFormField>

        <UFormField label="Password" name="password" required>
          <UInput
            id="password"
            v-model="password"
            type="password"
            minlength="8"
            required
            class="w-full"
            size="lg"
          />
        </UFormField>

        <UAlert
          v-if="errorMessage !== null"
          color="error"
          variant="soft"
          :title="errorMessage"
          role="alert"
        />

        <div class="flex flex-col gap-2 pt-2">
          <UButton
            type="submit"
            color="primary"
            block
            size="lg"
            class="min-h-11"
            :loading="submitting"
            :disabled="submitting"
          >
            {{ submitting ? 'Submitting…' : mode === 'signin' ? 'Sign In' : 'Create Account' }}
          </UButton>

          <UButton
            type="button"
            variant="ghost"
            color="neutral"
            block
            class="min-h-11"
            @click="mode = mode === 'signin' ? 'signup' : 'signin'"
          >
            {{ mode === 'signin' ? 'Need an account? Sign up' : 'Already have an account? Sign in' }}
          </UButton>
        </div>
      </form>
    </UCard>
  </div>
</template>
