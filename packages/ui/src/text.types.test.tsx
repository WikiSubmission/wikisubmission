/*
 * Type-only: `pnpm --filter @ws/ui typecheck` compiles this and nothing runs it. Text hands the
 * element's own attributes through, ARIA's `role` among them, so a status line is a Text.
 */
import { Text } from "./text.tsx";

export const status = (
  <Text role="status" aria-live="polite" font="caption">
    Saved
  </Text>
);
