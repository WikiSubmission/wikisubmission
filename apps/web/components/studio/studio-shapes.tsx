import { cn, focusRing, LinkElement } from "@ws/ui";
import { fileHref, type StudioFile } from "../../lib/studio";
import { StudioPicture } from "./studio-picture";
import "./studio-shapes.css";

/** One work, whatever its room is cut to, and the way to it. */
export function StudioPiece({ file, className }: { file: StudioFile; className: string }) {
  return (
    <LinkElement
      href={fileHref(file.id)}
      aria-label={file.title}
      className={cn(className, focusRing)}
    >
      <StudioPicture file={file} shape="cover" />
    </LinkElement>
  );
}

/** Seven works (`SHAPES`) cut to plain shapes, set edge to edge as one pattern. */
export function StudioShapes({ files }: { files: StudioFile[] }) {
  return (
    <div className="studio-shapes">
      {files.map((file) => (
        <StudioPiece key={file.id} file={file} className="studio-shape" />
      ))}
    </div>
  );
}
