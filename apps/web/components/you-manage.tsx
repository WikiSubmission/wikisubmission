import { ButtonLink, CheckSeal, HStack, Spacer, Text } from "@ws/ui";

/**
 * On a public page, for someone who may change what it is about: one line saying so, the seal
 * beside its words, with the way to it on the dashboard at its end, as a community's page says it
 * (`CommunityHelp`). It stands on the page with no card. Nobody else sees it.
 */
export function YouManage({ what, href }: { what: string; href: string }) {
  return (
    <HStack spacing="sm" className="min-h-hit-xs">
      <CheckSeal />
      <Text as="span" color="primary" weight="medium">
        You manage this {what}
      </Text>
      <Spacer />
      <ButtonLink href={href} size="small">
        Manage
      </ButtonLink>
    </HStack>
  );
}
