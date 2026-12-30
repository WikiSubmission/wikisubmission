import { Fact, Facts, Text, VStack } from "@ws/ui";
import { notFound } from "next/navigation";
import { addressed } from "../../../../../../lib/dashboard/codes";
import { pageMeta } from "../../../../../../lib/meta/page-meta";
import { requireTool } from "../../../../_frame/access";
import { When } from "../../../../_frame/local-time";
import { SheetTitle } from "../../../../_frame/sheet-frame";
import { memberHref } from "../../../members/links";
import { DecideSuggestion } from "../../decide-suggestion";
import { suggestionHref } from "../../links";
import { suggestion } from "../../reads";

type Params = { params: Promise<{ id: string }> };

const DECISION: Record<string, string> = { made: "Change made", dismissed: "Dismissed" };

export async function generateMetadata({ params }: Params) {
  return pageMeta({
    kind: "page",
    title: "Suggestion",
    description:
      "One change someone suggested to a thing the site shows: who sent it, what it is about, what they said, and its answer.",
    path: suggestionHref({ code: (await params).id }),
    index: false,
  });
}

/**
 * One suggestion, in the sheet over Permission requests: what it is about (a community opens its
 * page), who sent it and when, and what they said in full; then, while it is open, a note to
 * them with Dismiss and Mark as made at the sheet's foot, or once decided, the answer, who gave it
 * and when. The bar names the subject alone, since the facts beneath say who sent it.
 */
export default async function SuggestionSheet({ params }: Params) {
  const asked = (await params).id;
  await requireTool("requests", suggestionHref({ code: asked }));
  const id = await addressed("suggestions", asked);
  const s = await suggestion(id);
  if (!s) notFound();
  const open = s.status === "open";
  return (
    <>
      <SheetTitle title={s.title} />
      <VStack spacing="lg">
        <Facts label="Suggestion">
          <Fact
            name="About"
            {...(s.kind === "community" ? { href: `/communities/${s.subject}` } : {})}
          >
            {s.title}
          </Fact>
          <Fact name="From" href={memberHref(s.profile_id)}>
            {s.person}
          </Fact>
          <Fact name="Sent">
            <When iso={s.created_at} />
          </Fact>
          {open ? null : (
            <>
              <Fact name="Decision">
                {s.decided_by
                  ? `${DECISION[s.status] ?? s.status} by ${s.decided_by}`
                  : (DECISION[s.status] ?? s.status)}
              </Fact>
              {s.answer ? <Fact name="Note">{s.answer}</Fact> : null}
              {s.decided_at ? (
                <Fact name="Decided">
                  <When iso={s.decided_at} />
                </Fact>
              ) : null}
            </>
          )}
        </Facts>
        <Text className="whitespace-pre-wrap">{s.body}</Text>
        {open ? <DecideSuggestion id={s.id} who={s.person} what={s.title} /> : null}
      </VStack>
    </>
  );
}
