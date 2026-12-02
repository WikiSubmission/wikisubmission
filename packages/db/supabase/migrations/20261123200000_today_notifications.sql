-- Today's two evening streams: the day's prayers reviewed an hour after the night prayer
-- (`prayer.review`), and the day's challenge called to in the evening (`day.challenge`). A planned
-- delivery may name them. The worker reads an account's marks and finished tries with the service
-- role, so no function is needed for it; a guest has neither on the server.
alter table public.notification_deliveries drop constraint notification_deliveries_stream_check;
alter table public.notification_deliveries add constraint notification_deliveries_stream_check check (
  case when test then stream ~ '^[a-z]+(\.[a-z]+)*$' and length(stream) <= 40
  else stream in ('prayer.dawn', 'sunrise', 'prayer.noon', 'prayer.afternoon', 'prayer.sunset',
    'prayer.night', 'prayer.review', 'fasting.month', 'fasting.begin', 'fasting.break',
    'fasting.destiny', 'day.verse', 'day.reminder', 'day.challenge', 'announcements', 'account') end
);
