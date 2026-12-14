-- Every table names its rows by a key (check-schema), and history_cleared was made without one.
-- A clear is one row of its own; its id is time-ordered, as every table's is.

alter table public.history_cleared add column id uuid not null default public.uuid7() primary key;
