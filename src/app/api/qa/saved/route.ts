import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebaseAdmin";
import { isAuthFailure, requireUser } from "@/lib/apiAuth";
import type { QAQuestion } from "@/lib/qa/types";
import { deadlineResponse } from "@/lib/deadline";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireUser(request);
  if (isAuthFailure(auth)) return auth;

  try {
    const db = adminDb();
    const savedSnap = await db
      .collection("qa_saved")
      .where("user_uid", "==", auth.uid)
      .limit(200)
      .get();

    if (savedSnap.empty) {
      return NextResponse.json({ questions: [] });
    }

    const questionIds = savedSnap.docs.map((d) => d.data().question_id as string);

    // Firestore 'in' supports up to 30 items
    const chunkSize = 30;
    const chunks: string[][] = [];
    for (let i = 0; i < questionIds.length; i += chunkSize) {
      chunks.push(questionIds.slice(i, i + chunkSize));
    }
    const snaps = await Promise.all(
      chunks.map((chunk) =>
        db.collection("qa_questions").where("__name__", "in", chunk).get(),
      ),
    );
    const questions: QAQuestion[] = snaps.flatMap((qSnap) =>
      qSnap.docs.map((doc) => ({ id: doc.id, ...doc.data() }) as QAQuestion),
    );

    return NextResponse.json({ questions });
  } catch (error) {
    const timedOut = deadlineResponse(error);
    if (timedOut) return timedOut;
    console.error("qa/saved GET", error);
    return NextResponse.json({ error: "Failed to fetch saved questions" }, { status: 500 });
  }
}
