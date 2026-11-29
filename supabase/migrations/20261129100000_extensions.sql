-- Extensions required by the app. PostGIS powers geo search, pg_cron + pg_net
-- provide the 5-minute heartbeat that calls the Vercel app.
create extension if not exists postgis with schema extensions;
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;
