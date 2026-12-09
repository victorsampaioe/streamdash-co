import { describe, expect, it } from "vitest";
import { promoteEdgeTimeouts } from "./edge-timeout-verdict";

const now = Date.parse("2026-12-08T23:40:00Z");
const recent = "2026-12-08 23:28:45.391238+00";
const old = "2026-11-01 10:00:00+00";

describe("promoteEdgeTimeouts", () => {
  it("treats a timeout as down when the server answered recently", () => {
    const out = promoteEdgeTimeouts(
      [{ server_id: "a", status: "unknown", error: "Timeout de conexão" }],
      new Map([["a", recent]]), now);
    expect(out[0].status).toBe("down");
  });

  it("keeps servers that never answer the edge as unknown", () => {
    const out = promoteEdgeTimeouts(
      [{ server_id: "a", status: "unknown", error: "Timeout de conexão" },
       { server_id: "b", status: "unknown", error: "Timeout de conexão" }],
      new Map([["a", old], ["b", null]]), now);
    expect(out.map((x) => x.status)).toEqual(["unknown", "unknown"]);
  });

  it("does not touch other statuses or errors", () => {
    const items = [
      { server_id: "a", status: "unknown", error: "Outro erro" },
      { server_id: "a", status: "degraded", error: "Timeout de conexão" },
    ];
    expect(promoteEdgeTimeouts(items, new Map([["a", recent]]), now)).toEqual(items);
  });

  it("distrusts the probe when most of a large batch times out", () => {
    const items = Array.from({ length: 30 }, (_, k) => ({ server_id: "s" + k, status: "unknown", error: "Timeout de conexão" }));
    const out = promoteEdgeTimeouts(items, new Map(items.map((i) => [i.server_id, recent])), now);
    expect(out.every((x) => x.status === "unknown")).toBe(true);
  });
});
