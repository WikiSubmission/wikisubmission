/**
 * Why a run did not publish. "model" is the upstream call; "shape" is an answer that is not the
 * JSON asked for; "incomplete" is a batch with a slot missing or a card that failed validation;
 * "database" is a read or the publish itself. The cron runner prints them and exits non-zero.
 */
export class SuggestError extends Error {
  constructor(
    readonly code: "model" | "shape" | "incomplete" | "database",
    message: string,
    readonly rejected: string[] = [],
  ) {
    super(message);
    this.name = "SuggestError";
  }
}
