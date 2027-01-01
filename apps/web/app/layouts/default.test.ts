import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import DefaultLayout from './default.vue';

const NuxtLinkStub = {
  template: '<a :href="to"><slot /></a>',
  props: ['to'],
};

const UButtonStub = {
  template: '<a :href="to" :class="$attrs.class"><slot /></a>',
  props: ['to', 'variant', 'color'],
};

describe('layouts/default.vue', () => {
  it('renders a single main landmark and links Workspace to /app', () => {
    const wrapper = mount(DefaultLayout, {
      slots: {
        default: '<div data-testid="page-slot">Landing content</div>',
      },
      global: {
        stubs: {
          NuxtLink: NuxtLinkStub,
          UButton: UButtonStub,
        },
      },
    });

    expect(wrapper.findAll('main')).toHaveLength(1);
    expect(wrapper.find('[data-testid="page-slot"]').exists()).toBe(true);

    const workspaceLink = wrapper.findAll('a').find((link) => link.text().trim() === 'Workspace');
    expect(workspaceLink).toBeDefined();
    expect(workspaceLink?.attributes('href')).toBe('/app');
    expect(workspaceLink?.classes()).toContain('min-h-11');

    const signInLink = wrapper.findAll('a').find((link) => link.text().trim() === 'Sign In');
    expect(signInLink).toBeDefined();
    expect(signInLink?.attributes('href')).toBe('/login');
  });
});
