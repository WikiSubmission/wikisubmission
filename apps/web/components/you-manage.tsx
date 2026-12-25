import { ButtonLink, Card, CheckSeal, HStack, Text, VStack } from "@ws/ui";

/**
 * On a public page, for someone who may change what it is about: that they manage it, why, and the
 * way to it on the dashboard. Nobody else sees it.
 */
export function YouManage({ what, why, href }: { what: string; why: string; href: string }) {
  return (
    <Card className="w-full">
      <HStack spacing="sm" wrap className="justify-between">
        <HStack spacing="sm" className="min-w-0">
          <CheckSeal />
          <VStack className="min-w-0">
            <Text as="span" font="label">
              You manage this {what}
            </Text>
            <Text as="span" font="caption" color="secondary">
              {why}
            </Text>
          </VStack>
        </HStack>
        <ButtonLink href={href}>Manage in dashboard</ButtonLink>
      </HStack>
    </Card>
  );
}
