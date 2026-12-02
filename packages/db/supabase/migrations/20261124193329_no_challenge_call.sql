-- The evening call to finish the day's challenge goes: the Daily reading is a passive reading and
-- its challenge optional, so no planned delivery names `day.challenge`. The switches kept for it,
-- and what was planned or sent on it, are runtime data and go with it. No email ever carried it.
delete from public.notification_deliveries where stream = 'day.challenge';
delete from public.preferences where key in ('notify.day.challenge', 'email.day.challenge');
update public.notification_devices set settings = settings - 'notify.day.challenge'
where settings ? 'notify.day.challenge';

alter table public.notification_deliveries drop constraint notification_deliveries_stream_check;
alter table public.notification_deliveries add constraint notification_deliveries_stream_check check (
  case when test then stream ~ '^[a-z]+(\.[a-z]+)*$' and length(stream) <= 40
  else stream in ('prayer.dawn', 'sunrise', 'prayer.noon', 'prayer.afternoon', 'prayer.sunset',
    'prayer.night', 'fasting.month', 'fasting.begin', 'fasting.break', 'fasting.destiny',
    'day.verse', 'announcements', 'account') end
);
