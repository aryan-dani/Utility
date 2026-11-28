import type { ResourceItem } from "@/lib/dataFetcher";
import { getDirectDownloadUrl } from "@/lib/driveFileCache";
import { getDriveEmbedUrl, getFileExtension } from "@/lib/fileUtils";

export function getViewerUrl(resource: ResourceItem, page?: number | null) {
  const extension = getFileExtension(resource.title, resource.file_url);
  const match = resource.file_url.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
  const driveId = match ? match[1] : null;

  if (driveId) {
    return getDriveEmbedUrl(driveId, page);
  }

  if (extension === "pdf") {
    return resource.file_url;
  }

  if (extension === "ppt" || extension === "pptx") {
    return `https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(resource.file_url)}`;
  }

  return resource.file_url;
}

export function getDirectUrl(resource: ResourceItem) {
  const match = resource.file_url.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
  const driveId = match ? match[1] : null;
  if (driveId) {
    return getDirectDownloadUrl(driveId);
  }
  return resource.file_url;
}
