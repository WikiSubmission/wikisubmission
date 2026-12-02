-- A topic, a passage with a study and deck, and a day still being prepared.
set local ws.audit = 'off';

with day as (
  select (now() at time zone 'utc')::date as today,
    '{
      "context": "This example uses placeholder text to show how the context appears above the study.",
      "paragraphs": [
        "The first paragraph shows how the reader presents an introduction to the sample passage.",
        "The second paragraph shows where the study can link to another passage for further reading."
      ],
      "quotes": [{"key": "1:1", "text": "Sample text to read about god and mercy.", "after": 0}],
      "further": [{"from": "2:255", "to": "2:256", "why": "Open another sample passage."}]
    }'::jsonb as study,
    '[
      {"front": "Which phrase opens the example?", "back": "The first line begins with Sample text.", "verses": ["1:1"],
        "deeper": [{"front": "Which word appears twice in the second chapter sample?", "back": "The word mercy appears twice.", "verses": ["2:255"]}]},
      {"front": "Which word follows Sample?", "back": "Sample is followed by text.", "verses": ["1:1"], "deeper": []},
      {"front": "What does the first line ask the reader to do?", "back": "Read about the example subject.", "verses": ["1:1"], "deeper": []},
      {"front": "Which word closes the first line?", "back": "The first line ends with mercy.", "verses": ["1:1"], "deeper": []},
      {"front": "Which line mentions readers?", "back": "The second sample line.", "verses": ["1:2"], "deeper": []},
      {"front": "What kind of text is this?", "back": "Placeholder text for a local example.", "verses": ["1:1", "1:2"], "deeper": []}
    ]'::jsonb as cards
)
insert into public.quran_days (
  date, kind, theme, verse_id, heading, reminder, model, prompt_version, cover_chapter,
  passage_from, passage_to, study, cards
)
select date, kind, theme, '1:1', theme,
  'Sample reminder for trying the Daily reading in the local app.',
  'fixture', 'fixture', 1, passage_from, passage_to, samples.study, samples.cards
from day
cross join lateral (values
  (today - 1, 'topic', 'Sample topic', null, null, study, cards),
  (today, 'passage', 'Sample passage', '1:1', '1:2', study, cards),
  (today + 1, 'passage', 'Sample draft', '1:1', '1:2', null, '[]'::jsonb)
) as samples(date, kind, theme, passage_from, passage_to, study, cards)
on conflict do nothing;
