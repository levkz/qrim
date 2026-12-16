import { useQueryClient } from '@tanstack/vue-query';
import { type ComputedRef, computed } from 'vue';
import { useAuthClient } from '~/lib/auth-client';
import { queryKeys } from '~/queries/keys';

export type SessionUser = {
  id: string;
  email: string;
  name: string;
};

export type SignInInput = {
  email: string;
  password: string;
};

export type SignUpInput = {
  email: string;
  password: string;
  name: string;
};

export type UseSessionReturn = {
  user: ComputedRef<SessionUser | null>;
  isAuthenticated: ComputedRef<boolean>;
  isPending: ComputedRef<boolean>;
  signInWithEmail: (input: SignInInput) => Promise<void>;
  signUpWithEmail: (input: SignUpInput) => Promise<void>;
  signOut: () => Promise<void>;
};

/**
 * Thin session composable wrapping Better Auth (`useSession`, email sign-in/up, sign-out).
 */
export function useSession(): UseSessionReturn {
  const authClient = useAuthClient();
  const queryClient = useQueryClient();
  const sessionState = authClient.useSession();

  const user = computed<SessionUser | null>(() => {
    const current = sessionState.value.data?.user;
    if (!current) {
      return null;
    }
    return {
      id: current.id,
      email: current.email,
      name: current.name,
    };
  });

  async function signInWithEmail(input: SignInInput): Promise<void> {
    const result = await authClient.signIn.email({
      email: input.email,
      password: input.password,
    });
    if (result.error) {
      throw new Error(result.error.message ?? 'Sign in failed');
    }
    await queryClient.invalidateQueries({ queryKey: queryKeys.me.all });
  }

  async function signUpWithEmail(input: SignUpInput): Promise<void> {
    const result = await authClient.signUp.email({
      email: input.email,
      password: input.password,
      name: input.name,
    });
    if (result.error) {
      throw new Error(result.error.message ?? 'Sign up failed');
    }
    await queryClient.invalidateQueries({ queryKey: queryKeys.me.all });
  }

  async function signOut(): Promise<void> {
    const result = await authClient.signOut();
    if (result.error) {
      throw new Error(result.error.message ?? 'Sign out failed');
    }
    await queryClient.removeQueries({ queryKey: queryKeys.me.all });
  }

  return {
    user,
    isAuthenticated: computed(() => user.value !== null),
    isPending: computed(() => sessionState.value.isPending),
    signInWithEmail,
    signUpWithEmail,
    signOut,
  };
}
