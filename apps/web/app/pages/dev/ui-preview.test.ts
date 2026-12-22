import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import UiPreviewPage from './ui-preview.vue';

const UDrawerStub = {
  template: '<div v-if="open"><slot name="content" /></div>',
  props: ['open', 'direction', 'title', 'description'],
};

describe('/dev/ui-preview', () => {
  it('switches between all 4 screens and updates deterministic states', async () => {
    const wrapper = mount(UiPreviewPage, {
      global: {
        stubs: {
          UDrawer: UDrawerStub,
        },
      },
    });

    // Starts on Screen 02 (Study Session)
    expect(wrapper.text()).toContain('Morning French Verbs — Typed');
    expect(wrapper.text()).toContain('we are eating');

    // Switch to Screen 01 (Loadouts)
    const tabs = wrapper.findAll('[role="tab"]');
    await tabs[0]?.trigger('click');
    expect(wrapper.text()).toContain("Today's Study");
    expect(wrapper.text()).toContain("Start Today's Session");

    // Change Screen 01 state to empty_no_decks
    const stateSelect = wrapper.find('#preview-state-select');
    await stateSelect.setValue('empty_no_decks');
    expect(wrapper.text()).toContain('Start Pilot French A1 Course');

    // Switch to Screen 03 (Theory & Notes)
    await tabs[2]?.trigger('click');
    expect(wrapper.text()).toContain('Present Tense: -ger Spelling Rule');
    expect(wrapper.text()).toContain('Soft /ʒ/ sound!');

    // Switch to Screen 04 (Course Reader)
    await tabs[3]?.trigger('click');
    expect(wrapper.text()).toContain('Lesson 2.1: Ordering & Eating Together');
    expect(wrapper.text()).toContain('Inline Exercises');
  });
});
