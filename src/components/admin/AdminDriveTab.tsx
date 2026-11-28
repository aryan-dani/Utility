"use client";

import { CloudFog, ExternalLink, HardDrive, Loader2 } from "lucide-react";
import { Card } from "@/components/ui";
import { AdminDriveUploader } from "@/components/admin/AdminDriveUploader";

interface AdminDriveTabProps {
  driveFolderUrl?: string | null;
  syncingDrive: boolean;
  onSyncDrive: () => void;
}

export function AdminDriveTab({
  driveFolderUrl,
  syncingDrive,
  onSyncDrive,
}: AdminDriveTabProps) {
  return (
    <div className="flex flex-col gap-6 animate-fade-in">
      <AdminDriveUploader
        defaultYear="2026-2027"
        defaultBranch="AIDS"
        defaultSemester={5}
      />

      <Card className="rounded-2xl" padding="lg">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 rounded-xl bg-surface border border-border flex items-center justify-center">
            <CloudFog className="w-5 h-5 text-foreground" />
          </div>
          <h3 className="text-lg font-bold tracking-tight text-foreground">
            Full Drive sync
          </h3>
        </div>
        <p className="text-sm text-muted mb-6 max-w-2xl leading-relaxed">
          Uploads above publish into the vault immediately. Use a full sync only if
          files were changed outside this uploader and the catalog looks stale.
        </p>

        <div className="flex flex-col sm:flex-row gap-3">
          <a
            href={driveFolderUrl || "https://drive.google.com/drive/my-drive"}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 bg-surface text-foreground border border-border font-semibold text-sm px-6 py-3 rounded-xl hover:bg-surface-hover transition-colors"
          >
            <span>Open Utility Drive</span>
            <ExternalLink className="w-4 h-4" />
          </a>
          <button
            type="button"
            onClick={onSyncDrive}
            disabled={syncingDrive}
            className="inline-flex items-center justify-center gap-2 bg-surface text-foreground border border-border font-semibold text-sm px-6 py-3 rounded-xl hover:bg-surface-hover hover:border-border-strong transition-colors disabled:opacity-50"
          >
            {syncingDrive ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <HardDrive className="w-4 h-4" />
            )}
            <span>{syncingDrive ? "Syncing..." : "Sync Now"}</span>
          </button>
        </div>
      </Card>
    </div>
  );
}
