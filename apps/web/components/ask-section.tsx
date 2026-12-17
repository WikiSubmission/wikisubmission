import { VStack } from "@ws/ui";
import { getChatOpenings } from "../lib/quran";
import { AskExamples, AskPrompt } from "./ask-prompt";

/**
 * SubmissionAI as a section of a page, as the app's Explore folds it in: the composer that raises
 * the chat over the page, which says what it is with no heading over it, then the day's questions
 * to begin with. The chats themselves stand in Recent (`RecentRow`).
 */
export async function AskSection() {
  const questions = await getChatOpenings();
  return (
    // The questions to begin with a small step under the field, so the two read as one.
    <VStack spacing="xs">
      <VStack width="reading">
        <AskPrompt />
      </VStack>
      <AskExamples questions={questions} />
    </VStack>
  );
}
