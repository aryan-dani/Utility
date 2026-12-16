"use client";

import { useMemo, useState } from "react";
import AppLink from "@/components/ui/AppLink";
import { Search, ChevronLeft } from "lucide-react";
import type { LabFacility } from "@/lib/ishani";
import { Badge, Button, Card, EmptyState, Input, PageHeader, PageShell } from "@/components/ui";

interface LabsClientProps {
  initialLabs: LabFacility[];
  configured: boolean;
}

export default function LabsClient({
  initialLabs,
  configured,
}: LabsClientProps) {
  const labs = initialLabs;
  const [search, setSearch] = useState("");
  const [floorFilter, setFloorFilter] = useState<string>("ALL");

  const floors = useMemo(() => {
    const set = new Set<string>();
    labs.forEach((lab) => {
      const f = String(lab.floor || "").trim();
      if (f) set.add(f);
    });
    return Array.from(set).sort();
  }, [labs]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return labs.filter((lab) => {
      const floor = String(lab.floor || "").trim();
      if (floorFilter !== "ALL" && floor !== floorFilter) return false;
      if (!q) return true;
      const hay = [
        lab.labName,
        lab.roomNo,
        lab.floor,
        lab.labAssistant,
        lab.machineMake,
        lab.internet,
      ]
        .map((v) => String(v || "").toLowerCase())
        .join(" ");
      return hay.includes(q);
    });
  }, [labs, search, floorFilter]);

  return (
    <PageShell>
      <div className="mb-7">
        <AppLink
          href="/campus"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-foreground transition-colors mb-4"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          Campus
        </AppLink>
        <PageHeader
          divider
          eyebrow="Lab registry"
          title="Campus labs"
          description={
            configured
              ? `${filtered.length} of ${labs.length} labs`
              : "Campus data unavailable. Set ISHANI_API_URL to enable the lab registry."
          }
        />
      </div>

      {!configured ? (
        <EmptyState
          title="Campus data unavailable"
          description="Configure the Ishani API URL on the server to load lab facilities."
        />
      ) : (
        <>
          <div className="flex flex-col sm:flex-row gap-3 mb-6">
            <div className="relative flex-1">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted pointer-events-none" />
              <Input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search lab, room, assistantâ€¦"
                className="pl-9"
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              <Button
                type="button"
                size="sm"
                variant={floorFilter === "ALL" ? "primary" : "secondary"}
                onClick={() => setFloorFilter("ALL")}
              >
                All floors
              </Button>
              {floors.map((f) => (
                <Button
                  key={f}
                  type="button"
                  size="sm"
                  variant={floorFilter === f ? "primary" : "secondary"}
                  onClick={() => setFloorFilter(f)}
                >
                  {f}
                </Button>
              ))}
            </div>
          </div>

          {filtered.length === 0 ? (
            <EmptyState
              title="No matching labs"
              description="No labs match your filters."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {filtered.map((lab, idx) => (
                <Card
                  key={`${lab.labName}-${lab.roomNo}-${idx}`}
                  padding="md"
                  className="flex flex-col gap-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="text-sm font-semibold text-foreground">
                        {String(lab.labName || "Untitled lab")}
                      </h2>
                      <p className="text-xs text-muted mt-1">
                        {String(lab.roomNo || "-")}
                        {lab.floor ? ` Â· ${lab.floor}` : ""}
                      </p>
                    </div>
                    <Badge uppercase className="shrink-0">
                      {String(lab.internet || "-") === "Yes"
                        ? "Online"
                        : String(lab.internet || "Net n/a")}
                    </Badge>
                  </div>
                  <dl className="grid grid-cols-2 gap-3 text-xs pt-2 border-t border-border/60">
                    <div>
                      <dt className="text-[10px] font-bold uppercase tracking-widest text-muted">
                        Systems
                      </dt>
                      <dd className="text-foreground font-medium mt-0.5 tabular-nums">
                        {lab.systems ?? "-"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[10px] font-bold uppercase tracking-widest text-muted">
                        Capacity
                      </dt>
                      <dd className="text-foreground font-medium mt-0.5 tabular-nums">
                        {lab.capacity ?? "-"}
                      </dd>
                    </div>
                    <div className="col-span-2">
                      <dt className="text-[10px] font-bold uppercase tracking-widest text-muted">
                        Assistant
                      </dt>
                      <dd className="text-foreground font-medium mt-0.5">
                        {String(lab.labAssistant || "-")}
                      </dd>
                    </div>
                    {lab.machineMake ? (
                      <div className="col-span-2">
                        <dt className="text-[10px] font-bold uppercase tracking-widest text-muted">
                          Machines
                        </dt>
                        <dd className="text-foreground font-medium mt-0.5">
                          {String(lab.machineMake)}
                        </dd>
                      </div>
                    ) : null}
                  </dl>
                </Card>
              ))}
            </div>
          )}
        </>
      )}
    </PageShell>
  );
}
