-- The Graphics tool is removed for now, and drawing with Canva with it
-- (docs/Features/graphics.md). This table held the one Canva account the tool drew as; it was
-- never filled, and nothing reads it. The tool's pictures, prompts and runs are kept.

drop table if exists public.canva_connection;
