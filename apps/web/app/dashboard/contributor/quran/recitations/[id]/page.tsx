import { Fact, Facts, VStack } from "@ws/ui";
import { notFound } from "next/navigation";
import { supabaseEnv } from "../../../../../../lib/auth/env";
import { count } from "../../../../../../lib/format";
import { pageMeta } from "../../../../../../lib/meta/page-meta";
import {
  languageLabel,
  RECITATION_LANGUAGES,
  RECITER_ID,
  recitationUrl,
} from "../../../../../../lib/quran/recitations";
import { requireTool } from "../../../../_frame/access";
import { EditableFact } from "../../../../_frame/editable-fact";
import { LiveSwitch } from "../../../../_frame/live-switch";
import { SheetTitle } from "../../../../_frame/sheet-frame";
import { Group } from "../../../../_frame/tab-page";
import { setRecitation, setRecitationInProgress, setRecitationPublished } from "../../actions";
import { recitationHref, recitationSuraHref } from "../../links";
import { recitation } from "../../reads";
import { RecitationUpload } from "./recitation-upload";
import { RemoveFiles } from "./remove-files";
import { SuraFiles } from "./sura-files";

type Params = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Params) {
  return pageMeta({
    kind: "page",
    title: "Recitation",
    description:
      "One recitation of the Quran: the reciter, its language, its files by sura, and whether readers hear it.",
    path: recitationHref((await params).id),
    index: false,
  });
}

/**
 * One recitation in the sheet: its reciter's name, the short name the player shows, its language, whether readers hear it (once
 * every verse has its file), a verse to hear, the way to add its files or remove every one (asked
 * first), and its files by sura, in the sura's order.
 */
export default async function RecitationSheet({ params }: Params) {
  const id = (await params).id;
  await requireTool("quran-recitations", recitationHref(id));
  if (!RECITER_ID.test(id)) notFound();
  const r = await recitation(id);
  if (!r) notFound();
  const whole = r.held >= r.verses;
  const sample = recitationUrl(supabaseEnv().url, id, 1, 1);
  return (
    <>
      <SheetTitle title={r.name} caption={languageLabel(r.language)} />
      <VStack spacing="lg">
        <Facts label="Recitation">
          <Fact name="Reciter">
            <EditableFact
              label="Reciter"
              value={r.name}
              editable
              field={{ kind: "text", maxLength: 80 }}
              save={setRecitation.bind(null, id, "name")}
            />
          </Fact>
          <Fact name="Short name">
            <EditableFact
              label="Short name"
              value={r.short_name}
              shown={r.short_name || "The name"}
              editable
              field={{ kind: "text", maxLength: 30, placeholder: "Abdul Basit" }}
              save={setRecitation.bind(null, id, "short_name")}
            />
          </Fact>
          <Fact name="Language">
            <EditableFact
              label="Language"
              value={r.language}
              shown={languageLabel(r.language)}
              editable
              field={{
                kind: "choice",
                options: RECITATION_LANGUAGES.map((l) => ({ value: l.id, label: l.label })),
              }}
              save={setRecitation.bind(null, id, "language")}
            />
          </Fact>
          <Fact name="Verses">
            {whole ? `All ${count(r.verses)}` : `${count(r.held)} of ${count(r.verses)}`}
          </Fact>
          <Fact name="In progress" detail="Still being recorded. Readers skip the verses it lacks.">
            <LiveSwitch
              label="In progress"
              value={r.in_progress}
              editable
              save={setRecitationInProgress.bind(null, id)}
            />
          </Fact>
          <Fact
            name="Live"
            detail={
              whole || r.in_progress
                ? "Readers hear it in the reader."
                : "Once every verse has its file."
            }
          >
            <LiveSwitch
              label="Live"
              value={r.published}
              editable={whole || r.published || (r.in_progress && r.held > 0)}
              save={setRecitationPublished.bind(null, id)}
            />
          </Fact>
        </Facts>
        {r.bySura[0]?.held ? (
          <Group id="hear" title="Hear 1:1">
            {/* biome-ignore lint/a11y/useMediaCaption: a recitation of a verse whose words are on the page */}
            <audio controls preload="none" src={sample} className="w-full" />
          </Group>
        ) : null}
        <Group id="files" title="Files">
          <VStack spacing="md">
            <RecitationUpload reciter={id} />
            <RemoveFiles reciter={id} name={r.name} held={r.held} />
          </VStack>
        </Group>
        <SuraFiles
          suras={r.bySura.map((s) => ({
            number: s.number,
            href: recitationSuraHref(id, s.number),
            title: s.title,
            verses: s.verses,
            held: s.held,
          }))}
        />
      </VStack>
    </>
  );
}
