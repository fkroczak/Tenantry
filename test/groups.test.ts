import { describe, expect, it } from 'vitest';
import { containerForGroup } from '../src/background/groups';

const containers = [
  { id: 'a', name: 'Kunde A', color: 'blue' as const },
  { id: 'b', name: 'Kunde B', color: 'red' as const },
];

describe('containerForGroup (Wiederherstellung nach Neustart)', () => {
  it('ordnet Gruppen mit gleichem Titel und gleicher Farbe zu', () => {
    expect(containerForGroup(containers, { title: 'Kunde A', color: 'blue' })?.id).toBe('a');
  });
  it('übernimmt keine fremde Gruppe mit gleichem Titel, aber anderer Farbe', () => {
    expect(containerForGroup(containers, { title: 'Kunde A', color: 'green' })).toBeUndefined();
  });
  it('ignoriert Gruppen ohne passenden Titel', () => {
    expect(containerForGroup(containers, { title: 'Privat', color: 'blue' })).toBeUndefined();
    expect(containerForGroup(containers, { color: 'blue' })).toBeUndefined();
  });
});
