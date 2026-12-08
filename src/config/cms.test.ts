import { describe, expect, it } from 'vitest';
import { cmsConfig } from './cms';
import { SECTIONS } from './sections';

type Field = { name: string; options?: { value: string }[] };

const fieldsOf = (collection: string): Field[] => {
  const found = cmsConfig.collections.find((c) => c.name === collection);
  return found && 'fields' in found ? found.fields : [];
};
const field = (collection: string, name: string) =>
  fieldsOf(collection).find((f) => f.name === name);

describe('cmsConfig', () => {
  it('has one collection per section, plus pages', () => {
    expect(cmsConfig.collections.map((c) => c.name)).toEqual([
      ...SECTIONS.map((s) => s.collection),
      'pages',
    ]);
  });

  it('offers every other section, never its own, under "Also show in"', () => {
    for (const section of SECTIONS) {
      const values = field(section.collection, 'alsoIn')!.options!.map((o) => o.value);
      expect(values).toEqual(SECTIONS.filter((s) => s !== section).map((s) => s.slug));
    }
  });

  it('asks for a category only in sections that have them', () => {
    for (const section of SECTIONS) {
      const category = field(section.collection, 'category');
      if (section.hasCategories) {
        expect(category!.options!.map((o) => o.value)).toEqual(section.categories);
      } else {
        expect(category).toBeUndefined();
      }
    }
  });
});
