import { Pill } from "@ws/ui";

/**
 * The AI label, quiet beside a collection's name, where its keeper has turned it on. `large` stands
 * by a page's title.
 */
export function AiMark({ large = false }: { large?: boolean }) {
  return (
    <Pill tone="outline" size={large ? "regular" : "small"}>
      <span aria-hidden>AI</span>
      <span className="sr-only">Made with AI</span>
    </Pill>
  );
}
