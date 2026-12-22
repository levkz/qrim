import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import DiffFeedback from './DiffFeedback.vue';

describe('DiffFeedback', () => {
  it('renders character diff and accepted synonyms on close/incorrect answers without auto-advancing', async () => {
    const wrapper = mount(DiffFeedback, {
      props: {
        outcome: 'close',
        userAnswer: 'nous mangons',
        expectedAnswer: 'nous mangeons',
        acceptedSynonyms: ['on mange'],
      },
    });

    expect(wrapper.text()).toContain('Close — check spelling');
    expect(wrapper.text()).toContain('Expected: nous mangeons');
    expect(wrapper.text()).toContain('on mange');
    expect(wrapper.emitted('continue')).toBeUndefined();

    await wrapper.find('button').trigger('click');
    expect(wrapper.emitted('continue')).toHaveLength(1);
  });

  it('renders amber diacritic warning on accent_mismatch', () => {
    const wrapper = mount(DiffFeedback, {
      props: {
        outcome: 'accent_mismatch',
        userAnswer: 'cafe',
        expectedAnswer: 'café',
      },
    });

    expect(wrapper.text()).toContain('Check diacritics / accents');
    expect(wrapper.text()).toContain('café');
  });

  it('renders exact match confirmation', () => {
    const wrapper = mount(DiffFeedback, {
      props: {
        outcome: 'exact',
        userAnswer: 'nous mangeons',
        expectedAnswer: 'nous mangeons',
      },
    });

    expect(wrapper.text()).toContain('Exact match');
  });
});
