import { VStack } from "@ws/ui";
import { requireTool, toolMeta } from "../../_frame/access";
import { accountContext } from "./context";
import { ACCOUNT_SECTIONS, Sections } from "./sections";

export const metadata = toolMeta("settings");

/** Your account: each section your role opens; your card, religion and contact person are on the Profile overview. */
export default async function Account() {
  const { viewer } = await requireTool("settings");
  const context = await accountContext(viewer);
  return (
    <VStack spacing="lg" width="reading">
      <Sections list={ACCOUNT_SECTIONS} context={context} />
    </VStack>
  );
}
