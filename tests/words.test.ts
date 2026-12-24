// The words shared with the libraries of people and of structures are the ones of `words.json`, no more and no fewer. The
// other two hold the same file and ask the same of themselves, so none of the three has to read another.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AGES, belongs, CULTURES, GENRES, plan, PlanError, tagsOf, WORLDS, type Request } from '../src';

interface Words { ages: [string, string][]; cultures: [string, string][]; genres: [string, string][]; apart: string[]; worlds: { id: string; label: string; ages: string[]; cultures: string[]; genres: string[] }[]; belongs: { tags: string[]; in: string[] }[] }
const words = JSON.parse(readFileSync(new URL('./words.json', import.meta.url), 'utf8')) as Words, ids = (list: [string, string][]): string[] => list.map(([id]) => id);

describe('the shared words', () => {
  it('of ages, cultures and genres are ours, in their order', () => {
    expect([...AGES]).toEqual(ids(words.ages));
    expect([...CULTURES]).toEqual(ids(words.cultures));
    expect([...GENRES]).toEqual(ids(words.genres));
  });
  it('name the same worlds, which stand for the same', () => {
    expect(WORLDS.map(({ id, label, ages, cultures, genres }) => ({ id, label, ages, cultures, genres }))).toEqual(words.worlds);
  });
  it('put a thing in the same worlds by its tags', () => {
    for (const { tags, in: at } of words.belongs) expect(WORLDS.filter((w) => belongs(tags, w)).map((w) => w.id), tags.join(' ') || 'no tag').toEqual(at);
    // (what is nobody's but its own is in no world that takes every people)
    for (const c of words.apart) for (const w of WORLDS) expect(belongs([c], w), `${c} in ${w.id}`).toBe(w.cultures.includes(c));
  });
  it('are the only ones a request is taken by: a world that is none is refused, and named', () => {
    const refusal = (request: Request): string => { try { plan(request); } catch (e) { if (e instanceof PlanError) return e.conflicts.join(' | '); throw e; } return ''; };
    for (const world of ['atlantis', 'Norse', '']) expect(refusal({ world, seed: 1 }), world).toContain(`"${world}"`);
    expect(refusal({ world: 'norse', tags: ['northern'], seed: 1 })).toContain('"northern"');
  });
  it('that a request adds are kept with the world\'s own, and choose nothing', () => {
    const plain = plan({ world: 'medieval', seed: 3, size: 256 }).model, more = plan({ world: 'medieval', tags: ['sail', 'medieval'], seed: 3, size: 256 }).model;
    expect(plain.tags).toEqual(tagsOf(WORLDS.find((w) => w.id === 'medieval')!));
    expect(more).toEqual({ ...plain, tags: [...plain.tags, 'sail'] });
  });
});
