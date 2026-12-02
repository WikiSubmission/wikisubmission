import { TRANSLATIONS } from "@ws/quran";
import { Fact, Facts, Text } from "@ws/ui";
import { publicLibrary } from "../../../lib/library";

/**
 * The translators of the Quran into each language, as the Library credits them on the
 * International shelf's works (`pnpm db quran:pdf` makes the works; Contributor's Credits names
 * the translators). English is Dr. Khalifa's and stands first; a language whose translator the
 * Library has not named yet says so, so the gap is seen where it is read.
 */
export async function TranslatorCredits() {
  const { data } = await publicLibrary()
    .from("library_catalog")
    .select("slug,title,author")
    .eq("section_slug", "international")
    .order("position");
  const works = data ?? [];
  if (!works.length) {
    return (
      <Text color="secondary">The editions are being prepared; the credits appear with them.</Text>
    );
  }
  return (
    <Facts label="Translators">
      {works.map((w) => {
        const language = Object.values(TRANSLATIONS).find((t) => t.label === w.title);
        return (
          <Fact
            key={w.slug}
            name={language ? `${w.title} (${language.native})` : (w.title ?? "")}
            href={`/library/work/${w.slug}`}
          >
            {w.author || "Translator not yet credited"}
          </Fact>
        );
      })}
    </Facts>
  );
}
