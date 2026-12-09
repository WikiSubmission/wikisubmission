// The Graphics tool's names and bounds: which graphics_prompts row plays which part, and what the
// `image` task accepts and returns. The dashboard lists the rows by these names; the service
// composes a prompt from them.

/** A color palette is the row `tone-<name>`; the stored prefix remains part of the contract. */
export const TONE_PREFIX = "tone-";

/** The palette an image takes when none is asked for: deep indigo with warm mineral accents. */
export const DEFAULT_TONE = "indigo";

/** The longest topic the service draws. */
export const MAX_TOPIC = 160;

/** The longest creative direction the art director and image model read. */
export const MAX_CONTEXT = 3000;

/** The row that directs a kind: its own brief, `<kind>-brief`. */
export const briefIdOf = (kind: string) => `${kind}-brief`;

/** The row that turns a kind into its subjects alone on a transparent ground, `<kind>-transparent`. */
export const transparentIdOf = (kind: string) => `${kind}-transparent`;

/**
 * What draws a graphic: OpenAI's image model paints a raster picture from the prompt, and is the
 * default, since a painting is what the prompts describe and what the site shows; Claude draws
 * the same prompt as an SVG, ink alone on a transparent ground, which is cheaper and scales
 * without loss but is a drawing written by hand, plainer than a painting; Canva's image models
 * paint a raster too, through its image generation API, on the AI allowance of the Canva account
 * a developer connected, and cannot leave the ground transparent. The list is the picker's, in its order, the default first.
 */
export const IMAGE_ENGINES = [
  { id: "openai", label: "OpenAI", note: "A painting, as a WebP or PNG" },
  { id: "claude", label: "Claude", note: "An ink drawing, as an SVG" },
  { id: "canva", label: "Canva", note: "A painting from Canva's image model, never transparent" },
] as const;
export type ImageEngine = (typeof IMAGE_ENGINES)[number]["id"];
export const DEFAULT_IMAGE_ENGINE: ImageEngine = "openai";

/**
 * The site's two routes for connecting the Canva account that draws: the first sends a developer
 * to Canva, the second is where Canva sends them back, and is the redirect URL the Canva app
 * lists.
 */
export const CANVA_CONNECT_PATH = "/api/canva/connect";
export const CANVA_CALLBACK_PATH = "/api/canva/callback";

/** What the `canva-authorize` task is posted: the callback, and the site's challenge and state. */
export interface CanvaAuthorizeInput {
  redirect: string;
  challenge: string;
  state: string;
}

/** What the `canva-connect` task is posted: the callback, Canva's code and the site's verifier. */
export interface CanvaConnectInput {
  redirect: string;
  code: string;
  verifier: string;
}

/** What the `image` task is posted. */
export interface ImageInput {
  /** The kind of image: a graphics_prompts row with a parent. */
  prompt: string;
  topic: string;
  /** The palette, a `tone-<name>` row: a family of colors within the shared signature. */
  tone?: string;
  /**
   * The maker's creative direction. The art director turns it into the scene and the image model
   * receives it as a direct instruction too, so its concrete visual details carry through.
   */
  context?: string;
  /** The motif and figure alone on a transparent ground, rather than a painting that fills the sheet. */
  transparent?: boolean;
  /** What draws it; OpenAI's image model unless named. Claude's picture is an SVG, always transparent. */
  engine?: ImageEngine;
}

/** What the `image` task answers with. */
export interface ImageResult {
  /** The graphics_runs row this run wrote, by its key. */
  id: string;
  /** The image, base64: WebP, PNG for an ink-only graphic, or SVG when Claude drew it. */
  image: string;
  mime: "image/webp" | "image/png" | "image/jpeg" | "image/svg+xml";
  /**
   * Where the picture is stored in the public artwork bucket, or null if it could not be stored
   * (the picture is still returned). The public link is the backend's address plus this.
   */
  path: string | null;
  /** Exactly what the model was sent. */
  prompt: string;
  /** The scene the art director wrote for the topic, as it stands in the prompt. */
  concept: string;
  size: string;
  model: string;
  transparent: boolean;
}
