import { site } from "@ws/site";
import { DocumentPage, documentMeta } from "../../components/document-page";
import { TRANSPARENCY } from "../../content/transparency";
import { legalTrail } from "../../lib/legal";
import { pageMeta } from "../../lib/meta/page-meta";
import { FolderHeading, PublishedDocuments } from "./published-documents";

const path = site.transparency;
const trail = legalTrail(TRANSPARENCY.title, path);

export const metadata = pageMeta({
  ...documentMeta(TRANSPARENCY, path, trail),
  image: { kind: "page", p: "transparency" },
});

/**
 * Rendered on every request, never at build. A page with no dynamic input is otherwise rendered
 * once at build, where the host's Drive variables are absent, and served as built until the next
 * regeneration; every deploy would reset it to "cannot be listed" for an hour. The Drive listings
 * themselves stay cached an hour, so a request costs one cached read.
 */
export const dynamic = "force-dynamic";

export default function Transparency() {
  return (
    <DocumentPage
      document={TRANSPARENCY}
      path={path}
      breadcrumbs={trail}
      underBar
      headings={{
        "bank-statements": <FolderHeading folder="statements" />,
        "legal-documents": <FolderHeading folder="documents" />,
      }}
      append={{
        "bank-statements": <PublishedDocuments folder="statements" />,
        "legal-documents": <PublishedDocuments folder="documents" />,
      }}
    />
  );
}
