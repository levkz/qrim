import type { CreatePatInput, CreatePatResponse, PersonalAccessToken } from '@qrim/shared';
import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';
import ApiTokensCard from './ApiTokensCard.vue';

const tokensRef = ref<PersonalAccessToken[]>([]);
const isPendingRef = ref(false);
const errorRef = ref<Error | null>(null);
const isCreatingRef = ref(false);
const isRevokingRef = ref(false);

const mockCreateToken = vi.fn<(input: CreatePatInput) => Promise<CreatePatResponse>>();
const mockRevokeToken = vi.fn<(id: string) => Promise<void>>();
const mockRefetch = vi.fn();

vi.mock('~/composables/use-tokens', () => ({
  useTokens: () => ({
    tokens: tokensRef,
    isPending: isPendingRef,
    error: errorRef,
    isCreating: isCreatingRef,
    isRevoking: isRevokingRef,
    createToken: mockCreateToken,
    revokeToken: mockRevokeToken,
    refetch: mockRefetch,
  }),
}));

const mountOptions = {
  global: {
    stubs: {
      UCard: { template: '<div class="u-card"><slot /></div>' },
      UButton: {
        props: ['type', 'disabled', 'loading'],
        template: '<button :type="type || \'button\'" :disabled="disabled"><slot /></button>',
      },
      UBadge: { template: '<span class="u-badge"><slot /></span>' },
      UFormField: {
        props: ['label'],
        template: '<div class="u-form-field"><label>{{ label }}</label><slot /></div>',
      },
      UInput: {
        props: ['modelValue', 'id', 'placeholder', 'type'],
        template:
          '<input :id="id" :type="type || \'text\'" :placeholder="placeholder" :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />',
      },
      UAlert: {
        props: ['title'],
        template: '<div role="alert" class="u-alert">{{ title }}<slot name="actions" /></div>',
      },
    },
  },
};

const sampleToken: PersonalAccessToken = {
  id: '01941234-0000-7000-8000-000000000010',
  name: 'CLI Import',
  prefix: 'qrim_pat_xyz9',
  scopes: ['decks:read', 'decks:write'],
  lastUsedAt: null,
  expiresAt: '2027-04-01T00:00:00.000Z',
  revokedAt: null,
  createdAt: '2027-01-01T00:00:00.000Z',
};

describe('ApiTokensCard component', () => {
  beforeEach(() => {
    tokensRef.value = [];
    isPendingRef.value = false;
    errorRef.value = null;
    isCreatingRef.value = false;
    isRevokingRef.value = false;
    mockCreateToken.mockReset();
    mockRevokeToken.mockReset();
    mockRefetch.mockReset();
  });

  it('renders loading, error, and empty states', async () => {
    isPendingRef.value = true;
    const loadingWrapper = mount(ApiTokensCard, mountOptions);
    expect(loadingWrapper.find('[data-testid="tokens-loading"]').exists()).toBe(true);

    isPendingRef.value = false;
    errorRef.value = new Error('Network error');
    const errorWrapper = mount(ApiTokensCard, mountOptions);
    expect(errorWrapper.find('[data-testid="tokens-error"]').text()).toContain('Network error');
    await errorWrapper.find('[data-testid="tokens-error"] button').trigger('click');
    expect(mockRefetch).toHaveBeenCalledTimes(1);

    errorRef.value = null;
    const emptyWrapper = mount(ApiTokensCard, mountOptions);
    expect(emptyWrapper.find('[data-testid="tokens-empty"]').exists()).toBe(true);
  });

  it('creates a token, reveals the secret once with copy + dismiss, and revokes with confirmation', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    mockCreateToken.mockResolvedValueOnce({
      token: sampleToken,
      plaintextToken: 'qrim_pat_xyz9_one_time_secret',
    });
    mockRevokeToken.mockResolvedValueOnce(undefined);

    const wrapper = mount(ApiTokensCard, mountOptions);

    // Open create form and submit
    await wrapper.find('[data-testid="open-create-token"]').trigger('click');
    await wrapper.find('input#tokenName').setValue('CLI Import');
    await wrapper.find('[data-scope="decks:write"]').trigger('click');
    await wrapper.find('[data-testid="create-token-form"]').trigger('submit');
    await flushPromises();

    expect(mockCreateToken).toHaveBeenCalledWith({
      name: 'CLI Import',
      scopes: ['decks:read', 'srs:read', 'decks:write'],
      expiresInDays: 90,
    });

    // One-time secret reveal
    const banner = wrapper.find('[data-testid="revealed-token-banner"]');
    expect(banner.exists()).toBe(true);
    expect(wrapper.find('[data-testid="revealed-token-value"]').text()).toContain(
      'qrim_pat_xyz9_one_time_secret',
    );

    await wrapper.find('[data-testid="copy-token-button"]').trigger('click');
    await flushPromises();
    expect(writeText).toHaveBeenCalledWith('qrim_pat_xyz9_one_time_secret');
    expect(wrapper.find('[data-testid="copy-token-button"]').text()).toBe('Copied');

    await wrapper.find('[data-testid="dismiss-token-button"]').trigger('click');
    expect(wrapper.find('[data-testid="revealed-token-banner"]').exists()).toBe(false);

    // Render token in list and revoke with inline confirmation
    tokensRef.value = [sampleToken];
    await flushPromises();
    expect(wrapper.find('[data-testid="tokens-list"]').text()).toContain('CLI Import');
    expect(wrapper.find('[data-testid="tokens-list"]').text()).toContain('qrim_pat_xyz9');

    await wrapper.find('[data-testid="revoke-token-button"]').trigger('click');
    expect(mockRevokeToken).not.toHaveBeenCalled();

    await wrapper.find('[data-testid="confirm-revoke-token"]').trigger('click');
    await flushPromises();
    expect(mockRevokeToken).toHaveBeenCalledWith(sampleToken.id);
  });
});
