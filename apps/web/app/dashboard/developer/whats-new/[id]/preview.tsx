import { Card, Text, VStack } from "@ws/ui";
import { Group } from "../../../_frame/tab-page";
import type { Feature } from "../fields";

/**
 * The edition as the app lists it, in Notices and under What's New in Settings
 * (`WhatsNewSection`): its version over its features, each a name and its line, and its title
 * beneath where it has one. The app draws each feature's symbol or picture beside it.
 */
export function EditionPreview({
  version,
  title,
  features,
}: {
  version: string;
  /** The edition's own title, a line beneath its features; empty for none. */
  title: string;
  features: Feature[];
}) {
  return (
    <Group
      id="preview-app"
      title="In the app"
      note="The five newest editions stand in Notices, with a dot on the bell until the newest is seen, and every one is kept under What's New in Settings."
    >
      <VStack width="status" spacing="xs" className="w-full">
        <Text as="p" font="caption" color="secondary">
          Version {version}
        </Text>
        <Card>
          {features.length ? (
            <VStack spacing="md">
              {features.map((f) => (
                <VStack key={f.id} spacing="xs">
                  <Text as="p" font="label" color="primary">
                    {f.title}
                  </Text>
                  <Text as="p" font="subhead" color="secondary">
                    {f.body}
                  </Text>
                </VStack>
              ))}
            </VStack>
          ) : (
            <Text font="subhead" color="secondary">
              Its features will stand here.
            </Text>
          )}
        </Card>
        {title ? (
          <Text as="p" font="caption" color="secondary">
            {title}
          </Text>
        ) : null}
      </VStack>
    </Group>
  );
}
