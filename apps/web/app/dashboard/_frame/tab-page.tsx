import { cn, Disclosure, HStack, VStack } from "@ws/ui";
import type { ReactNode } from "react";

/**
 * A section's main, the panel beside the sidebar: the layout's column already gives it the page
 * margins and the air beneath the bar, so it draws none of its own. It is `content`, where the
 * layout's skip link lands.
 */
export function TabMain({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <main id="content" className={cn("contents", className)}>
      {children}
    </main>
  );
}

/**
 * Keep each section open until the reader folds it. Its Add stands at the trailing end of its
 * heading, so a list that grows never pushes it down.
 */
export function Group({
  id,
  title,
  defaultOpen = true,
  subtitle,
  add,
  action,
  children,
}: {
  id: string;
  title: string;
  defaultOpen?: boolean;
  subtitle?: ReactNode;
  /** What adds to this section alone (`SectionAdd`, or a control's `glyph` form). */
  add?: ReactNode;
  /** What else is done to the section, over what it holds; it folds away with it. */
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="dashboard-section min-w-0">
      <div className="relative">
        <Disclosure
          defaultOpen={defaultOpen}
          heading="h2"
          {...(add ? { summaryClassName: "me-xl" } : {})}
          headingFont="heading"
          summary={<span id={id}>{title}</span>}
          subtitle={subtitle}
        >
          <VStack spacing="md" className="min-w-0 pt-md">
            {action ? <HStack spacing="sm">{action}</HStack> : null}
            {children}
          </VStack>
        </Disclosure>
        {/* Beside the fold and not in it, since a press on it is not a press on the heading. */}
        {add ? <div className="section-heading-add">{add}</div> : null}
      </div>
    </section>
  );
}
