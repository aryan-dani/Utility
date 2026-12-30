import { aiTimeoutSignal } from '@/lib/aiTimeout';
import { getLanguageModel, missingAiConfigMessage } from '@/lib/aiProvider';
import { generateText } from 'ai';
import { adminDb } from '@/lib/firebaseAdmin';
import { isAuthFailure, requireUser } from '@/lib/apiAuth';
import { enforceAiRateLimit } from '@/lib/rateLimit';
import { NextResponse } from 'next/server';
import { deadlineResponse } from "@/lib/deadline";

export const maxDuration = 30;

export async function GET(request: Request) {
  const auth = await requireUser(request);
  if (isAuthFailure(auth)) return auth;

  const missingAi = missingAiConfigMessage();
  if (missingAi) {
    return NextResponse.json({ error: missingAi }, { status: 503 });
  }

  const rate = await enforceAiRateLimit(auth.uid, "summarize", 20, 60_000);
  if (!rate.allowed) {
    if (rate.unavailable) {
      return NextResponse.json(
        { error: "rate limiter unavailable" },
        { status: 503, headers: { "Retry-After": String(rate.retryAfterSec) } },
      );
    }
    return NextResponse.json(
      { error: "Rate limit exceeded. Try again shortly." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } },
    );
  }

  const { searchParams } = new URL(request.url);
  const resourceId = searchParams.get('id');

  if (!resourceId) {
    return NextResponse.json({ error: 'Resource ID is required' }, { status: 400 });
  }

  try {
    const db = adminDb();
    
    // 1. Fetch content and any cached summary from the index
    const contentSnapshot = await db
      .collection('resource_content')
      .where('resource_id', '==', resourceId)
      .limit(1)
      .get();

    if (contentSnapshot.empty) {
      return NextResponse.json({ 
        error: 'Resource content not found. This document might still be indexing.' 
      }, { status: 404 });
    }

    const docRef = contentSnapshot.docs[0].ref;
    const data = contentSnapshot.docs[0].data();
    const content = data.content || '';
    const ai_summary = data.ai_summary;
    const title = data.title || 'this document';

    if (ai_summary) {
      return NextResponse.json(
        { summary: ai_summary },
        {
          headers: {
            'Cache-Control': 'private, no-store',
          },
        }
      );
    }

    // 2. Prepare content for AI (limit to ~6k chars / ~1.5k tokens to prevent Groq rate limits)
    const contextContent = content.substring(0, 6000); 

    // 3. Generate summary
    const { text } = await generateText({
      model: getLanguageModel('fast').model,
      maxOutputTokens: 1024,
      system: `You are an elite academic summarizer. Your goal is to help students quickly grasp the core concepts of their study materials.`,
      prompt: `Summarize the following study material titled "${title}".
      
      Structure your response as follows:
      1. **Quick Overview**: A 2-3 sentence summary of what this document covers.
      2. **Key Core Concepts**: A bulleted list (5-7 points) of the most important technical concepts or formulas.
      3. **Exam Tips**: 2-3 brief tips on what might be important for exams based on this content.
      
      Keep it professional, high-density, and well-formatted with markdown.
      
      CONTENT:
      ${contextContent}`,
      abortSignal: aiTimeoutSignal(request.signal),
    });

    // 4. Cache the summary asynchronously so future requests are instant
    await docRef.update({ ai_summary: text });

    return NextResponse.json(
      { summary: text },
      {
        headers: {
          'Cache-Control': 'private, no-store',
        },
      }
    );
  } catch (err: unknown) {
    const timedOut = deadlineResponse(err);
    if (timedOut) return timedOut;
    console.error('Summarization error:', err);
    return NextResponse.json(
      { error: 'Failed to generate AI summary' },
      { status: 500 },
    );
  }
}
