import { Text, VStack } from "@ws/ui";
import {
  SIGNATURES_ANCHOR,
  type SignedDocumentKey,
  signedDocument,
} from "../content/signed-documents";
import { longDay } from "../lib/format";
import { documentSigners } from "../lib/signatures";

/**
 * The directors' signatures at a document's foot: a row a director, each Pending until that
 * director signs the text as it stands on the dashboard, then the day they signed. The same
 * rows close every signed document (`SIGNED_DOCUMENTS`).
 */
export async function DocumentSignatures({ document }: { document: SignedDocumentKey }) {
  const { heading, statement } = signedDocument(document);
  const signers = await documentSigners(document);
  const title = `${SIGNATURES_ANCHOR}-title`;
  return (
    <section
      id={SIGNATURES_ANCHOR}
      aria-labelledby={title}
      className="mt-lg scroll-mt-bars border-hairline-2 border-t pt-lg"
    >
      <VStack spacing="md">
        <VStack>
          <Text as="h2" id={title} font="heading">
            {heading}
          </Text>
          <Text>{statement}</Text>
        </VStack>
        <div>
          {signers.map((signer) => (
            <div
              key={signer.id}
              className="grid grid-cols-2 items-center gap-md border-hairline-2 border-b py-sm"
            >
              <Text color="primary">{signer.name}</Text>
              <div className="flex h-hit-lg items-center justify-end">
                <Text font="subhead">
                  {signer.signedAt ? `Signed ${longDay(signer.signedAt)}` : "Pending"}
                </Text>
              </div>
            </div>
          ))}
        </div>
      </VStack>
    </section>
  );
}
