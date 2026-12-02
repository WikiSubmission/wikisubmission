-- The day's prayers are no longer reviewed by notification (prayer marking is set aside for now),
-- so a planned delivery may no longer name `prayer.review`. The day's challenge stays.
alter table public.notification_deliveries drop constraint notification_deliveries_stream_check;
alter table public.notification_deliveries add constraint notification_deliveries_stream_check check (
  case when test then stream ~ '^[a-z]+(\.[a-z]+)*$' and length(stream) <= 40
  else stream in ('prayer.dawn', 'sunrise', 'prayer.noon', 'prayer.afternoon', 'prayer.sunset',
    'prayer.night', 'fasting.month', 'fasting.begin', 'fasting.break', 'fasting.destiny',
    'day.verse', 'day.reminder', 'day.challenge', 'announcements', 'account') end
);
