"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import dynamic from "next/dynamic";
import { m as motion, useReducedMotion } from "framer-motion";
import {
  Code2,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  ImageIcon,
  Maximize,
  PanelRight,
  Play,
  Table2,
  X,
} from "lucide-react";
import type { ResourceItem } from "@/lib/dataFetcher";
import {
  getDriveFileId,
  getFileExtension,
  isCodeExtension,
  isCsvExtension,
  isImageExtension,
  isNotebookExtension,
} from "@/lib/fileUtils";
import { MOTION } from "@/lib/motion";
import { cleanResourceTitle } from "@/lib/titleUtils";
import type { PdfPreviewHandle } from "@/components/PdfPreview";
import { folderIdForResource, folderLabelFromId } from "@/lib/resourceGroups";
import {
  getDirectDownloadUrl,
  matchCachedDriveFile,
} from "@/lib/driveFileCache";
import { nativeFileUrl } from "@/lib/utilityServer";
import { useIsClient } from "@/lib/clientHooks";
import { WindowChrome } from "@/components/ui/WindowChrome";
import { IconButton } from "@/components/ui/IconButton";
import { getDirectUrl, getViewerUrl } from "@/lib/resources/viewerUrls";
import { useResourceTextContent } from "@/lib/resources/useResourceTextContent";
import { ViewerLoadingOverlay } from "@/components/resources/ViewerLoadingOverlay";
import { ViewerRelatedBar } from "@/components/resources/ViewerRelatedBar";

const PdfPreview = dynamic(() => import("@/components/PdfPreview"), {
  ssr: false,
  loading: () => (
    <div className="h-full w-full flex items-center justify-center">
      <span className="loading-orb" aria-hidden />
    </div>
  ),
});
const NotebookViewer = dynamic(() => import("@/components/NotebookViewer"), {
  ssr: false,
});
const CsvPreview = dynamic(() => import("@/components/CsvPreview"), {
  ssr: false,
});
const StudyCompanion = dynamic(
  () =>
    import("@/components/resources/StudyCompanion").then((mod) => ({
      default: mod.StudyCompanion,
    })),
  { ssr: false },
);

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])';

interface ResourceViewerProps {
  resource: ResourceItem;
  onClose: () => void;
  relatedCodes?: ResourceItem[];
  relatedWriteups?: ResourceItem[];
  relatedDatasets?: ResourceItem[];
  assignmentSiblings?: ResourceItem[];
  onOpenRelated?: (item: ResourceItem) => void;
  initialPage?: number | null;
}

export default function ResourceViewer({
  resource,
  onClose,
  relatedCodes = [],
  relatedWriteups = [],
  relatedDatasets = [],
  assignmentSiblings = [],
  onOpenRelated,
  initialPage = null,
}: ResourceViewerProps) {
  const reduceMotion = useReducedMotion();
  const extension = getFileExtension(resource.title, resource.file_url);
  const isDrive = resource.file_url.includes("drive.google.com");
  const isPdf = extension === "pdf";
  const isPresentation = extension === "ppt" || extension === "pptx";
  const isNotebook = isNotebookExtension(extension);
  const isCsv = isCsvExtension(extension);
  const isImage = isImageExtension(extension);
  const isCode = !isCsv && !isImage && isCodeExtension(extension);
  const isTextFetch = isCode || isCsv || isNotebook;

  const embedUrl = useMemo(
    () => getViewerUrl(resource, initialPage),
    [resource, initialPage],
  );
  const downloadUrl = useMemo(() => getDirectUrl(resource), [resource]);
  const driveId = useMemo(
    () => getDriveFileId(resource.file_url),
    [resource.file_url],
  );
  const driveViewUrl = driveId
    ? `https://drive.google.com/file/d/${driveId}/view`
    : resource.file_url;

  const colabUrl = driveId
    ? `https://colab.research.google.com/drive/${driveId}`
    : null;
  const nativeImageUrl =
    resource.native?.hash &&
    resource.native.ext &&
    isImageExtension(resource.native.ext)
      ? nativeFileUrl(resource.id, resource.native.hash, resource.native.ext)
      : null;
  // uc?export=view returns a download interstitial. The files host and
  // drive.usercontent URLs render in an <img> without a Vercel proxy.
  const driveImageUrl = driveId
    ? getDirectDownloadUrl(driveId)
    : resource.file_url;

  const FileIcon = isImage
    ? ImageIcon
    : isCsv
      ? Table2
      : isCode
        ? Code2
        : isPresentation
          ? FileSpreadsheet
          : FileText;

  const siblings = useMemo(() => {
    if (assignmentSiblings.length > 0) return assignmentSiblings;
    const seen = new Set<string>();
    const merged: ResourceItem[] = [];
    for (const item of [
      ...relatedWriteups,
      ...relatedCodes,
      ...relatedDatasets,
    ]) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      merged.push(item);
    }
    return merged;
  }, [assignmentSiblings, relatedCodes, relatedWriteups, relatedDatasets]);

  const hasRelatedBar = siblings.length > 0 && !!onOpenRelated;
  const folderLabel = folderLabelFromId(folderIdForResource(resource));
  const trailParts = [
    resource.subject_name,
    folderLabel,
    cleanResourceTitle(resource.title),
  ].filter(Boolean) as string[];

  const containerRef = useRef<HTMLDivElement>(null);
  const downloadRef = useRef<HTMLAnchorElement>(null);
  const externalRef = useRef<HTMLAnchorElement>(null);
  const pdfRef = useRef<PdfPreviewHandle>(null);

  const mounted = useIsClient();
  const [nonTextLoading, setNonTextLoading] = useState(
    !(isPdf && Boolean(driveId)),
  );
  const [imageFallbackId, setImageFallbackId] = useState<string | null>(null);
  const preferredImageUrl = nativeImageUrl || driveImageUrl;
  const imageSrc =
    imageFallbackId === resource.id ? driveImageUrl : preferredImageUrl;
  const [nonTextError, setNonTextError] = useState(false);
  const [hasCachedPdf, setHasCachedPdf] = useState(false);
  const [cacheProbeDone, setCacheProbeDone] = useState(
    !(isPdf && Boolean(driveId)),
  );
  const [companionOpen, setCompanionOpen] = useState(false);

  const textState = useResourceTextContent({
    isTextFetch,
    resourceId: resource.id,
    fileUrl: resource.file_url,
    driveId,
  });

  const nativeMeta = resource.native;
  const nativePdfUrl =
    nativeMeta &&
    (nativeMeta.kind === "pdf" ||
      nativeMeta.ext === "pdf" ||
      !!nativeMeta.convertedFrom)
      ? nativeFileUrl(resource.id, nativeMeta.hash, "pdf")
      : null;
  const [previewFinished, setPreviewFinished] = useState(false);
  const [firstPageVisible, setFirstPageVisible] = useState(false);
  const dismissFirstPage = useCallback(() => setPreviewFinished(true), []);
  const firstPageUrl = nativePdfUrl && nativeMeta?.firstPage && (!initialPage || initialPage === 1)
    ? nativeFileUrl(resource.id, `${nativeMeta.hash}-first-v1`, "jpg")
    : null;

  const needsCacheProbe =
    !nativePdfUrl && Boolean(driveId) && (isPdf || Boolean(nativeMeta?.convertedFrom));
  const usePdfJs =
    (Boolean(nativePdfUrl) || (isPdf && Boolean(driveId) && hasCachedPdf));
  // Avoid flash-mounting Drive embed iframe while probing local Cache API for cached PDFs.
  const waitingForCacheProbe = needsCacheProbe && !cacheProbeDone;
  const usesIframePreview =
    !!embedUrl && !usePdfJs && !waitingForCacheProbe && !isImage && !isTextFetch;
  const activeIframeSrc = embedUrl;

  const isLoading = isTextFetch ? textState.loading : nonTextLoading;
  const loadError = isTextFetch ? textState.error : nonTextError;

  const onCloseRef = useRef(onClose);
  const usePdfJsRef = useRef(usePdfJs);
  useEffect(() => {
    onCloseRef.current = onClose;
    usePdfJsRef.current = usePdfJs;
  }, [onClose, usePdfJs]);

  useEffect(() => {
    if (!needsCacheProbe || !driveId) {
      queueMicrotask(() => {
        setHasCachedPdf(false);
        setCacheProbeDone(true);
      });
      return;
    }
    let cancelled = false;
    matchCachedDriveFile(driveId)
      .then((blob) => {
        if (!cancelled) {
          setHasCachedPdf(!!blob);
          setCacheProbeDone(true);
          if (!blob) setNonTextLoading(true);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setHasCachedPdf(false);
          setCacheProbeDone(true);
          setNonTextLoading(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [needsCacheProbe, driveId, resource.id]);

  useEffect(() => {
    if (!usesIframePreview || !isLoading) return;
    const timer = setTimeout(() => {
      setNonTextError(true);
      setNonTextLoading(false);
    }, 20000);
    return () => clearTimeout(timer);
  }, [usesIframePreview, isLoading, activeIframeSrc]);

  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null;

    function handleKeyDown(event: KeyboardEvent) {
      const isMod = event.ctrlKey || event.metaKey || event.altKey;

      if (event.key === "Escape") {
        if (pdfRef.current?.closeFind()) {
          event.preventDefault();
          return;
        }
        if (document.fullscreenElement) {
          event.preventDefault();
          document.exitFullscreen().catch(() => {});
          return;
        }
        onCloseRef.current();
        return;
      }

      if (isMod && event.key.toLowerCase() === "f" && usePdfJsRef.current) {
        event.preventDefault();
        pdfRef.current?.openFind();
        return;
      }

      if (event.key === "Tab") {
        if (!containerRef.current) return;
        const nodes = Array.from(
          containerRef.current.querySelectorAll<HTMLElement>(FOCUSABLE),
        ).filter(
          (el) => !el.hasAttribute("disabled") && el.offsetParent !== null,
        );
        if (nodes.length === 0) return;
        const firstElement = nodes[0];
        const lastElement = nodes[nodes.length - 1];

        if (event.shiftKey && document.activeElement === firstElement) {
          lastElement.focus();
          event.preventDefault();
        } else if (!event.shiftKey && document.activeElement === lastElement) {
          firstElement.focus();
          event.preventDefault();
        }
        return;
      }

      if (isMod) return;

      if (
        event.target instanceof HTMLInputElement ||
        event.target instanceof HTMLTextAreaElement ||
        (event.target as HTMLElement)?.isContentEditable
      ) {
        return;
      }

      if (event.key.toLowerCase() === "f") {
        event.preventDefault();
        if (!document.fullscreenElement) {
          containerRef.current?.requestFullscreen().catch(() => {});
        } else {
          document.exitFullscreen().catch(() => {});
        }
      }
      if (event.key.toLowerCase() === "d") {
        event.preventDefault();
        downloadRef.current?.click();
      }
      if (event.key.toLowerCase() === "o") {
        event.preventDefault();
        externalRef.current?.click();
      }
    }

    const prevBodyOverflow = document.body.style.overflow;
    const prevBodyOverscroll = document.body.style.overscrollBehavior;
    const prevHtmlOverscroll = document.documentElement.style.overscrollBehavior;
    document.body.style.overflow = "hidden";
    document.body.style.overscrollBehavior = "none";
    document.documentElement.style.overscrollBehavior = "none";
    window.addEventListener("keydown", handleKeyDown);
    const raf = requestAnimationFrame(() => {
      containerRef.current?.focus({ preventScroll: true });
    });

    return () => {
      cancelAnimationFrame(raf);
      document.body.style.overflow = prevBodyOverflow;
      document.body.style.overscrollBehavior = prevBodyOverscroll;
      document.documentElement.style.overscrollBehavior = prevHtmlOverscroll;
      window.removeEventListener("keydown", handleKeyDown);
      previouslyFocused?.focus?.({ preventScroll: true });
    };
  }, []);

  const viewerKindLabel = isNotebook
    ? "Notebook"
    : isImage
      ? "Image"
      : isCsv
        ? "Dataset"
        : isCode
          ? `${extension.toUpperCase() || "CODE"} source`
          : isPdf
            ? "PDF"
            : isPresentation
              ? "Presentation"
              : "File";

  const loadingLabel = isNotebook
    ? "Loading notebook..."
    : isImage
      ? "Loading image..."
      : isCsv
        ? "Loading dataset..."
        : isCode
          ? "Loading source..."
          : "Preparing document preview...";

  const content = (
    <motion.div
      ref={containerRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-labelledby="viewer-title"
      initial={false}
      animate={{ opacity: 1 }}
      exit={reduceMotion ? undefined : { opacity: 0 }}
      transition={{ duration: MOTION.duration.base, ease: MOTION.ease }}
      className="viewer-fullscreen-shell fixed inset-0 z-modal bg-background outline-none flex flex-col overscroll-none p-2 sm:p-3"
    >
      <div
        className={`viewer-fullscreen-content os-window flex flex-col flex-1 min-h-0 relative shadow-window ${
          hasRelatedBar ? "pb-16 sm:pb-20" : ""
        }`}
      >
        <WindowChrome
          className="viewer-fullscreen-chrome"
          titleId="viewer-title"
          icon={<FileIcon className="h-4 w-4" />}
          title={
            <span
              title={
                resource.category === "notes" || /notes?/i.test(resource.title)
                  ? `${resource.title} (Reference only. Not a guarantee of exam content.)`
                  : resource.title
              }
            >
              {cleanResourceTitle(resource.title)}
            </span>
          }
          meta={
            <span title={trailParts.join(" / ")}>
              {trailParts.slice(0, -1).join(" / ") || viewerKindLabel}
              {trailParts.length > 1 ? (
                <span className="ml-1.5 uppercase tracking-wide">
                  · {viewerKindLabel}
                </span>
              ) : null}
            </span>
          }
          hints={usePdfJs ? undefined : ["O", "F", "D", "Esc"]}
          actions={
            <>
              {isNotebook && colabUrl ? (
                <a
                  href={colabUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hidden sm:inline-flex items-center justify-center gap-1.5 h-8 px-3 text-xs font-medium rounded-lg bg-surface border border-border text-foreground hover:bg-surface-hover"
                  title="Open in Google Colab"
                >
                  <Play className="h-3.5 w-3.5" />
                  Colab
                </a>
              ) : null}
              <a
                ref={externalRef}
                href={isDrive ? driveViewUrl : resource.file_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex shrink-0 items-center justify-center rounded-lg transition-colors text-muted hover:text-foreground hover:bg-surface/80 min-h-11 min-w-11 h-11 w-11 sm:min-h-9 sm:min-w-9 sm:h-9 sm:w-9"
                title="Open in new tab (O)"
                aria-label="Open in new tab"
              >
                <ExternalLink className="h-4 w-4" />
              </a>
              <IconButton
                label={companionOpen ? "Hide study panel" : "Study panel"}
                title={
                  companionOpen ? "Hide Ask / Card / Pad" : "Ask / Card / Pad"
                }
                aria-expanded={companionOpen}
                onClick={() => setCompanionOpen((open) => !open)}
              >
                <PanelRight className="h-4 w-4" />
              </IconButton>
              <IconButton
                label="Fullscreen"
                title="Fullscreen (F)"
                className="hidden sm:inline-flex"
                onClick={() => {
                  if (!document.fullscreenElement) {
                    containerRef.current?.requestFullscreen().catch(() => {});
                  } else {
                    document.exitFullscreen().catch(() => {});
                  }
                }}
              >
                <Maximize className="h-4 w-4" />
              </IconButton>
              <a
                ref={downloadRef}
                href={downloadUrl}
                download
                className={
                  usePdfJs
                    ? "sr-only"
                    : "inline-flex shrink-0 items-center justify-center rounded-lg transition-colors text-muted hover:text-foreground hover:bg-surface/80 min-h-11 min-w-11 h-11 w-11 sm:min-h-9 sm:min-w-9 sm:h-9 sm:w-9"
                }
                title="Download (D)"
                aria-label="Download"
              >
                <Download className="h-4 w-4" />
              </a>
              <IconButton
                label="Close viewer"
                title="Close viewer (Esc)"
                variant="destructive"
                onClick={onClose}
              >
                <X className="h-4 w-4" />
              </IconButton>
            </>
          }
        />

        <div className="relative flex-1 min-h-0 overflow-hidden bg-card flex items-stretch">
          <div className={`relative flex-1 min-h-0 overflow-hidden ${companionOpen ? "max-lg:hidden" : ""}`}>
            {isLoading && !usePdfJs && (
              <ViewerLoadingOverlay
                label={loadingLabel}
                loadError={loadError}
                fallbackUrl={resource.file_url}
              />
            )}

            {isNotebook ? (
              <div className="h-full w-full">
                {textState.content !== null && (
                  <NotebookViewer content={textState.content} />
                )}
                {!isLoading && loadError && textState.content === null && (
                  <div className="h-full flex flex-col items-center justify-center gap-3 text-center text-muted">
                    <p className="text-sm">Could not load notebook in-app.</p>
                    <a
                      href={downloadUrl}
                      className="text-foreground underline underline-offset-4 text-sm"
                    >
                      Download
                    </a>
                    {colabUrl ? (
                      <a
                        href={colabUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-foreground underline underline-offset-4 text-sm"
                      >
                        Open in Colab
                      </a>
                    ) : null}
                  </div>
                )}
              </div>
            ) : isImage ? (
              <div className="h-full w-full overflow-auto bg-background flex items-center justify-center p-4 sm:p-8">
                {imageSrc ? (
                  // Drive and the files host are fetched by the browser. next/image would proxy them.
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={imageSrc}
                    alt={cleanResourceTitle(resource.title)}
                    className="max-w-full max-h-full object-contain rounded-xl border border-border shadow-sm bg-card"
                    onLoad={() => setNonTextLoading(false)}
                    onError={() => {
                      if (
                        nativeImageUrl &&
                        imageSrc === nativeImageUrl &&
                        driveImageUrl &&
                        driveImageUrl !== nativeImageUrl
                      ) {
                        setImageFallbackId(resource.id);
                        return;
                      }
                      setNonTextError(true);
                      setNonTextLoading(false);
                    }}
                  />
                ) : null}
                {!isLoading && loadError && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-center text-muted bg-background/80">
                    <p className="text-sm">Could not preview image in-app.</p>
                    <a
                      href={downloadUrl}
                      className="text-foreground underline underline-offset-4 text-sm"
                    >
                      Download image
                    </a>
                  </div>
                )}
              </div>
            ) : isCsv ? (
              <div className="h-full w-full">
                {textState.content !== null && (
                  <CsvPreview content={textState.content} />
                )}
                {!isLoading && loadError && textState.content === null && (
                  <div className="h-full flex flex-col items-center justify-center gap-3 text-center text-muted">
                    <p className="text-sm">Could not load dataset in-app.</p>
                    <a
                      href={downloadUrl}
                      className="text-foreground underline underline-offset-4 text-sm"
                    >
                      Download CSV
                    </a>
                  </div>
                )}
              </div>
            ) : isCode ? (
              <div className="h-full w-full overflow-auto bg-background p-4 sm:p-6">
                {textState.content !== null && (
                  <pre className="text-xs sm:text-sm leading-relaxed font-mono text-foreground whitespace-pre tab-size-4">
                    <code>{textState.content}</code>
                  </pre>
                )}
                {!isLoading && loadError && textState.content === null && (
                  <div className="h-full flex flex-col items-center justify-center gap-3 text-center text-muted">
                    <p className="text-sm">Could not load source in-app.</p>
                    <a
                      href={downloadUrl}
                      className="text-foreground underline underline-offset-4 text-sm"
                    >
                      Download
                    </a>
                  </div>
                )}
              </div>
            ) : usePdfJs && (driveId || nativePdfUrl) ? (
              <>
                {firstPageUrl && !previewFinished && (
                  <div className={`pointer-events-none absolute inset-0 z-10 overflow-hidden bg-background p-4 text-center ${firstPageVisible ? "" : "opacity-0"}`}>
                    {/* The files mirror publishes an already-sized first-page image. */}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={firstPageUrl} alt={`First page of ${cleanResourceTitle(resource.title)}`}
                      fetchPriority="high" decoding="async" data-pdf-first-page
                      className="mx-auto max-h-[calc(100%-2rem)] max-w-full object-contain"
                      onLoad={() => setFirstPageVisible(true)} onError={dismissFirstPage} />
                    <p role="status" className="mt-2 text-xs text-muted">Loading the full PDF…</p>
                  </div>
                )}
                <PdfPreview
                  ref={pdfRef}
                  driveId={driveId || resource.id}
                  ext={extension || "pdf"}
                  title={cleanResourceTitle(resource.title)}
                  fallbackUrl={driveViewUrl}
                  resourceId={resource.id}
                  sourceUrl={nativePdfUrl}
                  driveUrl={driveId ? getDirectDownloadUrl(driveId) : null}
                  byteLength={nativeMeta?.bytes ?? null}
                  downloadHref={downloadUrl}
                  initialPage={initialPage}
                  contentVersion={nativePdfUrl ? nativeMeta?.hash : null}
                  onFirstPaint={dismissFirstPage}
                  onLoadFailure={dismissFirstPage}
                  onReady={() => {
                    setNonTextLoading(false);
                    setNonTextError(false);
                  }}
                />
              </>
            ) : usesIframePreview && activeIframeSrc ? (
              <>
                <iframe
                  src={activeIframeSrc}
                  title={resource.title}
                  className="h-full w-full bg-background"
                  loading="eager"
                  allow="autoplay; encrypted-media"
                  referrerPolicy="no-referrer-when-downgrade"
                  onLoad={() => {
                    setNonTextLoading(false);
                    setNonTextError(false);
                  }}
                />
                {!isLoading && loadError && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-center text-muted bg-background/90 z-10 p-6">
                    <p className="text-sm">
                      Preview is taking longer than usual.
                    </p>
                    <a
                      href={isDrive ? driveViewUrl : resource.file_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-foreground underline underline-offset-4 text-sm inline-flex items-center gap-1"
                    >
                      Open file <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                )}
              </>
            ) : !waitingForCacheProbe ? (
              <div className="h-full w-full flex flex-col items-center justify-center gap-3 text-center text-muted">
                <p className="text-sm">Preview not available in-app.</p>
                <a
                  href={isDrive ? driveViewUrl : resource.file_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-foreground underline underline-offset-4 text-sm inline-flex items-center gap-1"
                >
                  Open file <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            ) : null}
          </div>

          {companionOpen && (
            <StudyCompanion
              resource={resource}
              onJump={(page) => {
                if (!window.matchMedia("(min-width: 1024px)").matches) setCompanionOpen(false);
                requestAnimationFrame(() => pdfRef.current?.scrollToPage(page));
              }}
              onCollapse={() => setCompanionOpen(false)}
            />
          )}
        </div>
      </div>

      {hasRelatedBar && (
        <ViewerRelatedBar
          label={folderLabel ? "This assignment" : "Related files"}
          items={siblings}
          onOpenRelated={onOpenRelated}
        />
      )}
    </motion.div>
  );

  if (!mounted) return null;
  return createPortal(content, document.body);
}
