import { site } from "@ws/site";
import { ButtonLink, Card, HStack, PersonGlyph, Text, VStack } from "@ws/ui";

/** Where a guest's things are until they sign in, said once for every surface that keeps them. */
const KEPT_HERE = "Kept in this browser until you sign in.";

/**
 * The way for a guest to keep what they have with an account, as the account card heads iOS
 * Settings: a card with the person in a quiet circle, what signing in keeps as its title and
 * where it is kept until then beneath, and Sign in at the trailing end, the one action that leads,
 * which comes back to `next`.
 */
export function SignInNote({
  title,
  detail = KEPT_HERE,
  next,
}: {
  title: string;
  /** Where it is kept until then; the browser unless told. */
  detail?: string | null | undefined;
  next: string;
}) {
  return (
    <Card>
      <HStack spacing="md">
        <Text
          as="span"
          color="secondary"
          aria-hidden
          className="flex size-hit shrink-0 items-center justify-center rounded-pill bg-fill"
        >
          <PersonGlyph />
        </Text>
        <VStack spacing="xs" className="min-w-0 flex-1">
          <Text font="label" color="primary">
            {title}
          </Text>
          {detail ? <Text font="caption">{detail}</Text> : null}
        </VStack>
        <ButtonLink
          variant="primary"
          size="small"
          href={`${site.signIn}?next=${encodeURIComponent(next)}`}
        >
          Sign in
        </ButtonLink>
      </HStack>
    </Card>
  );
}
