"use client";

import {
  ArrowOutGlyph,
  DownloadGlyph,
  EllipsisGlyph,
  GlyphButton,
  HeartGlyph,
  Menu,
  Option,
  OptionList,
  PersonGlyph,
  QueueGlyph,
  ShareGlyph,
  useToast,
} from "@ws/ui";
import { useRef, useState } from "react";
import { artistHref, creditLine, type Playable, saveHref, trackHref } from "../../lib/music";
import { useMusic } from "./music";
import { shareTrack } from "./share-track";

/** What the menu needs of a track that is not played from where it stands. */
type Listed = Pick<Playable, "id" | "slug" | "title" | "artists" | "src">;

/**
 * A track row's menu, beside its length, as the app's: to play it next, keep it as a favorite or
 * no longer (a guest's kept in this browser until they sign in), its artists' pages, its recording
 * saved, and its link shared. A favorite kept or let go is said by the player, once it is written.
 * The dashboard's rows, which the player does not play, give `playsNext={false}`: theirs opens the
 * track in Music first, in a tab of its own.
 */
export function TrackMenu(
  props: { track: Playable; playsNext?: true } | { track: Listed; playsNext: false },
) {
  const { track } = props;
  const music = useMusic();
  const { toast, show } = useToast();
  const [open, setOpen] = useState(false);
  const control = useRef<HTMLSpanElement>(null);
  if (!music) return null;
  const on = music.favorites?.has(track.id) ?? false;
  const next = props.playsNext === false || music.current?.id === track.id ? null : props.track;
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
          {props.playsNext === false ? (
            <Option
              as="a"
              href={trackHref(track.slug)}
              target="_blank"
              rel="noreferrer"
              leading={<ArrowOutGlyph aria-hidden />}
              title="Open"
              onClick={() => setOpen(false)}
            />
          ) : null}
          {next ? (
            <Option
              leading={<QueueGlyph aria-hidden />}
              title="Play Next"
              onClick={choose(() => music.playNext(next))}
            />
          ) : null}
          <Option
            leading={<HeartGlyph aria-hidden filled={on} />}
            title={on ? "Remove from favorites" : "Favorite"}
            onClick={choose(() => music.setFavorite(track.id, !on))}
          />
          {track.artists.map((a) => (
            <Option
              key={a.slug}
              href={artistHref(a.slug)}
              leading={<PersonGlyph aria-hidden />}
              title={`Go to ${a.name}`}
              onClick={() => setOpen(false)}
            />
          ))}
          <Option
            as="a"
            href={saveHref(track.src, track.title)}
            download
            leading={<DownloadGlyph aria-hidden />}
            title="Download"
            onClick={() => setOpen(false)}
          />
          <Option
            leading={<ShareGlyph aria-hidden />}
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
