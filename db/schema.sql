DROP TABLE IF EXISTS care_logs;
DROP TABLE IF EXISTS plants;
DROP TABLE IF EXISTS caretakers;
DROP TABLE IF EXISTS gardens;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE gardens (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name        text NOT NULL,
  city        text NOT NULL,
  latitude    numeric(8, 5) NOT NULL,
  longitude   numeric(8, 5) NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT gardens_name_key UNIQUE (name),
  CONSTRAINT gardens_latitude_range CHECK (latitude BETWEEN -90 AND 90),
  CONSTRAINT gardens_longitude_range CHECK (longitude BETWEEN -180 AND 180)
);

CREATE TABLE caretakers (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name   text NOT NULL,
  email       text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT caretakers_email_key UNIQUE (email),
  CONSTRAINT caretakers_email_shape CHECK (email LIKE '%_@_%._%')
);

CREATE TABLE plants (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  garden_id        uuid NOT NULL REFERENCES gardens (id) ON DELETE RESTRICT,
  nickname         text NOT NULL,
  species          text NOT NULL,
  location         text NOT NULL,
  pot_volume_l     numeric(6, 2) NOT NULL,
  last_watered_at  date NOT NULL,
  sunlight         text NOT NULL,
  notes            text NOT NULL DEFAULT '',
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT plants_nickname_key UNIQUE (nickname),
  CONSTRAINT plants_pot_volume_positive CHECK (pot_volume_l > 0 AND pot_volume_l <= 200),
  CONSTRAINT plants_location_allowed CHECK (location IN ('indoor', 'outdoor')),
  CONSTRAINT plants_sunlight_allowed CHECK (sunlight IN ('low', 'medium', 'bright', 'direct')),
  CONSTRAINT plants_watered_not_in_future CHECK (last_watered_at <= CURRENT_DATE)
);

CREATE TABLE care_logs (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plant_id      uuid NOT NULL REFERENCES plants (id) ON DELETE CASCADE,
  caretaker_id  uuid REFERENCES caretakers (id) ON DELETE SET NULL,
  action        text NOT NULL,
  done_at       timestamptz NOT NULL DEFAULT now(),
  water_ml      integer,
  notes         text NOT NULL DEFAULT '',

  CONSTRAINT care_logs_action_allowed CHECK (action IN ('water', 'fertilize', 'repot')),
  CONSTRAINT care_logs_water_ml_sign CHECK (water_ml IS NULL OR water_ml >= 0),
  CONSTRAINT care_logs_water_needs_amount CHECK (action <> 'water' OR water_ml IS NOT NULL)
);

CREATE INDEX plants_garden_id_idx ON plants (garden_id);
CREATE INDEX care_logs_plant_id_idx ON care_logs (plant_id);
CREATE INDEX care_logs_caretaker_id_idx ON care_logs (caretaker_id);

CREATE INDEX plants_nickname_lower_idx ON plants (lower(nickname));
CREATE INDEX plants_species_lower_idx ON plants (lower(species));
CREATE INDEX care_logs_done_at_idx ON care_logs (done_at);
