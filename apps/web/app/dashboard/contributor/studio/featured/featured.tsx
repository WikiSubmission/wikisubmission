"use client";

import { EmptyState, Pill } from "@ws/ui";
import type { ComponentProps } from "react";
import { Failure } from "../../../../../components/failure";
import { AlbumPicture } from "../../../../../components/studio/album-picture";
import { StudioPicture } from "../../../../../components/studio/studio-picture";
import { countOf, FEATURED, states, typeOf } from "../../../../../lib/studio";
import { useDragOrder } from "../../../_frame/drag-order";
import {
  Flow,
  FlowBody,
  FlowIntro,
  FlowName,
  FlowPart,
  FlowRow,
  FlowRows,
  useFlow,
} from "../../../_frame/flow";
import { useListSearch } from "../../library/list-search";
import { orderFeatured } from "../actions";
import { FeatureButton } from "../feature";
import type { FeaturedAt } from "../filing";
import { collectionPage, featuredPage, filePage, studioHome } from "../links";
import type { FeaturedPiece, Piece } from "../reads";

interface FeaturedProps {
  featured: FeaturedPiece[];
  more: { collections: Piece[]; files: Piece[] };
  q: string;
}

/** What leads Studio's front: its order, dragged into place, and beneath it what could join. */
export function FeaturedPage(props: FeaturedProps) {
  return (
    <Flow>
      <Page {...props} />
    </Flow>
  );
}

function Page({ featured, more, q }: FeaturedProps) {
  const { editable, run } = useFlow();
  const { search } = useListSearch(q, featuredPage);
  const ids = featured.map((f) => f.id);
  const byHand = featured.some((f) => f.place !== null);
  const order = useDragOrder(featured, {
    shape: featured.map((f) => `${f.id}:${f.place}:${f.live}:${f.title}`).join("|"),
    name: (f) => f.title,
    save: orderFeatured,
  });
  const found = more.collections.length + more.files.length > 0;
  return (
    <FlowBody
      name={
        <FlowIntro
          name={<FlowName label="Section" value={FEATURED} section={studioHome} />}
          parts={
            featured.length > 1
              ? [
                  "Shown ",
                  {
                    key: "order",
                    text: byHand ? "in your own order" : "newest first",
                    still: !editable,
                    value: byHand ? "custom" : "newest",
                    choices: [
                      { value: "newest", label: "Newest first" },
                      { value: "custom", label: "Your own order" },
                    ],
                    save: async (next) => {
                      await run(
                        orderFeatured(next === "custom" ? ids : []),
                        "Featured order saved",
                        () => orderFeatured(byHand ? ids : []),
                      );
                      return null;
                    },
                  },
                  ".",
                ]
              : undefined
          }
        />
      }
    >
      {featured.length ? (
        <FlowRows>
          {order.ordered.map((f) => (
            <PieceRow
              key={f.id}
              piece={f}
              featured={f}
              grip={featured.length > 1 ? order.grip(f) : null}
              place={order.target(f.id)}
              drag={order.dragging === f.id ? "held" : order.landing(f.id) ? "landing" : undefined}
            />
          ))}
        </FlowRows>
      ) : (
        <EmptyState>Nothing is featured, so Studio leaves the section out.</EmptyState>
      )}
      {order.why ? <Failure why={order.why} /> : null}
      {editable ? (
        <FlowPart title="Add to Featured" action={search("Search what is live")}>
          {found ? (
            <FlowRows>
              {[...more.collections, ...more.files].map((p) => (
                <PieceRow key={p.of} piece={p} featured={null} />
              ))}
            </FlowRows>
          ) : (
            <EmptyState>Nothing here matches.</EmptyState>
          )}
        </FlowPart>
      ) : null}
    </FlowBody>
  );
}

function PieceRow({
  piece: { of: id, title, file, held, live },
  featured,
  ...rest
}: { piece: Piece; featured: FeaturedAt | null } & Pick<
  ComponentProps<typeof FlowRow>,
  "grip" | "place" | "drag"
>) {
  return (
    <FlowRow
      {...rest}
      href={file ? filePage(id) : collectionPage(id)}
      picture={
        file ? (
          <StudioPicture file={file} shape="row" />
        ) : (
          <AlbumPicture album={{ ...held, picture: null }} shape="row" />
        )
      }
      title={title}
      note={file ? typeOf(file) : `Collection, ${countOf(held.firsts, held.pieces)}`}
      // It keeps its place, and is back on the front once it is live again.
      marks={live ? null : <Pill>{states.draft}</Pill>}
      actions={<FeatureButton small id={id} title={title} featured={featured} />}
    />
  );
}
