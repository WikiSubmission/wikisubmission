import tokens from "../tokens.json" with { type: "json" };

/** Typed access to the raw manifest for code that needs numbers, not CSS. */
export const designTokens = tokens;
export type DesignTokens = typeof tokens;
export type TypeRole = keyof DesignTokens["type"];
