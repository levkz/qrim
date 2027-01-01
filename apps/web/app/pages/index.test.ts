import { mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { computed, ref } from 'vue';
import IndexPage from './index.vue';

const mockIsAuthenticated = ref(false);

vi.mock('~/composables/use-session', () => ({
  useSession: () => ({
    user: computed(() =>
      mockIsAuthenticated.value ? { id: 'u1', email: 'a@b.test', name: 'Alex' } : null,
    ),
    isAuthenticated: computed(() => mockIsAuthenticated.value),
    isPending: computed(() => false),
    signInWithEmail: vi.fn(),
    signUpWithEmail: vi.fn(),
    signOut: vi.fn(),
  }),
}));

const UButtonStub = {
  template: '<a :href="to" :class="$attrs.class"><slot /></a>',
  props: ['to', 'variant', 'color', 'size'],
};

const UCardStub = {
  template: '<article><slot /></article>',
};

function mountIndex() {
  return mount(IndexPage, {
    global: {
      stubs: {
        UButton: UButtonStub,
        UCard: UCardStub,
      },
    },
  });
}

describe('/ landing page', () => {
  beforeEach(() => {
    mockIsAuthenticated.value = false;
  });

  it('renders editorial landing copy without nested <main> or raw debug output', () => {
    const wrapper = mountIndex();

    expect(wrapper.find('main').exists()).toBe(false);
    expect(wrapper.find('pre').exists()).toBe(false);
    expect(wrapper.text()).not.toContain('Toggle Compose');
    expect(wrapper.text()).not.toContain('Open Intro Theory');
    expect(wrapper.text()).not.toContain('API Capabilities');
    expect(wrapper.text()).toContain(
      'Structured courses, spaced repetition, and personal notes in one calm workspace.',
    );

    const links = wrapper.findAll('a');
    const hrefs = links.map((link) => link.attributes('href'));
    expect(hrefs).toContain('/login');
    expect(hrefs).toContain('/courses');
    expect(hrefs).toContain('/app');
    for (const link of links) {
      expect(link.classes()).toContain('min-h-11');
    }
  });

  it('routes primary CTA directly to /app when authenticated', () => {
    mockIsAuthenticated.value = true;
    const wrapper = mountIndex();

    const primaryCta = wrapper
      .findAll('a')
      .find((link) => link.text().trim() === 'Open Study Workspace');
    expect(primaryCta).toBeDefined();
    expect(primaryCta?.attributes('href')).toBe('/app');
  });
});
