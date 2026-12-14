"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, m as motion } from "framer-motion";
import {
  X,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Download,
  Copy,
  ChevronLeft,
  ChevronRight,
  Check,
} from "lucide-react";
import { useIsClient } from "@/lib/clientHooks";
import { notify } from "@/lib/toast";
import { useMotionSafe } from "@/lib/motion";

interface QAImageViewerProps {
  images: string[];
  initialIndex?: number;
  open: boolean;
  onClose: () => void;
}

export default function QAImageViewer({
  images,
  initialIndex = 0,
  open,
  onClose,
}: QAImageViewerProps) {
  const [currentIndex, setCurrentIndex] = useState(initialIndex);
  const [scale, setScale] = useState(1);
  const [copied, setCopied] = useState(false);
  const mounted = useIsClient();
  const containerRef = useRef<HTMLDivElement>(null);
  const motionSafe = useMotionSafe();

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      setCurrentIndex(initialIndex);
      setScale(1);
    });
    return () => {
      cancelled = true;
    };
  }, [open, initialIndex]);

  const handleNext = useCallback(() => {
    setCurrentIndex((prev) => (prev < images.length - 1 ? prev + 1 : prev));
    setScale(1);
  }, [images.length]);

  const handlePrev = useCallback(() => {
    setCurrentIndex((prev) => (prev > 0 ? prev - 1 : prev));
    setScale(1);
  }, []);

  const handleZoomIn = () => {
    setScale((prev) => Math.min(prev + 0.3, 3.5));
  };

  const handleZoomOut = () => {
    setScale((prev) => Math.max(prev - 0.3, 0.6));
  };

  const handleResetZoom = () => {
    setScale(1);
  };

  const handleDownload = () => {
    const src = images[currentIndex];
    if (!src) return;
    const a = document.createElement("a");
    a.href = src;
    a.download = `doubt-attachment-${currentIndex + 1}.jpg`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleCopy = async () => {
    const src = images[currentIndex];
    if (!src) return;
    try {
      if (src.startsWith("http")) {
        await navigator.clipboard.writeText(src);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
        notify.success("Image URL copied!");
      } else {
        const res = await fetch(src);
        const blob = await res.blob();
        await navigator.clipboard.write([
          new ClipboardItem({ [blob.type]: blob }),
        ]);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
        notify.success("Image copied to clipboard!");
      }
    } catch {
      notify.error("Could not copy image.");
    }
  };

  useEffect(() => {
    if (!open) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        onClose();
      } else if (e.key === "ArrowRight") {
        handleNext();
      } else if (e.key === "ArrowLeft") {
        handlePrev();
      } else if (e.key === "+" || e.key === "=") {
        handleZoomIn();
      } else if (e.key === "-") {
        handleZoomOut();
      } else if (e.key === "0") {
        handleResetZoom();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose, handleNext, handlePrev]);

  if (!mounted) return null;

  const isVisible = open && images.length > 0;
  const currentImage = images[currentIndex];

  return createPortal(
    <AnimatePresence>
      {isVisible && currentImage && (
        <div
          key="qa-image-viewer"
          ref={containerRef}
          className="fixed inset-0 z-[10000] flex flex-col bg-black/95 select-none"
          role="dialog"
          aria-modal="true"
          aria-label="Image gallery"
        >
          {/* Top bar controls */}
          <div className="flex items-center justify-between mx-2 mt-2 sm:mx-6 px-3 py-2 rounded-2xl border border-white/15 bg-gradient-to-b from-white/10 to-white/5 shadow-[var(--glass-rim)] z-10 shrink-0">
            <div className="flex items-center gap-3">
              <span className="text-xs font-semibold text-white/70 tracking-wide font-mono">
                {currentIndex + 1} / {images.length}
              </span>
              {scale !== 1 && (
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/10 text-white/80">
                  {Math.round(scale * 100)}%
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleZoomOut}
                className="p-2 rounded-xl text-white/70 hover:text-white hover:bg-white/10 active:scale-95 transition-colors"
                title="Zoom out (-)"
                aria-label="Zoom out"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleResetZoom}
                className="p-2 rounded-xl text-white/70 hover:text-white hover:bg-white/10 active:scale-95 transition-colors"
                title="Reset zoom (0)"
                aria-label="Reset zoom"
              >
                <Maximize2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleZoomIn}
                className="p-2 rounded-xl text-white/70 hover:text-white hover:bg-white/10 active:scale-95 transition-colors"
                title="Zoom in (+)"
                aria-label="Zoom in"
              >
                <ZoomIn className="w-4 h-4" />
              </button>

              <div className="w-px h-5 bg-white/15 mx-1" />

              <button
                type="button"
                onClick={() => void handleCopy()}
                className="p-2 rounded-xl text-white/70 hover:text-white hover:bg-white/10 active:scale-95 transition-colors"
                title="Copy image or URL"
                aria-label="Copy image"
              >
                {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={handleDownload}
                className="p-2 rounded-xl text-white/70 hover:text-white hover:bg-white/10 active:scale-95 transition-colors"
                title="Download image"
                aria-label="Download image"
              >
                <Download className="w-4 h-4" />
              </button>

              <div className="w-px h-5 bg-white/15 mx-1" />

              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white active:scale-95 transition-colors"
                title="Close (Esc)"
                aria-label="Close image viewer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Center viewport */}
          <div
            className="flex-1 relative flex items-center justify-center overflow-hidden p-4 sm:p-8 cursor-grab active:cursor-grabbing"
            onClick={(e) => {
              if (e.target === e.currentTarget) onClose();
            }}
          >
            {images.length > 1 && currentIndex > 0 && (
              <button
                type="button"
                onClick={handlePrev}
                className="absolute left-4 z-20 p-3 rounded-full bg-white/15 hover:bg-white/25 text-white transition-colors shadow-lg hover:scale-105 active:scale-95"
                title="Previous image (←)"
                aria-label="Previous image"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            )}

            {images.length > 1 && currentIndex < images.length - 1 && (
              <button
                type="button"
                onClick={handleNext}
                className="absolute right-4 z-20 p-3 rounded-full bg-white/15 hover:bg-white/25 text-white transition-colors shadow-lg hover:scale-105 active:scale-95"
                title="Next image (→)"
                aria-label="Next image"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            )}

            <motion.div
              key={currentIndex}
              drag={scale > 1}
              dragConstraints={containerRef}
              dragElastic={0.1}
              initial={{ opacity: 0, scale: motionSafe.reduce ? 1 : 0.96 }}
              animate={{ opacity: 1, scale }}
              exit={{ opacity: 0, scale: motionSafe.reduce ? 1 : 0.96 }}
              transition={{
                duration: motionSafe.duration,
                ease: motionSafe.ease,
              }}
              className="flex items-center justify-center max-w-full max-h-full"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={currentImage}
                alt={`Attachment ${currentIndex + 1}`}
                className="max-h-[82vh] max-w-[90vw] object-contain rounded-xl shadow-2xl pointer-events-none select-none"
                draggable={false}
              />
            </motion.div>
          </div>

          {images.length > 1 && (
            <div className="flex items-center justify-center gap-2 p-3 mx-auto mb-3 max-w-full rounded-2xl bg-white/5 border border-white/10 shrink-0 overflow-x-auto">
              {images.map((src, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    setCurrentIndex(idx);
                    setScale(1);
                  }}
                  className={`relative w-12 h-12 rounded-lg overflow-hidden border-2 transition-opacity ${
                    idx === currentIndex
                      ? "border-white scale-105 shadow-md"
                      : "border-white/20 opacity-50 hover:opacity-100"
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={src}
                    alt={`Thumbnail ${idx + 1}`}
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
