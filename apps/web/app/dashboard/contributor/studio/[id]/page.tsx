import { notFound } from "next/navigation";
import { addressed } from "../../../../../lib/dashboard/codes";
import { pageMeta } from "../../../../../lib/meta/page-meta";
import { requireTool } from "../../../_frame/access";
import { FilePage } from "../file";
import { filePage } from "../links";
import { changeable, featuredAt, studioFiles, studioSaid } from "../reads";

type Params = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Params) {
  return pageMeta({
    kind: "page",
    title: "File",
    description:
      "One file in Studio: what it is, who made it, how it may be used and the subjects it is filed under.",
    path: filePage({ code: (await params).id }),
    index: false,
  });
}

export default async function StudioFilePage({ params }: Params) {
  const asked = (await params).id;
  const { viewer } = await requireTool("studio", filePage({ code: asked }));
  const id = await addressed("studio_assets", asked);
  const [[file], said, featured] = await Promise.all([
    studioFiles([id]),
    studioSaid(),
    featuredAt(id),
  ]);
  if (!file) notFound();
  return (
    <FilePage
      key={id}
      file={file}
      featured={featured}
      said={said}
      account={viewer.id}
      may={changeable([file], said, viewer.id).length > 0}
    />
  );
}
