import { CheckSeal, Disclosure, HStack, Spacer, Text, VStack } from "@ws/ui";
import { Branches } from "../../../components/communities/branches";
import { SuggestChange } from "../../../components/suggestions/suggest-change";
import { COMMUNITY_HELP } from "../../../content/communities";
import { CommunityEditAccess } from "./edit-access";

/**
 * A community page's last section, above the footnote, set apart by a hairline under its own
 * folding title as Prayer times is, its buttons hung from the title on the page's tree, a line
 * each and no other words: Request to manage, which asks to manage it
 * (`CommunityEditAccess`), and Suggest a change, which sends one change for whoever keeps it to
 * make, without taking on the upkeep (`SuggestChange`). For someone who keeps it, the one line
 * says so, the seal leading, with Edit at its end.
 */
export function CommunityHelp({
  id,
  city,
  standing,
}: {
  id: string;
  city: string;
  standing: "edit" | "asked" | "ask" | "signin";
}) {
  return (
    // Folded at first, as Prayer times is.
    <Disclosure
      heading="h2"
      className="border-t border-hairline-1 pt-xl"
      summary={COMMUNITY_HELP.title}
    >
      <div className="pt-md">
        {standing === "edit" ? (
          <Branches controls>
            <HStack spacing="sm" className="h-hit-xs">
              <CheckSeal />
              <Text as="span" color="primary" className="font-medium">
                {COMMUNITY_HELP.yours(city)}
              </Text>
              <Spacer />
              <CommunityEditAccess id={id} city={city} standing="edit" row />
            </HStack>
          </Branches>
        ) : (
          <Branches controls>
            <CommunityEditAccess id={id} city={city} standing={standing} row />
            <SuggestChange
              kind="community"
              subject={id}
              what={city}
              signedIn={standing !== "signin"}
              back={`/communities/${id}`}
            />
          </Branches>
        )}
      </div>
    </Disclosure>
  );
}

/** One of a vicinity's places, as its Help section asks about it. */
export interface HelpPlace {
  id: string;
  city: string;
  standing: "edit" | "asked" | "ask" | "signin";
}

/**
 * A vicinity's Help section, set as a community's is (`CommunityHelp`), folded under its title
 * above the footnote: each of its places on the page's tree, its name, then Request to manage and
 * Suggest a change for that listing; for one the reader keeps, the seal and Edit.
 */
export function VicinityHelp({ places, back }: { places: readonly HelpPlace[]; back: string }) {
  return (
    <Disclosure
      heading="h2"
      className="border-t border-hairline-1 pt-xl"
      summary={COMMUNITY_HELP.titleMany}
    >
      <div className="pt-md">
        <Branches>
          {places.map((p) => (
            <VStack key={p.id} spacing="xs">
              <Text as="span" font="label" color="primary">
                {p.city}
              </Text>
              {p.standing === "edit" ? (
                <HStack spacing="sm" className="h-hit-xs">
                  <CheckSeal />
                  <Text as="span" color="primary" className="font-medium">
                    {COMMUNITY_HELP.yours(p.city)}
                  </Text>
                  <Spacer />
                  <CommunityEditAccess id={p.id} city={p.city} standing="edit" row />
                </HStack>
              ) : (
                <HStack spacing="sm" wrap>
                  <CommunityEditAccess id={p.id} city={p.city} standing={p.standing} row />
                  <SuggestChange
                    kind="community"
                    subject={p.id}
                    what={p.city}
                    signedIn={p.standing !== "signin"}
                    back={back}
                  />
                </HStack>
              )}
            </VStack>
          ))}
        </Branches>
      </div>
    </Disclosure>
  );
}
