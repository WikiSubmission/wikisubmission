import { atLeast, isUuid } from "@ws/db";
import { PageSheetFooter } from "@ws/reader";
import { Fact, Facts, Table, TableRow, VStack } from "@ws/ui";
import { notFound } from "next/navigation";
import { pageMeta } from "../../../../../../lib/meta/page-meta";
import { requireTool } from "../../../../_frame/access";
import { When } from "../../../../_frame/local-time";
import { SheetTitle } from "../../../../_frame/sheet-frame";
import { Group } from "../../../../_frame/tab-page";
import { memberHref } from "../../../../organization/members/links";
import { DeliveryDetail, DeliveryStatusPill } from "../../delivery-status";
import { DeviceState } from "../../device-state";
import { deviceHref } from "../../links";
import { DELIVERY_PAGE, deliveries, device, KIND_LABEL, streamLabel } from "../../reads";
import { DeviceSwitch, ForgetDevice } from "../device-controls";

type Params = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Params) {
  return pageMeta({
    kind: "page",
    title: "Device",
    description:
      "One device that takes notifications: whose it is, where it stands, and what the worker planned and sent to it.",
    path: deviceHref(decodeURIComponent((await params).id)),
    index: false,
  });
}

/**
 * One device, in the sheet over Devices: whether it is on, which an admin may switch, or that its
 * push service refused it and why; whose it is, its kind and build; then what was planned and sent
 * to it, newest first; and, for an admin, Remove at the leading end of the sheet's foot.
 */
export default async function DeviceSheet({ params }: Params) {
  const id = decodeURIComponent((await params).id);
  if (!isUuid(id)) notFound();
  const { tool, viewer } = await requireTool("notification-devices", deviceHref(id));
  const editable = atLeast(viewer.role, tool.changes ?? tool.minimum);
  const [d, sent] = await Promise.all([device(id), deliveries({ device: id })]);
  if (!d) notFound();
  return (
    <>
      <SheetTitle title={d.label} caption={d.owner ?? "Guest"} />
      {editable ? (
        <PageSheetFooter>
          <div className="me-auto">
            <ForgetDevice id={d.id} />
          </div>
        </PageSheetFooter>
      ) : null}
      <VStack spacing="lg">
        <Facts label="Device">
          {d.disabled_at ? (
            <>
              <Fact name="State">
                <DeviceState device={d} />
              </Fact>
              <Fact name="Why">{d.disabled_reason ?? "Not given"}</Fact>
            </>
          ) : (
            <Fact name="On">
              <DeviceSwitch id={d.id} value={d.enabled} editable={editable} />
            </Fact>
          )}
          {d.owner && d.user_id ? (
            <Fact name="Owner" href={memberHref(d.user_id)}>
              {d.owner}
            </Fact>
          ) : (
            <Fact name="Owner">Guest</Fact>
          )}
          <Fact name="Kind">
            {[KIND_LABEL[d.kind] ?? d.kind, d.environment].filter(Boolean).join(", ")}
          </Fact>
          {d.app_version ? <Fact name="App">{d.app_version}</Fact> : null}
          <Fact name="Language">{d.locale ?? "Not given"}</Fact>
          <Fact name="Added">
            <When iso={d.created_at} />
          </Fact>
          <Fact name="Last seen">
            <When iso={d.seen_at} />
          </Fact>
        </Facts>
        <Group id="device-deliveries" title="Deliveries">
          <Table
            label="Deliveries"
            expandable
            columns={[
              { key: "stream", header: "Notification" },
              { key: "due", header: "Due", kind: "mono", size: "fit", wide: true },
              { key: "status", header: "Status", size: "fit" },
            ]}
            footer={sent.length === DELIVERY_PAGE ? `The latest ${DELIVERY_PAGE}` : undefined}
            empty="Nothing planned or sent yet."
          >
            {sent.map((s) => (
              <TableRow
                key={s.id}
                detail={<DeliveryDetail delivery={s} />}
                cells={{
                  due: <When iso={s.due_at} />,
                  stream: streamLabel(s.stream, s.test),
                  status: <DeliveryStatusPill status={s.status} />,
                }}
              />
            ))}
          </Table>
        </Group>
      </VStack>
    </>
  );
}
