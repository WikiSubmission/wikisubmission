import { DocumentPage, documentMeta } from "../../../components/document-page";
import { TERMS } from "../../../content/legal";
import { legalTrail } from "../../../lib/legal";
import { pageMeta } from "../../../lib/meta/page-meta";

const path = "/legal/terms";
const trail = legalTrail(TERMS.title, path);

export const metadata = pageMeta({
  ...documentMeta(TERMS, path, trail),
  image: { kind: "page", p: "terms" },
});

export default function Page() {
  return <DocumentPage document={TERMS} path={path} breadcrumbs={trail} underBar />;
}
