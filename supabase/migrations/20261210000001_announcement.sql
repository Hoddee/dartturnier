-- Durchsage der Turnierleitung (erscheint auf TV und Live-Seite)
alter table tournament_settings add column if not exists announcement text;
alter table tournament_settings add column if not exists announcement_at timestamptz;
