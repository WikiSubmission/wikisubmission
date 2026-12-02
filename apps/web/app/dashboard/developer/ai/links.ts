import { toolById } from "../../../../lib/dashboard/tools";

/** A source's sheet, over Internal. */
export const sourceHref = (id: string) =>
  `${toolById("submissionai").href}/sources/${encodeURIComponent(id)}`;

/** A document's page, within its source's sheet. */
export const documentHref = (source: string, id: string) =>
  `${sourceHref(source)}/documents/${encodeURIComponent(id)}`;

/** An index run's page, in the sheet over Internal. */
export const runHref = (id: string) =>
  `${toolById("submissionai").href}/runs/${encodeURIComponent(id)}`;

/** SubmissionAI's views beside its base (the shelves): its use, the indexing, the prompts and the limits. */
export const usageHref = `${toolById("submissionai").href}/usage`;
export const indexingHref = `${toolById("submissionai").href}/indexing`;
export const promptsHref = `${toolById("submissionai").href}/prompts`;
export const limitsHref = `${toolById("submissionai").href}/limits`;
export const submissionAiViews = [usageHref, indexingHref, promptsHref, limitsHref] as const;
