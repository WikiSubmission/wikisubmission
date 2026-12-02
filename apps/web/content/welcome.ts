/** The steps after a sign-in (`/signin/welcome`), as the app's onboarding words them. */
export const WELCOME = {
  greeting: (first: string) => (first ? `Welcome, ${first}` : "Welcome"),
  religion: "What is your religion?",
  religionLine: "It is yours to give, and you can change or remove it any time.",
  communityLine: "Submitters who gather near you. Choose yours if you belong to one.",
  later: "Not now",
} as const;
