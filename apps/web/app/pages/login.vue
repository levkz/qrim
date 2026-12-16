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
  <main>
    <header>
      <h1>{{ mode === 'signin' ? 'Sign In' : 'Create Account' }}</h1>
      <nav>
        <NuxtLink to="/">Home</NuxtLink>
      </nav>
    </header>

    <section v-if="isAuthenticated && user">
      <p>Signed in as {{ user.name }} ({{ user.email }}).</p>
      <NuxtLink to="/app/settings">Go to Settings</NuxtLink>
      <button type="button" @click="signOut()">Sign Out</button>
    </section>

    <form v-else @submit.prevent="handleSubmit">
      <div v-if="mode === 'signup'">
        <label for="name">Name</label>
        <input id="name" v-model="name" type="text" required />
      </div>

      <div>
        <label for="email">Email</label>
        <input id="email" v-model="email" type="email" required />
      </div>

      <div>
        <label for="password">Password</label>
        <input id="password" v-model="password" type="password" minlength="8" required />
      </div>

      <p v-if="errorMessage !== null" role="alert">{{ errorMessage }}</p>

      <button type="submit" :disabled="submitting">
        {{ submitting ? 'Submitting…' : mode === 'signin' ? 'Sign In' : 'Create Account' }}
      </button>

      <button
        type="button"
        @click="mode = mode === 'signin' ? 'signup' : 'signin'"
      >
        {{ mode === 'signin' ? 'Need an account? Sign up' : 'Already have an account? Sign in' }}
      </button>
    </form>
  </main>
</template>
