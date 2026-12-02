import { ButtonLink } from "@ws/ui";
import { PageState } from "../components/page-state";
import { NOT_FOUND } from "../content/meta";
import { READ_BOOK } from "../content/quran";
import { pageMeta } from "../lib/meta/page-meta";

export const metadata = pageMeta({ kind: "page", ...NOT_FOUND, path: "/404", index: false });

/** A page that is not here, in the site's own voice rather than the framework's. */
export default function NotFound() {
  return (
    <PageState
      code="404"
      title={NOT_FOUND.title}
      line={NOT_FOUND.lede}
      actions={
        <>
          <ButtonLink variant="primary" href="/">
            Front page
          </ButtonLink>
          <ButtonLink href="/quran" variant="glass">
            {READ_BOOK}
          </ButtonLink>
        </>
      }
    />
  );
}
