"use client";

import { useMemo, useState } from "react";
import { Check, Edit2, ExternalLink, File as FileIcon, Trash, X } from "lucide-react";
import { Card, EmptyState, Skeleton } from "@/components/ui";
import { Select } from "@/components/ui/Select";
import type { Branch, Semester } from "@/lib/academic/scope";
import { BRANCH_OPTIONS, SEMESTER_OPTIONS } from "@/lib/academic/scope";
import type { AdminResource, AdminSubject } from "@/lib/admin/types";

interface AdminFilesTabProps {
  branch: Branch;
  semester: Semester;
  onBranchChange: (b: Branch) => void;
  onSemesterChange: (s: Semester) => void;
  subjects: AdminSubject[];
  resources: AdminResource[];
  loadingResources: boolean;
  onSaveEdit: (id: string, title: string, subjectId: string) => Promise<boolean>;
  onRequestDelete: (id: string) => void;
}

const INDEXABLE_EXTS = [".pdf", ".docx", ".pptx", ".doc", ".ppt"];

export function AdminFilesTab({
  branch,
  semester,
  onBranchChange,
  onSemesterChange,
  subjects,
  resources,
  loadingResources,
  onSaveEdit,
  onRequestDelete,
}: AdminFilesTabProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editSubjectId, setEditSubjectId] = useState("");

  const subjectById = useMemo(
    () => new Map(subjects.map((s) => [s.id, s.name])),
    [subjects],
  );

  const startEdit = (resource: AdminResource) => {
    setEditingId(resource.id);
    setEditTitle(resource.title);
    setEditSubjectId(resource.subject_id);
  };

  const commitEdit = async (id: string) => {
    const ok = await onSaveEdit(id, editTitle, editSubjectId);
    if (ok) setEditingId(null);
  };

  return (
    <div className="flex flex-col gap-4 sm:gap-6 animate-fade-in">
      <Card className="rounded-2xl" padding="md">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-2xs font-bold uppercase tracking-widest text-muted mb-2 ml-1">
              Branch
            </label>
            <Select<Branch>
              value={branch}
              options={BRANCH_OPTIONS}
              onChange={onBranchChange}
              size="lg"
            />
          </div>
          <div>
            <label className="block text-2xs font-bold uppercase tracking-widest text-muted mb-2 ml-1">
              Semester
            </label>
            <Select<Semester>
              value={semester}
              options={SEMESTER_OPTIONS}
              onChange={onSemesterChange}
              size="lg"
            />
          </div>
        </div>
      </Card>

      <Card className="rounded-2xl overflow-hidden" padding="none">
        {loadingResources ? (
          <div className="p-5 space-y-2.5" aria-busy="true" aria-label="Loading files">
            <Skeleton className="h-12 w-full rounded-xl" />
            <Skeleton className="h-12 w-full rounded-xl" />
            <Skeleton className="h-12 w-full rounded-xl" />
          </div>
        ) : resources.length === 0 ? (
          <EmptyState
            className="border-0 rounded-none py-12"
            title="No files found"
            description="No files found for this branch and semester."
          />
        ) : (
          <div className="divide-y divide-border max-h-[70vh] overflow-y-auto">
            {resources.map((resource) => {
              const subjectName = subjectById.get(resource.subject_id) || "Uncategorized";
              const isEditing = editingId === resource.id;
              const lowerTitle = resource.title.toLowerCase();
              const isIndexable = INDEXABLE_EXTS.some((ext) => lowerTitle.endsWith(ext));

              return (
                <div
                  key={resource.id}
                  className="p-4 flex items-center justify-between hover:bg-surface/30 transition-colors content-visibility-auto"
                >
                  <div className="flex-1 mr-4 min-w-0">
                    {isEditing ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <input
                          type="text"
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm font-medium outline-none focus:border-primary text-foreground"
                          placeholder="Resource Title"
                        />
                        <div className="relative">
                          <select
                            value={editSubjectId}
                            onChange={(e) => setEditSubjectId(e.target.value)}
                            className="ui-select w-full pr-8"
                          >
                            {subjects.map((sub) => (
                              <option key={sub.id} value={sub.id}>
                                {sub.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center gap-3">
                        <FileIcon className="w-4 h-4 text-foreground shrink-0" />
                        <div className="min-w-0">
                          <h3 className="font-bold text-foreground text-sm tracking-tight truncate">
                            {resource.title}
                          </h3>
                          <div className="flex items-center flex-wrap gap-2 mt-1">
                            <span className="text-[10px] font-bold uppercase tracking-widest text-muted">
                              {subjectName}
                            </span>
                            {resource.is_indexed ? (
                              <span className="text-[9px] font-bold uppercase tracking-wider text-foreground flex items-center gap-1">
                                <span className="w-1 h-1 rounded-full bg-foreground" />
                                Indexed
                              </span>
                            ) : isIndexable ? (
                              <span className="text-[9px] font-bold uppercase tracking-wider text-muted flex items-center gap-1">
                                <span className="w-1 h-1 rounded-full bg-muted" />
                                Pending Index
                              </span>
                            ) : (
                              <span className="text-[9px] font-bold uppercase tracking-wider text-muted/70 flex items-center gap-1">
                                <span className="w-1 h-1 rounded-full bg-muted/50" />
                                Static / Non-Indexable
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {isEditing ? (
                      <>
                        <button
                          type="button"
                          onClick={() => void commitEdit(resource.id)}
                          className="p-1.5 bg-foreground text-background rounded-lg hover:opacity-90 transition-opacity"
                          title="Save"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="p-1.5 bg-surface border border-border text-muted hover:text-foreground rounded-lg transition-colors"
                          title="Cancel"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </>
                    ) : (
                      <>
                        <a
                          href={resource.file_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-1.5 text-muted hover:text-foreground hover:bg-surface rounded-lg transition-colors"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                        <button
                          type="button"
                          onClick={() => startEdit(resource)}
                          className="p-1.5 text-muted hover:text-foreground hover:bg-surface rounded-lg transition-colors"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onRequestDelete(resource.id)}
                          className="p-1.5 text-muted hover:text-destructive hover:bg-destructive/10 rounded-lg transition-colors"
                        >
                          <Trash className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
