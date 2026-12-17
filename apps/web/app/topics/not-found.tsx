import { ButtonLink } from "@ws/ui";
import { PageState } from "../../components/page-state";
import { NOT_FOUND } from "../../content/meta";
import { pageMeta } from "../../lib/meta/page-meta";
import { plainState, topicsHref } from "../../lib/reader/href";

export const metadata = pageMeta({ kind: "page", ...NOT_FOUND, path: "/404", index: false });

/** A topic's address that names none, with the way to every topic. */
export default function TopicNotFound() {
  return (
    <PageState
      code="404"
      title={NOT_FOUND.title}
      line="There is no topic at this address."
      actions={
        <ButtonLink variant="primary" href={topicsHref(plainState)}>
          All topics
        </ButtonLink>
      }
    />
  );
}
