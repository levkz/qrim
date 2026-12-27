import type { FacetAggregate, SmartTag } from '@qrim/shared';
import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import FacetFilterBar from './FacetFilterBar.vue';

describe('FacetFilterBar component', () => {
  const mountOptions = {
    global: {
      stubs: {
        UButton: {
          template: '<button><slot /></button>',
        },
        UInput: {
          props: ['modelValue'],
          template:
            '<input :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />',
        },
      },
    },
  };

  const sampleFacets: ReadonlyArray<FacetAggregate> = [
    { facetKey: 'topic', facetValue: 'greetings', cardCount: 4 },
    { facetKey: 'grammar', facetValue: 'verb', cardCount: 8 },
  ];

  const sampleSmartTags: ReadonlyArray<SmartTag> = [
    {
      id: '01941234-0000-7000-8000-000000000001',
      userId: 'user-1',
      name: 'Top Greetings',
      query: 'topic:greetings',
      parsedAst: { type: 'term', facet: 'topic:greetings' },
      createdAt: '2026-12-28T00:00:00.000Z',
      updatedAt: '2026-12-28T00:00:00.000Z',
    },
  ];

  it('renders facet aggregates with counts', () => {
    const wrapper = mount(FacetFilterBar, {
      ...mountOptions,
      props: {
        facets: sampleFacets,
        smartTags: sampleSmartTags,
      },
    });

    expect(wrapper.text()).toContain('topic:greetings');
    expect(wrapper.text()).toContain('4');
    expect(wrapper.text()).toContain('grammar:verb');
    expect(wrapper.text()).toContain('8');
    expect(wrapper.text()).toContain('Top Greetings');
  });

  it('emits update:selectedFacet when facet button is clicked', async () => {
    const wrapper = mount(FacetFilterBar, {
      ...mountOptions,
      props: {
        facets: sampleFacets,
      },
    });

    const facetButtons = wrapper.findAll('button');
    // First facet button
    const greetingsBtn = facetButtons.find((btn) => btn.text().includes('topic:greetings'));
    expect(greetingsBtn).toBeDefined();

    await greetingsBtn?.trigger('click');
    expect(wrapper.emitted('update:selectedFacet')).toEqual([['topic:greetings']]);
  });

  it('toggles off active facet when clicked again', async () => {
    const wrapper = mount(FacetFilterBar, {
      ...mountOptions,
      props: {
        facets: sampleFacets,
        selectedFacet: 'topic:greetings',
      },
    });

    const greetingsBtn = wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('topic:greetings'));
    await greetingsBtn?.trigger('click');
    expect(wrapper.emitted('update:selectedFacet')).toEqual([[undefined]]);
  });

  it('emits reset when reset button is clicked', async () => {
    const wrapper = mount(FacetFilterBar, {
      ...mountOptions,
      props: {
        facets: sampleFacets,
        selectedFacet: 'topic:greetings',
      },
    });

    const resetBtn = wrapper.findAll('button').find((btn) => btn.text().includes('Reset'));
    expect(resetBtn).toBeDefined();

    await resetBtn?.trigger('click');
    expect(wrapper.emitted('update:selectedFacet')).toEqual([[undefined]]);
    expect(wrapper.emitted('update:selectedSmartTagId')).toEqual([[undefined]]);
    expect(wrapper.emitted('update:searchQuery')).toEqual([['']]);
  });
});
