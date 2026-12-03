-- L'échéance d'une corvée passe d'un texte libre (« Demain », « Ce week-end »,
-- « 2026-12-31 ») à une vraie date. Les textes existants sont convertis par
-- rapport au jour de création de la corvée, à l'heure de Paris (APP_TIMEZONE par défaut).

CREATE FUNCTION pg_temp.chore_deadline(label TEXT, created TIMESTAMP(3)) RETURNS DATE AS $$
DECLARE
  base DATE := (created AT TIME ZONE 'UTC' AT TIME ZONE 'Europe/Paris')::date;
  t TEXT := lower(btrim(coalesce(label, '')));
  weekdays TEXT[] := ARRAY['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
  i INT;
BEGIN
  -- Une date ISO, éventuellement suivie d'une heure.
  IF t ~ '^\d{4}-\d{2}-\d{2}' THEN
    BEGIN
      RETURN substring(t FROM 1 FOR 10)::date;
    EXCEPTION WHEN others THEN
      NULL; -- date impossible (2026-02-31) : on retombe sur les règles suivantes
    END;
  END IF;
  IF t LIKE 'aujourd%' THEN RETURN base; END IF;
  IF t LIKE 'après-demain%' OR t LIKE 'apres-demain%' THEN RETURN base + 2; END IF;
  IF t LIKE 'demain%' THEN RETURN base + 1; END IF;
  IF t LIKE 'hier%' THEN RETURN base - 1; END IF;
  -- « Ce week-end » : le dimanche qui suit (ou le jour même si c'est dimanche).
  IF t LIKE '%week-end%' OR t LIKE '%weekend%' THEN
    RETURN base + ((7 - extract(isodow FROM base)::int) % 7);
  END IF;
  -- « Vendredi, 20h00 » : le prochain jour de ce nom, le jour même compris.
  FOR i IN 1..7 LOOP
    IF t LIKE weekdays[i] || '%' THEN
      RETURN base + ((i - extract(isodow FROM base)::int + 7) % 7);
    END IF;
  END LOOP;
  -- « Plus tard » et tout le reste : une semaine après la création.
  RETURN base + 7;
END;
$$ LANGUAGE plpgsql;

ALTER TABLE "Chore" ADD COLUMN "deadline_date" DATE;
UPDATE "Chore" SET "deadline_date" = pg_temp.chore_deadline("deadline", "createdAt");
ALTER TABLE "Chore" DROP COLUMN "deadline";
ALTER TABLE "Chore" RENAME COLUMN "deadline_date" TO "deadline";
ALTER TABLE "Chore" ALTER COLUMN "deadline" SET NOT NULL;
