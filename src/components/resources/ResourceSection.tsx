"use client";

import { memo, useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import type { ResourceItem } from "@/lib/dataFetcher";
import {
  allTopLevelSingletons,
  collectSingletonFiles,
  countFolderFiles,
  folderScrollSelector,
  isSingletonFolder,
  singletonFile,
  type ResourceFolderNode,
} from "@/lib/resourceGroups";
import ResourceCard from "./ResourceCard";
import ResourceFolder from "./ResourceFolder";
import ResourceFileRow from "./ResourceFileRow";
import { NotesDisclaimer } from "@/components/NotesDisclaimer";

interface ResourceSectionProps {
  title: string;
  icon: React.ReactNode;
  accentColor: string;
  items?: ResourceItem[];
  /** Flat file rows (e.g. yearless PYQs) rendered as ResourceFileRow, not cards. */
  fileRows?: ResourceItem[];
  folders?: ResourceFolderNode[];
  onOpenResource: (item: ResourceItem) => void;
  onSummarize?: (item: ResourceItem) => void;
  onShare?: (item: ResourceItem) => void;
  onFavorite?: (item: ResourceItem) => void;
  favoriteIds?: Set<string>;
  offlineDriveIds?: Set<string>;
  defaultExpanded?: boolean;
  relatedCodesById?: Record<string, ResourceItem[]>;
  activeFolderId?: string | null;
  scrollToFolderId?: string | null;
  onFolderChange?: (folderId: string | null) => void;
  highlightFileId?: string | null;
}

function hasDescendant(node: ResourceFolderNode, id: string): boolean {
  for (const child of node.children) {
    if (child.id === id || hasDescendant(child, id)) return true;
  }
  return false;
}

function collectExpandDefaults(
  folders: ResourceFolderNode[],
  activeFolderId: string | null | undefined,
): Set<string> {
  const ids = new Set<string>();
  if (!activeFolderId && folders.length > 0) {
    const firstBundle = folders.find((f) => !isSingletonFolder(f));
    if (firstBundle) ids.add(firstBundle.id);
  }
  const walk = (nodes: ResourceFolderNode[]) => {
    for (const node of nodes) {
      if (
        activeFolderId &&
        (node.id === activeFolderId || hasDescendant(node, activeFolderId))
      ) {
        ids.add(node.id);
      }
      walk(node.children);
    }
  };
  walk(folders);
  return ids;
}

const ResourceSection = memo(function ResourceSection({
  title,
  icon,
  accentColor,
  items = [],
  fileRows = [],
  folders,
  onOpenResource,
  onSummarize,
  onShare,
  onFavorite,
  favoriteIds,
  offlineDriveIds,
  defaultExpanded = true,
  relatedCodesById = {},
  activeFolderId = null,
  scrollToFolderId = null,
  onFolderChange,
  highlightFileId = null,
}: ResourceSectionProps) {
  const [isExpanded, setIsExpanded] = useState(defaultExpanded);
  const useFolders = Boolean(folders && folders.length > 0);
  const flattenAllSingles = Boolean(
    useFolders && folders && allTopLevelSingletons(folders) && fileRows.length === 0,
  );
  const folderCount =
    useFolders && folders
      ? folders.reduce((sum, f) => sum + countFolderFiles(f), 0)
      : 0;
  const totalCount = useFolders
    ? folderCount + fileRows.length
    : items.length + fileRows.length;

  const singletonCardItems =
    flattenAllSingles && folders ? collectSingletonFiles(folders) : [];

  const [expandedIds, setExpandedIds] = useState<Set<string>>(() =>
    useFolders && folders
      ? collectExpandDefaults(folders, activeFolderId)
      : new Set(),
  );
  const expandedIdsRef = useRef(expandedIds);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    expandedIdsRef.current = expandedIds;
  }, [expandedIds]);

  useEffect(() => {
    if (!flattenAllSingles || !scrollToFolderId || !scrollRef.current) return;
    const el = scrollRef.current.querySelector(
      folderScrollSelector(scrollToFolderId),
    );
    el?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [flattenAllSingles, scrollToFolderId, singletonCardItems.length]);

  useEffect(() => {
    if (!useFolders || !folders || !activeFolderId) return;
    queueMicrotask(() => {
      setExpandedIds((prev) => {
        const next = new Set(prev);
        let changed = false;
        const ensure = (nodes: ResourceFolderNode[]) => {
          for (const node of nodes) {
            if (
              node.id === activeFolderId ||
              hasDescendant(node, activeFolderId)
            ) {
              if (!next.has(node.id)) {
                next.add(node.id);
                changed = true;
              }
            }
            ensure(node.children);
          }
        };
        ensure(folders);
        return changed ? next : prev;
      });
    });
  }, [useFolders, folders, activeFolderId]);

  const toggleFolder = useCallback(
    (folderId: string) => {
      const wasExpanded = expandedIdsRef.current.has(folderId);
      setExpandedIds((prev) => {
        const next = new Set(prev);
        if (prev.has(folderId)) next.delete(folderId);
        else next.add(folderId);
        return next;
      });
      if (wasExpanded) {
        if (activeFolderId === folderId) onFolderChange?.(null);
      } else {
        onFolderChange?.(folderId);
      }
    },
    [activeFolderId, onFolderChange],
  );

  if (totalCount === 0) return null;

  return (
    <div className="space-y-4">
      <button
        type="button"
        onClick={() => setIsExpanded((prev) => !prev)}
        aria-expanded={isExpanded}
        data-glass-cursor-no-snap=""
        className="w-full flex items-center gap-3 pb-3 border-b border-border group cursor-pointer select-none"
      >
        <div
          className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 transition-colors"
          style={{
            background: `color-mix(in srgb, ${accentColor} 12%, transparent)`,
            color: accentColor,
          }}
        >
          {icon}
        </div>
        <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">
          {title}
        </h3>
        <span
          className="text-[10px] font-bold px-2 py-0.5 rounded-md"
          style={{
            background: `color-mix(in srgb, ${accentColor} 10%, transparent)`,
            color: accentColor,
          }}
        >
          {totalCount}
        </span>
        <ChevronDown
          className={`w-4 h-4 ml-auto text-muted group-hover:text-foreground transition-transform duration-200 ${
            isExpanded ? "rotate-0" : "-rotate-90"
          }`}
        />
      </button>

      <div className="accordion-grid" data-open={isExpanded}>
        <div>
          {/notes/i.test(title) && <NotesDisclaimer compact className="mb-3" />}

          {useFolders && folders && flattenAllSingles ? (
            <div
              ref={scrollRef}
              className="glass-panel grid grid-cols-1 rounded-2xl overflow-hidden border border-border/70 shadow-sm"
            >
              {singletonCardItems.map((item) => {
                const folderMatch = folders.find(
                  (f) => singletonFile(f)?.id === item.id,
                );
                const highlighted =
                  highlightFileId === item.id ||
                  (!!activeFolderId && folderMatch?.id === activeFolderId);
                return (
                  <div
                    key={item.id}
                    {...(folderMatch && activeFolderId === folderMatch.id
                      ? { "data-folder-scroll": folderMatch.id }
                      : {})}
                    className={`file-cell h-full ${
                      highlighted ? "ring-2 ring-inset ring-foreground/20" : ""
                    }`}
                  >
                    <ResourceCard
                      item={item}
                      onOpenResource={onOpenResource}
                      onShare={onShare}
                      onFavorite={onFavorite}
                      isFavorite={favoriteIds?.has(item.id)}
                      offlineDriveIds={offlineDriveIds}
                    relatedCodes={relatedCodesById[item.id]}
                    />
                  </div>
                );
              })}
            </div>
          ) : null}

          {(useFolders && folders && !flattenAllSingles) || fileRows.length > 0 ? (
            <div className="glass-panel rounded-2xl border border-border/70 overflow-hidden">
              {useFolders &&
                folders &&
                !flattenAllSingles &&
                folders.map((folder) => {
                  if (isSingletonFolder(folder)) {
                    const item = singletonFile(folder);
                    if (!item) return null;
                    return (
                      <ResourceFileRow
                        key={folder.id}
                        item={item}
                        onOpenResource={onOpenResource}
                        onSummarize={onSummarize}
                        onShare={onShare}
                        onFavorite={onFavorite}
                        isFavorite={favoriteIds?.has(item.id)}
                        offlineDriveIds={offlineDriveIds}
                        highlight={
                          highlightFileId === item.id ||
                          activeFolderId === folder.id
                        }
                        scrollTarget={scrollToFolderId === folder.id}
                      />
                    );
                  }
                  return (
                    <ResourceFolder
                      key={folder.id}
                      folder={folder}
                      expanded={expandedIds.has(folder.id)}
                      onToggle={toggleFolder}
                      expandedIds={expandedIds}
                      onOpenResource={onOpenResource}
                      onSummarize={onSummarize}
                      onShare={onShare}
                      onFavorite={onFavorite}
                      favoriteIds={favoriteIds}
                      offlineDriveIds={offlineDriveIds}
                      highlightFileId={highlightFileId}
                      activeFolderId={activeFolderId}
                      scrollToId={scrollToFolderId}
                    />
                  );
                })}
              {fileRows.map((item) => (
                <ResourceFileRow
                  key={item.id}
                  item={item}
                  onOpenResource={onOpenResource}
                  onSummarize={onSummarize}
                  onShare={onShare}
                  onFavorite={onFavorite}
                  isFavorite={favoriteIds?.has(item.id)}
                  offlineDriveIds={offlineDriveIds}
                  highlight={highlightFileId === item.id}
                />
              ))}
            </div>
          ) : null}

          {!useFolders && items.length > 0 ? (
            <div className="glass-panel grid grid-cols-1 rounded-2xl overflow-hidden border border-border/70 shadow-sm">
              {items.map((item) => (
                <div key={item.id} className="file-cell h-full">
                  <ResourceCard
                    item={item}
                    onOpenResource={onOpenResource}
                    onShare={onShare}
                    onFavorite={onFavorite}
                    isFavorite={favoriteIds?.has(item.id)}
                    offlineDriveIds={offlineDriveIds}
                    relatedCodes={relatedCodesById[item.id]}
                  />
                </div>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
});

export default ResourceSection;
