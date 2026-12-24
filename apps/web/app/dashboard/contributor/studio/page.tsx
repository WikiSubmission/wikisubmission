import { requireTool, toolMeta } from "../../_frame/access";
import { Flow } from "../../_frame/flow";
import { Catalog } from "./catalog";

export const metadata = toolMeta("studio");

export default async function StudioPage() {
  const { viewer } = await requireTool("studio");
  return (
    <Flow>
      <Catalog account={viewer.id} />
    </Flow>
  );
}
