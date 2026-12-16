import { site } from "@ws/site";
import { DocumentPage, documentMeta } from "../../components/document-page";
import { DocumentSignatures } from "../../components/document-signatures";
import { LISTINGS } from "../../content/legal";
import { SIGNATURES_ANCHOR, signedDocument } from "../../content/signed-documents";
import { legalTrail } from "../../lib/legal";
import { pageMeta } from "../../lib/meta/page-meta";

const path = site.listings;
const trail = legalTrail(LISTINGS.title, path);

export const metadata = pageMeta({
  ...documentMeta(LISTINGS, path, trail),
  image: { kind: "page", p: "listings" },
});

export default function Page() {
  return (
    <DocumentPage
      document={LISTINGS}
      path={path}
      breadcrumbs={trail}
      underBar
      foot={<DocumentSignatures document="listings" />}
      footEntry={{ id: SIGNATURES_ANCHOR, title: signedDocument("listings").heading }}
    />
  );
}
