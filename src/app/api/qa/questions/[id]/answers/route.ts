import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebaseAdmin";
import { isAuthFailure, requireUser } from "@/lib/apiAuth";
import { enforceUserRateLimit } from "@/lib/rateLimit";
import { z } from "zod";
import {
  ANSWER_BODY_MAX,
  ATTACHMENT_MAX,
  isSafeAttachmentUrl,
} from "@/lib/qa/types";
import { resolveAuthorProfile } from "@/lib/qa/authorProfile";
import { deadlineResponse } from "@/lib/deadline";

export const dynamic = "force-dynamic";

const answerSchema = z.object({
  body: z.string().min(1).max(ANSWER_BODY_MAX),
  attachments: z
    .array(
      z
        .string()
        .max(500_000)
        .refine(isSafeAttachmentUrl, {
          message: "Attachment must be a valid HTTP(S) URL or raster image",
        }),
    )
    .max(ATTACHMENT_MAX)
    .optional(),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireUser(request);
  if (isAuthFailure(auth)) return auth;

  const { id: questionId } = await params;
  if (!questionId) {
    return NextResponse.json({ error: "Question ID required" }, { status: 400 });
  }

  const rate = await enforceUserRateLimit(auth.uid, "qa-answer-create", 20, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded" },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } },
    );
  }

  try {
    const body = await request.json();
    const parsed = answerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid answer payload" }, { status: 400 });
    }

    const db = adminDb();
    const qRef = db.collection("qa_questions").doc(questionId);
    const qDoc = await qRef.get();
    if (!qDoc.exists) {
      return NextResponse.json({ error: "Question not found" }, { status: 404 });
    }

    const data = parsed.data;
    const profile = await resolveAuthorProfile(auth.uid, auth.email);
    const now = new Date().toISOString();

    const answerRef = await db.collection("qa_answers").add({
      question_id: questionId,
      author_uid: auth.uid,
      author_name: profile.author_name,
      author_photo_url: profile.author_photo_url,
      body: data.body.slice(0, ANSWER_BODY_MAX),
      attachments: data.attachments || [],
      upvotes: 0,
      downvotes: 0,
      is_accepted: false,
      created_at: now,
    });

    // Update question's denormalized count and last_activity_at
    await qRef.update({
      answer_count: FieldValue.increment(1),
      last_activity_at: now,
    });

    return NextResponse.json({ success: true, id: answerRef.id });
  } catch (error) {
    const timedOut = deadlineResponse(error);
    if (timedOut) return timedOut;
    console.error("qa/questions/[id]/answers POST", error);
    return NextResponse.json({ error: "Failed to post answer" }, { status: 500 });
  }
}
