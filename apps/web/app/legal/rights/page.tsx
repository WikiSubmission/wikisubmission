import { DocumentPage, documentMeta } from "../../../components/document-page";
import { RIGHTS } from "../../../content/legal";
import { legalTrail } from "../../../lib/legal";
import { pageMeta } from "../../../lib/meta/page-meta";
import { TranslatorCredits } from "./translator-credits";

const path = "/legal/rights";
const trail = legalTrail(RIGHTS.title, path);

export const metadata = pageMeta({
  ...documentMeta(RIGHTS, path, trail),
  image: { kind: "page", p: "rights" },
});

export default function Page() {
  return (
    <DocumentPage
      document={RIGHTS}
      path={path}
      breadcrumbs={trail}
      underBar
      append={{ translations: <TranslatorCredits /> }}
    />
  );
}
