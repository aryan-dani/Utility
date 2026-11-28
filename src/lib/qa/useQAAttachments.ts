"use client";

import { useCallback, useRef, useState } from "react";
import { ATTACHMENT_MAX } from "@/lib/qa/types";
import { compressImageFile } from "@/lib/qa/imageUtils";

export function useQAAttachments(maxAttachments = ATTACHMENT_MAX) {
  const [attachments, setAttachments] = useState<string[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [previewImageIndex, setPreviewImageIndex] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const processImageFile = useCallback(
    async (file: File) => {
      if (!file.type.startsWith("image/")) return;
      if (file.size > 15 * 1024 * 1024) return;
      try {
        const compressed = await compressImageFile(file);
        setAttachments((prev) => {
          if (prev.length >= maxAttachments) return prev;
          return [...prev, compressed];
        });
      } catch (err) {
        console.error("Failed to process attachment", err);
      }
    },
    [maxAttachments],
  );

  const addFiles = useCallback(
    async (files: FileList | File[]) => {
      let currentCount = attachments.length;
      for (const file of Array.from(files)) {
        if (currentCount >= maxAttachments) break;
        currentCount += 1;
        await processImageFile(file);
      }
    },
    [attachments.length, maxAttachments, processImageFile],
  );

  const handleFileChange = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = e.target.files;
      if (!files) return;
      await addFiles(files);
      e.target.value = "";
    },
    [addFiles],
  );

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback(
    async (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDragging(false);
      const files = e.dataTransfer?.files;
      if (!files) return;
      await addFiles(files);
    },
    [addFiles],
  );

  const handlePaste = useCallback(
    async (e: React.ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith("image/")) {
          e.preventDefault();
          const file = item.getAsFile();
          if (file) await processImageFile(file);
        }
      }
    },
    [processImageFile],
  );

  const removeAttachment = useCallback((index: number) => {
    setAttachments((prev) => prev.filter((_, i) => i !== index));
  }, []);

  const clearAttachments = useCallback(() => {
    setAttachments([]);
    setPreviewImageIndex(null);
  }, []);

  return {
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
  };
}
