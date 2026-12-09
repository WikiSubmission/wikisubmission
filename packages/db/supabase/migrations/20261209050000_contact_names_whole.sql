-- A contact is shown by their name as it is kept, whole. The public had read a short form the
-- database made (the first name and the family name's initial, "Mohamed S." for Mohamed Sadiq),
-- which cut a name its keeper meant to show; a name that should be short is now typed short.
-- The column a reader without a sign-in reads keeps its name, `short_name`, because every
-- shipped build of the app asks for it by that name; it now holds the name itself.
alter table public.contacts alter column short_name set expression as (name);

comment on column public.contacts.short_name is
  'The name a reader without a sign-in reads: the name as kept. Called short_name since shipped builds of the app ask for it so; it was once the first name and the family name''s initial.';

-- Nothing makes a short form any more.
drop function public.short_name(text);
