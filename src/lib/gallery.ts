import type { Orientation } from "./types";

export const GALLERY_PHOTO_MAX_MB = 25;

/** Tile shapes for the editorial gallery grid (12 columns on desktop, 2 on mobile). */
export type TileShape = Orientation | "feature" | "wide";

/**
 * A 7-frame rhythm that tiles without gaps: one large feature frame,
 * supporting portrait/square frames, then two landscapes.
 */
export const GALLERY_PATTERN: TileShape[] = ["feature", "portrait", "square", "portrait", "square", "landscape", "landscape"];

/** 6-frame preview: same opening, closing on one cinematic wide frame. */
export const PREVIEW_PATTERN: TileShape[] = ["feature", "portrait", "square", "portrait", "square", "wide"];
