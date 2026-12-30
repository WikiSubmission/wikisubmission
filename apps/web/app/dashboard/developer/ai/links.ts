import type { Coded } from "../../../../lib/dashboard/coded.ts";
import { toolById } from "../../../../lib/dashboard/tools.ts";

/** A source's sheet, over Internal. */
export const sourceHref = (id: string) =>
  `${toolById("submissionai").href}/sources/${encodeURIComponent(id)}`;

/** A document's page, within its source's sheet. */
export const documentHref = (source: string, document: Coded) =>
  `${sourceHref(source)}/documents/${document.code}`;

/** An index run's page, in the sheet over Internal. */
export const runHref = (run: Coded) => `${toolById("submissionai").href}/runs/${run.code}`;

/** SubmissionAI's views beside its base (usage): the shelves, the indexing, the prompts and the limits. */
export const usageHref = `${toolById("submissionai").href}/usage`;
export const shelvesHref = `${toolById("submissionai").href}/shelves`;
export const indexingHref = `${toolById("submissionai").href}/indexing`;
export const promptsHref = `${toolById("submissionai").href}/prompts`;
export const limitsHref = `${toolById("submissionai").href}/limits`;
