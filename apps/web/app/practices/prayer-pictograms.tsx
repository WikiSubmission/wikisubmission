import {
  BookGlyph,
  CalendarGlyph,
  HeartGlyph,
  HistoryGlyph,
  InfoGlyph,
  ListGlyph,
  PeopleGlyph,
  RepeatGlyph,
} from "@ws/ui";
import type { ReactNode } from "react";

/**
 * The prayer's positions and its preparations drawn as line pictograms, in the glyphs' manner
 * (a 24 square, a round stroke in the text's own ink), so they sit beside the site's glyphs as SF
 * Symbols sit together in the app. The positions are seen from the side, as the brochure draws them.
 */
function Pictogram({ children }: { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {children}
    </svg>
  );
}

const Floor = () => <path d="M3 21.5h18" opacity={0.4} />;

const STANDING = (
  <Pictogram>
    <circle cx="12" cy="4" r="2" />
    <path d="M12 6.5v7.5M12 8.5l-2.5 5M12 8.5l2.5 5M12 14l-2 7M12 14l2 7" />
  </Pictogram>
);

const HANDS_RAISED = (
  <Pictogram>
    <circle cx="12" cy="5" r="2" />
    <path d="M12 7.5v7M12 9.5L8.5 9 8 5M12 9.5l3.5-.5.5-4M12 14.5l-2 6.5M12 14.5l2 6.5" />
  </Pictogram>
);

const BOWING = (
  <Pictogram>
    <circle cx="18" cy="10.5" r="2" />
    <path d="M7.5 21v-9.5h8.5M14 11.5l-5.5 4.5" />
    <Floor />
  </Pictogram>
);

const PROSTRATION = (
  <Pictogram>
    <circle cx="18" cy="18.5" r="2" />
    <path d="M3.5 21h6l-.5-7.5 7 4M14 16.5l1 4.5" />
    <Floor />
  </Pictogram>
);

const SITTING = (
  <Pictogram>
    <circle cx="9" cy="5" r="2" />
    <path d="M9 7.5v9M9 10l4 6M9 16.5l5.5 4.5H4.5" />
    <Floor />
  </Pictogram>
);

const GREETING = (
  <Pictogram>
    <circle cx="12" cy="6" r="2" />
    <path d="M12 8.5v8M12 11l-3 5M12 11l3 5M7.5 21h9" />
    <path d="M6.5 4.5a6 6 0 0 0 0 4M17.5 4.5a6 6 0 0 1 0 4" />
  </Pictogram>
);

const CLOCK = (
  <Pictogram>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 7.5V12l3 2" />
  </Pictogram>
);

const DROP = (
  <Pictogram>
    <path d="M12 3.5c3 4 5.5 7 5.5 10a5.5 5.5 0 0 1-11 0c0-3 2.5-6 5.5-10Z" />
    <path d="M9.5 14a2.5 2.5 0 0 0 2.5 2.5" />
  </Pictogram>
);

const COMPASS = (
  <Pictogram>
    <circle cx="12" cy="12" r="8.5" />
    <path d="m14.5 9.5-1.5 4-3.5 1 1.5-4 3.5-1Z" />
  </Pictogram>
);

const SPEECH = (
  <Pictogram>
    <path d="M5 5.5h14a1.5 1.5 0 0 1 1.5 1.5v8a1.5 1.5 0 0 1-1.5 1.5h-7l-4 3v-3H5A1.5 1.5 0 0 1 3.5 15V7A1.5 1.5 0 0 1 5 5.5Z" />
    <path d="M8 10h8M8 12.5h5" />
  </Pictogram>
);

const VOICE = (
  <Pictogram>
    <path d="M4 10v4M8 7.5v9M12 5v14M16 7.5v9M20 10v4" />
  </Pictogram>
);

/** Each step's picture, by the step's id in the guide's copy; a step without one shows none. */
export const STEP_PICTURE: Record<string, ReactNode> = {
  what: STANDING,
  why: <HeartGlyph />,
  times: CLOCK,
  ablution: DROP,
  keeping: DROP,
  direction: COMPASS,
  intention: SPEECH,
  opening: HANDS_RAISED,
  key: <BookGlyph />,
  bowing: BOWING,
  rising: STANDING,
  prostration: PROSTRATION,
  "next-unit": <RepeatGlyph />,
  witness: SITTING,
  greeting: GREETING,
  units: <ListGlyph />,
  "god-alone": <InfoGlyph />,
  tone: VOICE,
  missed: <HistoryGlyph />,
  group: <PeopleGlyph />,
  friday: <CalendarGlyph />,
  "friday-sermons": SPEECH,
};
