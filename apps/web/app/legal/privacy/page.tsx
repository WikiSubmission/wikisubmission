import { DocumentPage, documentMeta } from "../../../components/document-page";
import { PRIVACY } from "../../../content/legal";
import { legalTrail } from "../../../lib/legal";
import { pageMeta } from "../../../lib/meta/page-meta";

const path = "/legal/privacy";
const trail = legalTrail(PRIVACY.title, path);

export const metadata = pageMeta({
  ...documentMeta(PRIVACY, path, trail),
  image: { kind: "page", p: "privacy" },
});

export default function Page() {
  return <DocumentPage document={PRIVACY} path={path} breadcrumbs={trail} underBar />;
}
