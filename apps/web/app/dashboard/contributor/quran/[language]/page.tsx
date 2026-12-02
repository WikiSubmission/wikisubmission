import { ButtonLink, Grid, HStack, Meter, Text, VStack } from "@ws/ui";
import { notFound } from "next/navigation";
import { isLanguage, LANGUAGES } from "../../../../../lib/dashboard/quran-data";
import { count } from "../../../../../lib/format";
import { pageMeta } from "../../../../../lib/meta/page-meta";
import { requireTool } from "../../../_frame/access";
import { SheetTitle } from "../../../_frame/sheet-frame";
import { Group } from "../../../_frame/tab-page";
import { languageHref, workHref } from "../links";
import { languagePlace, languageProgress, suraTitles, versesBySura } from "../reads";
import { SuraList } from "./sura-list";

type Params = { params: Promise<{ language: string }> };

export async function generateMetadata({ params }: Params) {
  const { language } = await params;
  const l = LANGUAGES.find((x) => x.id === language);
  return pageMeta({
    kind: "page",
    title: l ? `${l.label} translation` : "Translation",
    description:
      "One language of the Quran: how far its verses, subtitles, footnotes and sura titles have come, and where to pick up.",
    path: languageHref(language),
    index: false,
  });
}

const of = (held: number, whole: number) =>
  held >= whole ? `All ${count(whole)}` : `${count(held)} of ${count(whole)}`;
const at = (id: string) => id.split(":").map(Number) as [number, number];

/**
 * A language in the sheet, for someone who comes back to it day after day: the way on (the
 * first verse missing something after the one they last wrote, so their place is kept, with the
 * first gap in the whole book beside it where that is somewhere else), what they wrote in it
 * today, how far each kind has come as a meter, and its suras, each with its own progress, for
 * going anywhere else. A verse's page walks on from there.
 */
export default async function LanguagePage({ params }: Params) {
  const { language } = await params;
  await requireTool("quran-translations", languageHref(language));
  if (!isLanguage(language)) notFound();
  const l = LANGUAGES.find((x) => x.id === language);
  if (!l) notFound();
  const [place, { whole, languages }, suras, bySura] = await Promise.all([
    languagePlace(language),
    languageProgress(),
    suraTitles(language),
    versesBySura(language),
  ]);
  const p = languages.find((x) => x.language === language);
  const href = (id: string) => {
    const [c, v] = at(id);
    return workHref(language, c, v);
  };
  const onward = place.resume
    ? {
        id: place.resume,
        label: `Continue at ${place.resume}`,
        why: `The next verse to write after ${place.last}, the last you wrote.`,
      }
    : place.missing
      ? {
          id: place.missing,
          label: `Write ${place.missing}`,
          why: "The first verse missing something.",
        }
      : {
          id: "1:1",
          label: "Read from 1:1",
          why: "Every verse has its words. Read it through to check them.",
        };
  // The first gap in the whole book, where their own place is further on.
  const earlier = place.missing && place.missing !== onward.id ? place.missing : null;
  const kinds = [
    { name: "Verses", held: p?.verses ?? 0, whole: whole.verses },
    { name: "Subtitles", held: p?.subtitles ?? 0, whole: whole.subtitles },
    { name: "Footnotes", held: p?.footnotes ?? 0, whole: whole.footnotes },
    { name: "Sura titles", held: p?.titles ?? 0, whole: whole.titles },
  ];
  return (
    <>
      <SheetTitle title={l.label} caption={l.native === l.label ? undefined : l.native} />
      <VStack spacing="lg">
        <VStack spacing="sm" alignment="leading">
          <HStack spacing="sm" className="flex-wrap">
            <ButtonLink variant="primary" href={href(onward.id)}>
              {onward.label}
            </ButtonLink>
            {earlier ? <ButtonLink href={href(earlier)}>First gap, {earlier}</ButtonLink> : null}
          </HStack>
          <Text font="caption">
            {onward.why}
            {place.today
              ? ` ${count(place.today)} ${place.today === 1 ? "change" : "changes"} from you today.`
              : ""}
          </Text>
        </VStack>
        <Group id="progress" title="How far it has come">
          <Grid cols={4} base={2} spacing="md">
            {kinds.map((k) => (
              <VStack key={k.name} spacing="xs">
                <Text font="label">{k.name}</Text>
                <Meter label={k.name} value={k.held} max={k.whole} surface="page" />
                <Text font="caption">{of(k.held, k.whole)}</Text>
              </VStack>
            ))}
          </Grid>
        </Group>
        <Group id="suras" title="Suras">
          <SuraList
            direction={l.dir}
            lang={l.lang}
            verseHref={workHref(language, 1, 1)}
            suras={suras.map((s) => ({
              number: s.number,
              title: s.title,
              english: s.english,
              verses: s.verses,
              held: Math.min(bySura[s.number] ?? 0, s.verses),
              href: workHref(language, s.number, 1),
            }))}
          />
        </Group>
      </VStack>
    </>
  );
}
