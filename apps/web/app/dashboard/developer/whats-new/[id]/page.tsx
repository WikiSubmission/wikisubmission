import { atLeast } from "@ws/db";
import { PageSheetFooter } from "@ws/reader";
import { Fact, Facts, VStack } from "@ws/ui";
import { notFound } from "next/navigation";
import { addressed } from "../../../../../lib/dashboard/codes";
import { pageMeta } from "../../../../../lib/meta/page-meta";
import { requireTool } from "../../../_frame/access";
import { EditableFact } from "../../../_frame/editable-fact";
import { LiveSwitch } from "../../../_frame/live-switch";
import { When } from "../../../_frame/local-time";
import { RemoveRecord } from "../../../_frame/remove-record";
import { SheetTitle } from "../../../_frame/sheet-frame";
import { removeEdition, setEdition, setEditionPublished } from "../actions";
import {
  defaultTitle,
  drawsSymbols,
  editionState,
  MAX_EDITION_TITLE,
  PLATFORMS,
  type Platform,
} from "../fields";
import { editionHref } from "../links";
import { editionById } from "../reads";
import { FeatureList } from "./feature-list";
import { EditionPreview } from "./preview";

type Params = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Params) {
  return pageMeta({
    kind: "page",
    title: "Edition",
    description:
      "One edition of What's New: its version, its title, whether it is published, and its features in the order the apps draw them.",
    path: editionHref({ code: (await params).id }),
    index: false,
  });
}

/**
 * One edition, in the sheet: Published, the switch that puts it before readers (closed to an
 * edition with no feature); its version and title, each changed in place; its features as rows
 * dragged into order, each opening its dialog, with the pill that adds one; the sheet as the app
 * draws it; and, for an admin, Remove edition at the leading end of the sheet's foot, asked first.
 */
export default async function EditionSheet({ params }: Params) {
  const asked = (await params).id;
  const { tool, viewer } = await requireTool("whats-new", editionHref({ code: asked }));
  const id = await addressed("whats_new_editions", asked);
  const e = await editionById(id);
  if (!e) notFound();
  const editable = atLeast(viewer.role, tool.changes ?? tool.minimum);
  return (
    <>
      <SheetTitle title={`Version ${e.version}`} caption={editionState(e.published_at)} />
      {editable ? (
        <PageSheetFooter>
          <div className="me-auto">
            <RemoveRecord
              label="Remove edition"
              note={`Version ${e.version}'s edition will be gone from the apps and this list.`}
              remove={removeEdition.bind(null, e.id)}
              back={tool.href}
            />
          </div>
        </PageSheetFooter>
      ) : null}
      <VStack spacing="lg">
        <Facts label="Edition">
          <Fact name="Published">
            <LiveSwitch
              label="Published"
              value={Boolean(e.published_at)}
              editable={editable}
              save={setEditionPublished.bind(null, e.id)}
            />
          </Fact>
          <Fact name="App">{PLATFORMS[e.platform as Platform] ?? e.platform}</Fact>
          <Fact name="Version">
            <EditableFact
              label="Version"
              value={e.version}
              editable={editable}
              field={{ kind: "text", maxLength: 20, placeholder: "4.5" }}
              save={setEdition.bind(null, e.id, "version")}
            />
          </Fact>
          <Fact name="Title">
            <EditableFact
              label="Title"
              value={e.title}
              shown={e.title || defaultTitle(e.version)}
              editable={editable}
              field={{
                kind: "text",
                maxLength: MAX_EDITION_TITLE,
                placeholder: defaultTitle(e.version),
              }}
              save={setEdition.bind(null, e.id, "title")}
            />
          </Fact>
          {e.published_at ? (
            <Fact name="First published">
              <When iso={e.published_at} />
            </Fact>
          ) : null}
          <Fact name="Changed">
            <When iso={e.updated_at} />
          </Fact>
        </Facts>
        <FeatureList
          edition={e.id}
          features={e.features}
          editable={editable}
          symbols={drawsSymbols(e.platform)}
        />
        <EditionPreview version={e.version} title={e.title} features={e.features} />
      </VStack>
    </>
  );
}
