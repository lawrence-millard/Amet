import { db, schema } from "@/db";
import { scheduleProcessingDrain } from "./processing-trigger";

export async function createPastedMeeting({
  id,
  userId,
  title,
  language,
  transcript,
}: {
  id: string;
  userId: string;
  title: string;
  language: string;
  transcript: string;
}, schedule: () => boolean = scheduleProcessingDrain): Promise<boolean> {
  await db.transaction(async (tx) => {
    await tx.insert(schema.meetings).values({
      id,
      userId,
      title,
      sourceType: "paste",
      pastedTranscript: transcript,
      language,
      status: "processing",
    });
    await tx.insert(schema.transcriptSegments).values({
      meetingId: id,
      segmentIndex: 0,
      speakerLabel: null,
      startTimeSeconds: 0,
      endTimeSeconds: 0,
      text: transcript,
    });
    await tx.insert(schema.processingJobs).values({
      meetingId: id,
      jobType: "summary",
      status: "pending",
    });
  });

  return schedule();
}
