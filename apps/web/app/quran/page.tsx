import { Front, frontMetadata } from "./front";

export const metadata = frontMetadata;

/** The front page at its bare address, rendered once and kept; a query is `~/[key]` or `~live`. */
export default function QuranIndex() {
  return <Front query={{}} />;
}
