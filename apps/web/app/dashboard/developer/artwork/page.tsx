import { isUuid } from "@ws/db";
import { requireTool, toolMeta } from "../../_frame/access";
import { BackendPill } from "./backend-pill";
import { GraphicsStudio } from "./graphics-studio";
import { graphicRun, graphicsData } from "./reads";

export const metadata = toolMeta("graphics");

/**
 * Graphics: a topic in, one picture out, drawn from the prompts kept in the database so the team
 * iterates on the same words. The default is a wide picture for a page; a short list of variants
 * covers narrower uses, such as the image behind a card's words. Every run keeps its picture, so
 * the history is the pictures made, not only the ones someone kept. The backend pill says, once,
 * when what is made here is not what a reader would assume.
 */
export default async function Graphics({
  searchParams,
}: {
  searchParams: Promise<{ run?: string }>;
}) {
  await requireTool("graphics");
  const { run } = await searchParams;
  const { prompts, tones, runs, more } = await graphicsData();
  // A link to a picture opens the tool on it, read on its own when it is older than the
  // history's first page.
  const opened = isUuid(run) ? (runs.find((r) => r.id === run) ?? (await graphicRun(run))) : null;
  return (
    <>
      <BackendPill />
      <GraphicsStudio
        prompts={prompts}
        tones={tones}
        runs={runs}
        more={more}
        {...(opened ? { opened } : {})}
      />
    </>
  );
}
