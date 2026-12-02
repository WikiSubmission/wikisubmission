import { requireTool, toolMeta } from "../../../_frame/access";
import { ShelvesBoard } from "./board";

export const metadata = toolMeta("library-shelves");
export default async function ShelvesPage() {
  await requireTool("library-shelves");
  return <ShelvesBoard />;
}
