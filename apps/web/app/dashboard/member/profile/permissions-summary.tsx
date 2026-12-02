import "server-only";

import { atLeast } from "@ws/db";
import { Disclosure, Fact, Facts, HStack, Table, TableRow, Text, TextLink, VStack } from "@ws/ui";
import { PERMISSIONS } from "../../../../content/access";
import type { Viewer } from "../../../../lib/auth/server";
import { stepWords } from "../../../../lib/dashboard/contributions";
import { When } from "../../_frame/local-time";
import { PermissionPills } from "../../_frame/permission-pills";
import { Group } from "../../_frame/tab-page";
import { StopEditing, Withdraw } from "../access/access-actions";
import { accessOf } from "../access/reads";

/** A permission's or a request's name, a community's linking to its page, where its Edit stands. */
const named = (title: string, community: string | null) =>
  community ? <TextLink href={`/communities/${community}`}>{title}</TextLink> : title;

/**
 * What the person may do, as a section of their Profile, kept to a glance: pills for what they
 * manage, what else they edit and what they have asked for (everything, for a developer and
 * above), the same grammar as the directory. Each permission by name with Stop editing, each
 * open request with its note and Withdraw, and every step on their record are one fold away, so
 * the section is as tall at one permission as at fifteen. The role is on their card. A member who
 * holds nothing and has asked for nothing has no such section.
 */
export async function PermissionsSummary({ viewer }: { viewer: Viewer }) {
  const { grants, open, steps } = await accessOf();
  const everything = atLeast(viewer.role, "developer");
  const contributor = atLeast(viewer.role, "contributor");
  if (!contributor && !grants.length && !open.length && !steps.length) return null;
  const held = everything ? [] : grants;
  const labels = held.map((g) => ({ title: g.title, manages: g.community !== null }));
  const glance =
    everything || held.length || open.length ? (
      <HStack spacing="xs" wrap>
        <PermissionPills
          grants={labels}
          requested={open.map((r) => r.title)}
          everything={everything}
        />
      </HStack>
    ) : (
      <Text as="span" font="subhead" color="secondary">
        {PERMISSIONS.none}
      </Text>
    );
  const rows = held.length > 0 || open.length > 0;
  if (!rows && !steps.length) {
    return (
      <Group id="permissions" title={PERMISSIONS.title}>
        {glance}
      </Group>
    );
  }
  return (
    <Group id="permissions" title={PERMISSIONS.title}>
      <Disclosure summary={glance}>
        <VStack spacing="sm" className="pt-sm">
          {rows ? (
            <Facts label={PERMISSIONS.title}>
              {held.map((g) => (
                <Fact
                  key={`${g.concern}:${g.scope}`}
                  name={named(g.title, g.community)}
                  detail={null}
                >
                  <StopEditing concern={g.concern} scope={g.scope} title={g.title} />
                </Fact>
              ))}
              {open.map((r) => (
                <Fact key={r.id} name={named(r.title, r.community)} detail={r.note || null}>
                  <Withdraw id={r.id} />
                </Fact>
              ))}
            </Facts>
          ) : null}
          {steps.length ? (
            <Disclosure
              summary={
                <Text as="span" font="label">
                  {PERMISSIONS.history}
                </Text>
              }
            >
              <Table
                label={PERMISSIONS.history}
                columns={[
                  { key: "what", header: "What", name: true },
                  { key: "step", header: "Step", wrap: true },
                  { key: "when", header: "When", kind: "mono", alignment: "trailing" },
                ]}
              >
                {steps.map((s) => (
                  <TableRow
                    key={s.id}
                    cells={{
                      what: s.title,
                      step: s.note
                        ? `${stepWords(s.kind, s.actor)}: ${s.note}`
                        : stepWords(s.kind, s.actor),
                      when: <When iso={s.created_at} />,
                    }}
                  />
                ))}
              </Table>
            </Disclosure>
          ) : null}
        </VStack>
      </Disclosure>
    </Group>
  );
}
