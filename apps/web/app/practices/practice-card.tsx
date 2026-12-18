import { Button, Card, HStack, Text, VStack } from "@ws/ui";

export function PracticeCard({
  title,
  line,
  action,
  onClick,
}: {
  title: string;
  line: string;
  action: string;
  onClick: () => void;
}) {
  return (
    <VStack width="sheet">
      <Card>
        <VStack spacing="sm">
          <Text as="h2" font="heading">
            {title}
          </Text>
          <Text>{line}</Text>
          <HStack>
            <Button variant="primary" onClick={onClick}>
              {action}
            </Button>
          </HStack>
        </VStack>
      </Card>
    </VStack>
  );
}
