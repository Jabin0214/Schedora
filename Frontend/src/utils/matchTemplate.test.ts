import { describe, expect, it } from 'vitest';
import { matchTemplate } from './matchTemplate';

// Ids as they are in the live database.
const templates = [{ id: 1, name: '搬入' }, { id: 2, name: '搬出' }, { id: 3, name: '例行检查' }];

describe('matchTemplate', () => {
  it.each([
    [0, 'Move In', 1],
    [1, 'Move Out', 2],
    [2, 'Routine', 3],
    [3, 'Other', undefined],
    [4, 'Appliance', undefined],
    [5, 'Viewing', undefined],
    [undefined, 'Type ?', undefined],
  ])('gives task type %s (%s) template %s', (type, name, templateId) => {
    expect(matchTemplate(templates, type, name)?.id).toBe(templateId);
  });

  it('does not depend on the order or ids of the templates', () => {
    const others = [{ id: 0, name: 'Routine check' }, { id: 2, name: '入住检查' }];
    expect(matchTemplate(others, 2, 'Routine')?.id).toBe(0);
    expect(matchTemplate(others, 0, 'Move In')?.id).toBe(2);
    expect(matchTemplate(others, 1, 'Move Out')).toBeUndefined();
  });

  it('matches an added type to a template of the same name', () => {
    expect(matchTemplate([...templates, { id: 9, name: 'viewing' }], 5, 'Viewing')?.id).toBe(9);
  });

  it('picks none when a name is unknown or two templates fit', () => {
    expect(matchTemplate([{ id: 3, name: '标准描述' }], 2, 'Routine')).toBeUndefined();
    expect(matchTemplate([...templates, { id: 4, name: '例行检查 2' }], 2, 'Routine')).toBeUndefined();
  });
});
