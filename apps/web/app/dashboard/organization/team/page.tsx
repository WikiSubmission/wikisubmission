import { requireTool, toolMeta } from "../../_frame/access";
import { team } from "./reads";
import { Team } from "./team";

export const metadata = toolMeta("team");

/** The team, everyone above member in one grid, highest first; a person opens their card. */
export default async function TeamPage() {
  await requireTool("team");
  return <Team people={await team()} />;
}
