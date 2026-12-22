import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import ShortcutKbd from './ShortcutKbd.vue';

describe('ShortcutKbd', () => {
  it('renders a single key hint with md-only visibility classes', () => {
    const wrapper = mount(ShortcutKbd, {
      props: { keys: 'Enter' },
    });

    const kbd = wrapper.find('kbd');
    expect(kbd.exists()).toBe(true);
    expect(kbd.text()).toBe('Enter');
    expect(kbd.classes()).toContain('hidden');
    expect(kbd.classes()).toContain('md:inline-flex');
  });

  it('renders multi-key combinations joined with +', () => {
    const wrapper = mount(ShortcutKbd, {
      props: { keys: ['Ctrl', '/'] },
    });

    expect(wrapper.find('kbd').text()).toBe('Ctrl+/');
  });
});
