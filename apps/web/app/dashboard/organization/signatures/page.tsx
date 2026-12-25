import { Avatar, List, Pill, Row, Text, VStack } from "@ws/ui";
import { SignatureMark } from "../../../../components/signature-mark";
import { SIGNATURES_ANCHOR, SIGNED_DOCUMENTS } from "../../../../content/signed-documents";
import { longDay } from "../../../../lib/format";
import { documentSigners } from "../../../../lib/signatures";
import { requireTool, toolMeta } from "../../_frame/access";
import { FlowPart } from "../../_frame/flow";
import { RemoveAll, Sign } from "./sign";

export const metadata = toolMeta("signatures");

/**
 * Every document the directors sign, with who has signed its text as it stands and the signature
 * each drew. A director signs their own here, drawing it and giving its day, and may sign again;
 * any director may remove a document's signatures, all at once. A text that has changed since is
 * pending again for everyone.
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
    <VStack spacing="xl">
      {documents.map(({ document, signers }) => {
        const mine = signers.find((s) => s.id === viewer.id);
        return (
          <FlowPart
            key={document.key}
            title={document.title}
            href={`${document.href}#${SIGNATURES_ANCHOR}`}
            add={
              signers.some((s) => s.signedAt) ? (
                <RemoveAll document={document.key} title={document.title} />
              ) : null
            }
            action={
              <>
                {mine ? (
                  <Sign
                    document={document.key}
                    title={document.title}
                    signed={Boolean(mine.signedAt)}
                  />
                ) : null}
                <Text as="span" font="caption">
                  Dated {longDay(document.version)}
                </Text>
              </>
            }
          >
            <List variant="panel">
              {signers.map((signer) => (
                <Row
                  key={signer.id}
                  leading={<Avatar name={signer.name} />}
                  title={signer.name}
                  {...(signer.signedOn ? { meta: `Signed ${longDay(signer.signedOn)}` } : {})}
                  trailing={
                    signer.mark ? (
                      <SignatureMark path={signer.mark} label={`Signature of ${signer.name}`} />
                    ) : (
                      <Pill tone={signer.signedAt ? "success" : "quiet"}>
                        {signer.signedAt ? "Signed" : "Pending"}
                      </Pill>
                    )
                  }
                />
              ))}
            </List>
          </FlowPart>
        );
      })}
    </VStack>
  );
}
