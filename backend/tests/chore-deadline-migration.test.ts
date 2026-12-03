import { readFileSync } from 'fs';
import { resolve } from 'path';
import { describe, expect, it } from 'vitest';
import { prisma } from './support/helpers';

// La migration convertit les anciennes échéances en texte libre. Sa fonction de
// conversion est rejouée ici, dans une session unique (pg_temp lui est propre).
const migration = readFileSync(
  resolve(__dirname, '../prisma/migrations/20261203220000_chore_deadline_date/migration.sql'),
  'utf8',
);
const createFunction = migration
  .slice(migration.indexOf('CREATE FUNCTION'), migration.indexOf('LANGUAGE plpgsql;') + 'LANGUAGE plpgsql;'.length)
  // La connexion peut resservir d'un test à l'autre.
  .replace('CREATE FUNCTION', 'CREATE OR REPLACE FUNCTION');

const convert = (cases: [string | null, string][]) =>
  prisma.$transaction(async tx => {
    await tx.$executeRawUnsafe(createFunction);
    const results: string[] = [];
    for (const [label, createdAt] of cases) {
      const rows = await tx.$queryRawUnsafe<{ day: string }[]>(
        `SELECT to_char(pg_temp.chore_deadline($1, $2::timestamp(3)), 'YYYY-MM-DD') AS day`,
        label,
        createdAt,
      );
      results.push(rows[0].day);
    }
    return results;
  });

describe('migration des échéances en texte libre', () => {
  // Jeudi 3 décembre 2026, 10h UTC.
  const THURSDAY = '2026-12-03 10:00:00';

  it.each([
    ['2026-12-31', '2026-12-31'],
    ['2026-12-31T18:00:00.000Z', '2026-12-31'],
    ["Aujourd'hui", '2026-12-03'],
    ["Aujourd'hui, 10h00", '2026-12-03'],
    ['Demain, 18h00', '2026-12-04'],
    ['Après-demain', '2026-12-05'],
    ['Hier', '2026-12-02'],
    ['Ce week-end', '2026-12-06'],
    ['Vendredi, 20h00', '2026-12-04'],
    ['Jeudi', '2026-12-03'],
    ['mercredi', '2026-12-09'],
    ['Plus tard', '2026-12-10'],
    ['2026-02-31', '2026-12-10'],
    ['', '2026-12-10'],
  ])('« %s » devient le %s', async (label, expected) => {
    expect(await convert([[label, THURSDAY]])).toEqual([expected]);
  });

  it("compte les jours à l'heure de Paris", async () => {
    // Mercredi 2 décembre, 23h30 UTC : déjà jeudi à Paris.
    expect(await convert([["Aujourd'hui", '2026-12-02 23:30:00']])).toEqual(['2026-12-03']);
  });

  it('garde un dimanche comme son propre week-end', async () => {
    expect(await convert([['Ce week-end', '2026-12-06 09:00:00']])).toEqual(['2026-12-06']);
  });
});
