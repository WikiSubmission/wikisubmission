"use client";

import { EllipsisGlyph, GlyphButton, Menu, Option, OptionList, useToast } from "@ws/ui";
import { useRef, useState } from "react";
import { useMusic } from "../../components/music/music";
import { shareTrack } from "../../components/music/share-track";
import { artistHref, creditLine, type Playable } from "../../lib/music";

/**
 * A track row's menu, beside its length, as the app's: to play it next, keep it as a favorite or
 * no longer (a guest's kept in this browser until they sign in), its artists' pages, and its link
 * shared. A favorite kept or let go is said by the player, once it is written.
 */
export function TrackMenu({ track }: { track: Playable }) {
  const music = useMusic();
  const { toast, show } = useToast();
  const [open, setOpen] = useState(false);
  const control = useRef<HTMLSpanElement>(null);
  if (!music) return null;
  const on = music.favorites?.has(track.id) ?? false;
  const choose = (act: () => void) => () => {
    setOpen(false);
    act();
  };
  return (
    <>
      <span ref={control} className="inline-flex shrink-0">
        <GlyphButton
          aria-label={`More for ${track.title}`}
          title="More"
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
        >
          <EllipsisGlyph />
        </GlyphButton>
      </span>
      <Menu
        anchor={control}
        open={open}
        onClose={() => setOpen(false)}
        trailing
        aria-label={track.title}
      >
        <OptionList>
          {music.current?.id === track.id ? null : (
            <Option title="Play Next" onClick={choose(() => music.playNext(track))} />
          )}
          <Option
            title={on ? "Remove from favorites" : "Favorite"}
            onClick={choose(() => music.setFavorite(track.id, !on))}
          />
          {track.artists.map((a) => (
            <Option
              key={a.slug}
              href={artistHref(a.slug)}
              title={`Go to ${a.name}`}
              onClick={() => setOpen(false)}
            />
          ))}
          <Option
            title="Share"
            onClick={choose(() => {
              void shareTrack(track.slug, track.title, creditLine(track.artists)).then(
                (said) => said && show(said),
              );
            })}
          />
        </OptionList>
      </Menu>
      {toast}
    </>
  );
}
