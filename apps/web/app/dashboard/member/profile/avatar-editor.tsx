"use client";

import {
  CheckGlyph,
  Chip,
  ChipGroup,
  cn,
  EditGlyph,
  FieldDialog,
  focusRing,
  type GeometryTone,
  GlyphButton,
  geometryFor,
  PhotoGlyph,
  Text,
  UI_COPY,
  VStack,
} from "@ws/ui";
import { useRouter } from "next/navigation";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import { NOT_SAVED } from "../../../../content/errors";
import { browserAuth } from "../../../../lib/auth/client";
import { useViewer } from "../../../../lib/auth/viewer";
import {
  AVATAR_BUCKET,
  AVATAR_SIDE,
  AVATAR_TONES,
  type AvatarLetters,
  type AvatarStyle,
  avatarName,
  type Crop,
  initialCrop,
  lettersOf,
  MADE_TYPE,
  PHOTO_ACCEPT,
  PHOTO_LARGEST,
  PHOTO_QUALITY,
  PHOTO_TYPE,
  twoLetters,
} from "../../../../lib/avatars";
import {
  drawMade,
  drawPicture,
  encoded,
  loadPicture,
  type MadeLook,
  photoSquare,
  readPhoto,
} from "./avatar-drawing";
import { PhotoAdjust } from "./photo-adjust";

const TONE_LABEL: Record<GeometryTone, string> = {
  indigo: "Indigo",
  teal: "Teal",
  sage: "Sage",
  amber: "Amber",
  rose: "Rose",
  plum: "Plum",
};

const LETTERS_LABEL: Record<AvatarLetters, string> = {
  one: "First",
  two: "First + Last",
};

/** What the preview shows: the picture as it stands, or one made here. */
type Source = "current" | "made";

/** The look of a picture made here, read from the page so it is the tokens' own tone and face. */
function lookOf(canvas: HTMLCanvasElement, tone: GeometryTone, letters: string): MadeLook {
  const css = getComputedStyle(canvas);
  return {
    tone: css.getPropertyValue(`--color-tile-${tone}`).trim(),
    ink: css.getPropertyValue("--color-accent-ink").trim(),
    font: css.fontFamily,
    letters,
  };
}

/**
 * The person's picture, changed in a dialog: a photo of their own, cut to its middle square, or
 * one made here from a tile tone and their letters, shown in a live preview. A photo is chosen
 * from the card that stands apart for it, pressed or with a file dropped on it, then adjusted
 * (`PhotoAdjust`) in place of the choices: Use photo sends the square it keeps, Back returns to
 * the choices and sends nothing. Saving sends the picture to their folder of the avatars bucket under a new name, sets it with `set_avatar` and
 * removes the one it replaced; Remove, once a picture is chosen, asks, then goes back to the
 * provider's picture or the monogram. The dialog opens on what shows now, or on the settings of a
 * picture made here, and Save stays closed until something differs.
 */
export function AvatarEditor({
  userId,
  name,
  shown,
  chosen,
  style,
  provided,
}: {
  userId: string;
  name: string;
  /** The picture every surface shows now, if any. */
  shown: string | null;
  /** Whether the person has chosen a picture (`avatar_path`), which Remove takes away. */
  chosen: boolean;
  /** The settings of a picture made here, which the dialog reopens on. */
  style: AvatarStyle | null;
  /** Whether the sign-in provider gave a picture, which shows again once the chosen one goes. */
  provided: boolean;
}) {
  const router = useRouter();
  const { reload } = useViewer();
  const fallback = geometryFor(name).tone;
  const two = twoLetters(name);
  // First + Last is offered only where the name has a last word; a saved two reads as one without.
  const opening = (): AvatarStyle => ({
    tone: style?.tone ?? fallback,
    letters: style?.letters === "two" && two ? "two" : "one",
  });
  const [open, setOpen] = useState(false);
  const [asking, setAsking] = useState(false);
  const [source, setSource] = useState<Source>(style ? "made" : "current");
  const [draft, setDraft] = useState<AvatarStyle>(opening);
  // A photo being adjusted, read from its file, and where it is cut; the dialog shows it while set.
  const [photo, setPhoto] = useState<HTMLCanvasElement | null>(null);
  const [crop, setCrop] = useState<Crop>({ zoom: 1, cx: 0, cy: 0 });
  const [busy, setBusy] = useState(false);
  const [why, setWhy] = useState<string | null>(null);
  const preview = useRef<HTMLCanvasElement>(null);
  const file = useRef<HTMLInputElement>(null);

  const begin = () => {
    setSource(style ? "made" : "current");
    setDraft(opening());
    setPhoto(null);
    setWhy(null);
    setOpen(true);
  };

  // The preview, drawn again whenever what it shows changes.
  useEffect(() => {
    const canvas = preview.current;
    if (!open || !canvas) return;
    let live = true;
    if (source === "made") {
      drawMade(canvas, lookOf(canvas, draft.tone, lettersOf(name, draft.letters)));
    } else {
      // What shows now: the monogram, and the picture over it once it loads, as Avatar draws them.
      drawMade(canvas, lookOf(canvas, fallback, lettersOf(name, "one")));
      if (shown)
        void loadPicture(shown).then((image) => {
          if (live && image) drawPicture(canvas, image);
        });
    }
    return () => {
      live = false;
    };
  }, [open, source, draft, shown, fallback, name]);

  const choosePhoto = async (picked: File | undefined) => {
    if (!picked || busy) return;
    setWhy(null);
    if (picked.size > PHOTO_LARGEST) return setWhy("Choose a photo of 10 MB or less.");
    const canvas = preview.current;
    if (!canvas) return;
    try {
      const read = await readPhoto(picked);
      setCrop(initialCrop(read.width, read.height));
      setPhoto(read);
    } catch {
      setWhy("This browser cannot read that photo. Choose a JPEG, PNG or WebP.");
    }
  };

  // Sends the file, sets it, then removes the one it replaced; a failure leaves the old one.
  const save = async () => {
    const canvas = preview.current;
    if (!canvas || (!photo && source === "current")) return;
    setBusy(true);
    setWhy(null);
    try {
      let blob: Blob;
      let type: typeof PHOTO_TYPE | typeof MADE_TYPE;
      if (photo) {
        type = PHOTO_TYPE;
        const ground = getComputedStyle(canvas).getPropertyValue(`--color-tile-${fallback}`).trim();
        blob = await encoded(photoSquare(photo, crop, ground), type, PHOTO_QUALITY);
      } else {
        type = MADE_TYPE;
        const drawn = document.createElement("canvas");
        drawn.width = AVATAR_SIDE;
        drawn.height = AVATAR_SIDE;
        drawMade(drawn, lookOf(canvas, draft.tone, lettersOf(name, draft.letters)));
        blob = await encoded(drawn, type);
      }
      const db = browserAuth();
      const bucket = db.storage.from(AVATAR_BUCKET);
      const path = avatarName(userId, type);
      const sent = await bucket.upload(path, blob, {
        contentType: type,
        cacheControl: "31536000",
        upsert: false,
      });
      if (sent.error) return setWhy("Not sent. Try again.");
      const set = await db.rpc(
        "set_avatar",
        photo ? { p_path: path } : { p_path: path, p_style: { ...draft } },
      );
      if (set.error) {
        await bucket.remove([path]);
        return setWhy(NOT_SAVED);
      }
      // The picture it replaced; one left behind costs a little room and nothing else.
      if (set.data) await bucket.remove([set.data]);
      setPhoto(null);
      setOpen(false);
      reload();
      router.refresh();
    } catch {
      setWhy(NOT_SAVED);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    setWhy(null);
    const db = browserAuth();
    const cleared = await db.rpc("clear_avatar");
    if (cleared.error) {
      setBusy(false);
      return setWhy("Not removed. Try again.");
    }
    if (cleared.data) await db.storage.from(AVATAR_BUCKET).remove([cleared.data]);
    setBusy(false);
    setAsking(false);
    setOpen(false);
    reload();
    router.refresh();
  };

  const making = source === "made";
  const canSave =
    Boolean(photo) || (making && (style?.tone !== draft.tone || style?.letters !== draft.letters));
  const choose = (next: Partial<AvatarStyle>) => {
    setDraft((d) => ({ ...d, ...next }));
    setSource("made");
    setWhy(null);
  };
  const offered: AvatarLetters[] = two ? ["one", "two"] : ["one"];
  const back = () => {
    setPhoto(null);
    setWhy(null);
  };

  return (
    <>
      {/* The pencil over the picture's corner, as the app's Settings has it. */}
      <GlyphButton
        variant="glass"
        aria-label="Change picture"
        title="Change picture"
        onClick={begin}
        // A size under the bar's glyphs, so the pencil stays a mark on the picture's corner.
        className="size-hit-xs"
      >
        <EditGlyph />
      </GlyphButton>
      <FieldDialog
        open={open && !asking}
        // While a photo is adjusted, the way out is back to the choices, Escape and the scrim too.
        onClose={photo ? back : () => setOpen(false)}
        title="Picture"
        onSave={() => void save()}
        canSave={canSave}
        busy={busy}
        error={why}
        saveLabel={photo ? "Use photo" : undefined}
        cancelLabel={photo ? UI_COPY.back : undefined}
        onRemove={chosen && !photo ? () => setAsking(true) : undefined}
      >
        <VStack spacing="md">
          {/* Kept while a photo is adjusted, hidden, so the choices come back on its drawing. */}
          <canvas
            ref={preview}
            width={AVATAR_SIDE}
            height={AVATAR_SIDE}
            role="img"
            aria-label="Your picture"
            className={cn("size-figure-section shrink-0 self-center", photo && "hidden")}
          />
          {photo ? (
            <PhotoAdjust photo={photo} crop={crop} onCrop={setCrop} disabled={busy} />
          ) : (
            <>
              {/* The photo's own card, an empty one waiting to be filled: pressed, or a file dropped on it. */}
              <button
                type="button"
                disabled={busy}
                onClick={() => file.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  void choosePhoto(e.dataTransfer.files[0]);
                }}
                className={cn(
                  "flex h-hit-lg flex-col items-center justify-center gap-xs rounded-card border border-dashed border-hairline-2 hover:bg-hover disabled:opacity-disabled",
                  focusRing,
                )}
              >
                <PhotoGlyph color="secondary" aria-hidden />
                <Text as="span" font="label">
                  Choose a photo
                </Text>
              </button>
              <input
                ref={file}
                type="file"
                hidden
                accept={PHOTO_ACCEPT}
                onChange={(e) => {
                  void choosePhoto(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
              <VStack spacing="xs">
                <Text as="span" font="label">
                  Color
                </Text>
                <ChipGroup label="Color">
                  {AVATAR_TONES.map((t) => {
                    const selected = making && draft.tone === t;
                    return (
                      <button
                        key={t}
                        type="button"
                        aria-label={TONE_LABEL[t]}
                        aria-pressed={selected}
                        disabled={busy}
                        onClick={() => choose({ tone: t })}
                        className={cn(
                          "avatar inline-flex size-hit-sm items-center justify-center rounded-pill",
                          focusRing,
                        )}
                        style={{ "--avatar-tone": `var(--color-tile-${t})` } as CSSProperties}
                      >
                        {selected ? <CheckGlyph color="on-tile" aria-hidden /> : null}
                      </button>
                    );
                  })}
                </ChipGroup>
              </VStack>
              <VStack spacing="xs">
                <Text as="span" font="label">
                  Letters
                </Text>
                <ChipGroup label="Letters">
                  {offered.map((l) => (
                    <Chip
                      key={l}
                      selected={making && draft.letters === l}
                      disabled={busy}
                      onClick={() => choose({ letters: l })}
                    >
                      {LETTERS_LABEL[l]}
                    </Chip>
                  ))}
                </ChipGroup>
              </VStack>
            </>
          )}
        </VStack>
      </FieldDialog>
      <FieldDialog
        open={asking}
        onClose={() => setAsking(false)}
        title="Remove your picture?"
        note={provided ? "Your sign-in picture shows again." : "Your initial shows again."}
        onSave={() => void remove()}
        destructive
        busy={busy}
        error={why}
        saveLabel="Remove"
      />
    </>
  );
}
