import { Introduction, introductionMetadata } from "./introduction";

export const generateMetadata = introductionMetadata;

/** The introduction at its bare address, rendered once and kept; a query is `~/[key]`, `~live`. */
export default function IntroductionPage() {
  return <Introduction query={{}} />;
}
