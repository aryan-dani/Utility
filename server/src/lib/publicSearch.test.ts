import { beforeEach, describe, expect, it, vi } from "vitest";

const { select, retrieve } = vi.hoisted(() => ({ select: vi.fn(), retrieve: vi.fn() }));
vi.mock("../db/client.js", () => ({ getDb: () => ({ select }) }));
vi.mock("./retrieve.js", () => ({ retrieve }));

import { publicRoutes } from "../api/routes/public.js";

const search = "/search?q=memory&year=2026-2027&branch=AIDS&semester=5";

beforeEach(() => {
  select.mockReset();
  retrieve.mockReset();
});

describe("public document search", () => {
  it("rejects invalid scopes without querying the database", async () => {
    const response = await publicRoutes.request("/search?q=memory&year=2026-2027&branch=AIDS&semester=9");
    expect(response.status).toBe(400);
    expect(select).not.toHaveBeenCalled();
  });

  it("returns only published documents in the requested scope, without AI or sign-in", async () => {
    select.mockReturnValue({
      from: () => ({
        where: () => ({
          limit: async () => [{ payload: { resources: [{ id: "visible", title: "Virtual memory", subject_name: "OS" }] } }],
        }),
      }),
    });
    retrieve.mockResolvedValue({
      sources: [
        { resourceId: "hidden", text: "Hidden chunk" },
        { resourceId: "visible", text: "Published chunk", sectionLabel: "Page 3" },
        { resourceId: "visible", text: "Another chunk" },
      ],
    });
    const response = await publicRoutes.request(search);
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(retrieve).toHaveBeenCalledWith({
      query: "memory", academicYear: "2026-2027", branch: "AIDS", semester: 5, resourceIds: ["visible"], lexicalOnly: true,
    });
    expect(await response.json()).toEqual({
      results: [{
        resource_id: "visible", title: "Virtual memory", subject_name: "OS", section_label: "Page 3", snippet: "Published chunk",
      }],
    });
  });
});
