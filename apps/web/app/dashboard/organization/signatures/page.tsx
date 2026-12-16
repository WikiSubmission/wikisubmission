import { List, Row, Text, TextLink, VStack } from "@ws/ui";
import { SIGNATURES_ANCHOR, SIGNED_DOCUMENTS } from "../../../../content/signed-documents";
import { longDay } from "../../../../lib/format";
import { documentSigners } from "../../../../lib/signatures";
import { requireTool, toolMeta } from "../../_frame/access";
import { Sign } from "./sign";

export const metadata = toolMeta("signatures");

/**
 * Every document the directors sign, with who has signed its text as it stands. A director signs
 * their own here; a text that has changed since is pending again for everyone.
 */
export default async function SignaturesPage() {
  const { viewer } = await requireTool("signatures");
  const documents = await Promise.all(
    SIGNED_DOCUMENTS.map(async (document) => ({
      document,
      signers: await documentSigners(document.key),
    })),
  );
  return (
    <VStack spacing="lg">
      {documents.map(({ document, signers }) => {
        const mine = signers.find((s) => s.id === viewer.id);
        return (
          <VStack key={document.key} spacing="sm">
            <VStack>
              <Text as="h2" font="heading">
                <TextLink font="heading" href={`${document.href}#${SIGNATURES_ANCHOR}`}>
                  {document.title}
                </TextLink>
              </Text>
              <Text font="caption">Text of {longDay(document.version)}</Text>
            </VStack>
            <List variant="panel">
              {signers.map((signer) => (
                <Row
                  key={signer.id}
                  title={signer.name}
                  trailing={signer.signedAt ? `Signed ${longDay(signer.signedAt)}` : "Pending"}
                />
              ))}
            </List>
            {mine && !mine.signedAt ? (
              <Sign document={document.key} title={document.title} />
            ) : null}
          </VStack>
        );
      })}
    </VStack>
  );
}
