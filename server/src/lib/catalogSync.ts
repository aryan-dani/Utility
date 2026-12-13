import { createHash } from "node:crypto";
import { inArray, sql } from "drizzle-orm";
import type { getDb } from "../db/client.js";
import { resources, subjects, workspaceCatalogs } from "../db/schema.js";
import { buildCatalogScopes, type ResourceRow, type SubjectRow } from "./catalogBuild.js";

type Db = ReturnType<typeof getDb>;

export type CatalogSyncResult = {
  /** Scopes written or removed in this pass. 0 means nothing changed. */
  changed: number;
  removed: number;
  resourceCount: number;
  subjectCount: number;
  branchCount: number;
  semesterCount: number;
  revision: string;
};

export function catalogRevision(scopes: readonly { id: string; contentHash: string }[]): string {
  const entries = scopes.map(({ id, contentHash }) => [id, contentHash]).sort(([a], [b]) => a.localeCompare(b));
  return createHash("sha256").update(JSON.stringify(entries)).digest("hex");
}

/** Distinct branch / semester counts for the home-page stats cards. */
export function catalogCoverageCounts(subjectRows: SubjectRow[]): {
  branchCount: number;
  semesterCount: number;
} {
  const branches = new Set<string>();
  const semesters = new Set<number>();
  for (const row of subjectRows) {
    if (row.branch) branches.add(row.branch);
    if (Number.isFinite(row.semester)) semesters.add(row.semester);
  }
  return { branchCount: branches.size, semesterCount: semesters.size };
}

/**
 * Rebuilds every academic scope from Postgres and writes only the scopes whose
 * content hash changed. Scopes that no longer have any rows are removed.
 */
export async function syncCatalogs(db: Db): Promise<CatalogSyncResult> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('utility-catalog-publish'))`);
    const resourceRows = (await tx.select().from(resources)) as ResourceRow[];
    const subjectRows = (await tx.select().from(subjects)) as SubjectRow[];
    const scopes = buildCatalogScopes(resourceRows, subjectRows);
    const { branchCount, semesterCount } = catalogCoverageCounts(subjectRows);

    const existing = await tx
      .select({ id: workspaceCatalogs.id, hash: workspaceCatalogs.contentHash })
      .from(workspaceCatalogs);
    const existingHash = new Map(existing.map((row) => [row.id, row.hash]));

    let changed = 0;
    for (const scope of scopes) {
      if (existingHash.get(scope.id) === scope.contentHash) continue;
      const now = new Date();
      await tx
        .insert(workspaceCatalogs)
        .values({
          id: scope.id,
          academicYear: scope.academicYear,
          branch: scope.branch,
          semester: scope.semester,
          contentHash: scope.contentHash,
          resourceCount: scope.resourceCount,
          payload: scope.payload,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: workspaceCatalogs.id,
          set: {
            contentHash: scope.contentHash,
            resourceCount: scope.resourceCount,
            payload: scope.payload,
            updatedAt: now,
          },
        });
      changed += 1;
    }

    const keep = new Set(scopes.map((scope) => scope.id));
    const stale = existing.map((row) => row.id).filter((id) => !keep.has(id));
    if (stale.length > 0) {
      await tx.delete(workspaceCatalogs).where(inArray(workspaceCatalogs.id, stale));
    }

    return {
      changed: changed + stale.length,
      removed: stale.length,
      resourceCount: resourceRows.length,
      subjectCount: subjectRows.length,
      branchCount,
      semesterCount,
      revision: catalogRevision(scopes),
    };
  });
}
