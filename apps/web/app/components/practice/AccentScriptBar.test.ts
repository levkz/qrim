import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import AccentScriptBar from './AccentScriptBar.vue';

describe('AccentScriptBar', () => {
  it('renders 44px+ touch buttons and emits insert with the tapped character', async () => {
    const chars = ['é', 'è', 'ç', 'œ'];
    const wrapper = mount(AccentScriptBar, {
      props: { characters: chars },
    });

    const buttons = wrapper.findAll('button');
    expect(buttons).toHaveLength(4);
    for (const btn of buttons) {
      expect(btn.classes()).toContain('min-h-11');
      expect(btn.classes()).toContain('min-w-11');
    }

    await buttons[0]?.trigger('click');
    await buttons[2]?.trigger('click');

    expect(wrapper.emitted('insert')).toEqual([['é'], ['ç']]);
  });
});
