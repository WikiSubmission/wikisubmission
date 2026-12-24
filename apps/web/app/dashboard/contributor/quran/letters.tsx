import { Text } from "@ws/ui";

/** A row's picture where it is known by a few characters: a language's letters, a verse's number. */
export function Letters({ children }: { children: string | number }) {
  return (
    <span className="flex size-hit items-center justify-center rounded-control bg-fill">
      <Text as="span" font="label-sm" color="secondary" className="tabular-nums">
        {children}
      </Text>
    </span>
  );
}
