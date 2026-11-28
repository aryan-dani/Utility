"use client";

import { useState, useRef } from "react";
import {
  Send,
  ImagePlus,
  Loader2,
  Bold,
  Code,
  Quote,
  List,
} from "lucide-react";
import { Button, Textarea } from "@/components/ui";
import { ANSWER_BODY_MAX, ATTACHMENT_MAX } from "@/lib/qa/types";
import { useQAAttachments } from "@/lib/qa/useQAAttachments";
import {
  QAAttachmentPreviewStrip,
  QAImageDropzoneOverlay,
} from "@/components/qa/QAAttachmentParts";
import QAImageViewer from "./QAImageViewer";

interface AnswerComposerProps {
  onSubmit: (body: string, attachments: string[]) => Promise<void>;
  placeholder?: string;
}

export default function AnswerComposer({ onSubmit, placeholder }: AnswerComposerProps) {
  const [body, setBody] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const {
    attachments,
    isDragging,
    previewImageIndex,
    fileRef,
    setPreviewImageIndex,
    handleFileChange,
    handleDragOver,
    handleDragLeave,
    handleDrop,
    handlePaste,
    removeAttachment,
    clearAttachments,
  } = useQAAttachments();

  const insertFormatting = (prefix: string, suffix = "") => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const text = textarea.value;
    const selected = text.slice(start, end) || "text";
    const replacement = `${prefix}${selected}${suffix}`;
    const nextValue = text.slice(0, start) + replacement + text.slice(end);
    setBody(nextValue);
    setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(
        start + prefix.length,
        start + prefix.length + selected.length,
      );
    }, 0);
  };

  const handleSubmit = async () => {
    if (!body.trim() || isSubmitting) return;
    setIsSubmitting(true);
    try {
      await onSubmit(body.trim(), attachments);
      setBody("");
      clearAttachments();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <div
        className="relative rounded-2xl border border-border/80 bg-card p-4 sm:p-5 shadow-xs transition-colors"
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onPaste={handlePaste}
      >
        {isDragging && (
          <QAImageDropzoneOverlay
            compact
            title="Drop image file to attach"
            subtitle="PNG, JPG, WebP supported"
          />
        )}

        {/* Formatting toolbar */}
        <div className="flex items-center gap-1 mb-2.5 pb-2 border-b border-border/50">
          <button
            type="button"
            onClick={() => insertFormatting("**", "**")}
            className="p-1.5 rounded-lg text-muted hover:text-foreground hover:bg-surface/80 active:scale-95 transition-colors"
            title="Bold (**text**)"
          >
            <Bold className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => insertFormatting("`", "`")}
            className="p-1.5 rounded-lg text-muted hover:text-foreground hover:bg-surface/80 active:scale-95 transition-colors"
            title="Inline code (`code`)"
          >
            <Code className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => insertFormatting("> ")}
            className="p-1.5 rounded-lg text-muted hover:text-foreground hover:bg-surface/80 active:scale-95 transition-colors"
            title="Quote (> quote)"
          >
            <Quote className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => insertFormatting("- ")}
            className="p-1.5 rounded-lg text-muted hover:text-foreground hover:bg-surface/80 active:scale-95 transition-colors"
            title="Bullet list (- item)"
          >
            <List className="w-3.5 h-3.5" />
          </button>

          <div className="flex-1" />

          <span className="text-[10px] text-muted font-mono">
            {body.length}/{ANSWER_BODY_MAX}
          </span>
        </div>

        {/* Textarea */}
        <Textarea
          ref={textareaRef}
          value={body}
          onChange={(e) => setBody(e.target.value.slice(0, ANSWER_BODY_MAX))}
          placeholder={
            placeholder ||
            "Write a helpful step-by-step solution, theorem proof, or explanation… (Paste screenshots with Ctrl+V)"
          }
          className="min-h-[100px] resize-y mb-3 border-0 bg-transparent p-0 focus:ring-0 text-sm shadow-none"
          disabled={isSubmitting}
        />

        <QAAttachmentPreviewStrip
          compact
          attachments={attachments}
          onPreview={setPreviewImageIndex}
          onRemove={removeAttachment}
        />

        {/* Action bar */}
        <div className="flex items-center justify-between gap-3 pt-2 border-t border-border/50">
          <div className="flex items-center gap-2">
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              multiple
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={attachments.length >= ATTACHMENT_MAX || isSubmitting}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-muted hover:text-foreground hover:bg-surface border border-border/70 transition-colors disabled:opacity-50 active:scale-95 shadow-xs"
              title="Attach handwritten solution or screenshot"
            >
              <ImagePlus className="w-3.5 h-3.5" />
              <span>Attach Image</span>
            </button>
          </div>

          <Button
            variant="primary"
            size="sm"
            onClick={handleSubmit}
            disabled={!body.trim() || isSubmitting}
            className="rounded-xl px-4 py-2 font-semibold shadow-sm"
          >
            {isSubmitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-3.5 h-3.5" />
            )}
            Post Answer
          </Button>
        </div>
      </div>

      <QAImageViewer
        open={previewImageIndex !== null}
        images={attachments}
        initialIndex={previewImageIndex ?? 0}
        onClose={() => setPreviewImageIndex(null)}
      />
    </>
  );
}
