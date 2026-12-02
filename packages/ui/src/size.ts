/**
 * The one size vocabulary for controls, as SwiftUI's `controlSize`: `regular` is every control's
 * default and is never written; `small` is the control inside a row or a dense bar; `large` the
 * hero action or a page's own choice. A primitive that is not a control (an avatar, a shelf) adds
 * `extraLarge` at its top and keeps the same words beneath, so one word means one step everywhere.
 */
export type ControlSize = "small" | "regular" | "large";
