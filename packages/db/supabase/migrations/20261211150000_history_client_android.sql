-- The Android app keeps history as the iOS app does and says so in `client`, as each client does,
-- so the two phones' visits and searches are told apart. Widening the check only: every row and
-- every caller that sends 'web' or 'ios' stands as it did.

alter table public.reading_history drop constraint if exists reading_history_client_check;
alter table public.reading_history add constraint reading_history_client_check
  check (client in ('web', 'ios', 'android'));

alter table public.search_history drop constraint if exists search_history_client_check;
alter table public.search_history add constraint search_history_client_check
  check (client in ('web', 'ios', 'android'));
