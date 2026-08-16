import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Project } from "../types/models";
import { deleteLayer } from "./deleteLayer";

describe("deleteLayer", () => {
  beforeEach(() => {
    vi.stubGlobal("localStorage", { setItem: vi.fn() });
  });

  it("removes only layer-owned references and preserves Part-to-Variant links", () => {
    const project: Project = {
      canvas: { width: 1, height: 1, scale: 1, background: "checker" },
      parts: [{ id: "part", name: "part", mode: "single", variants: ["v1"] }],
      variants: [
        {
          id: "v1",
          name: "v1",
          type: "custom",
          boundLayers: ["remove", "keep"],
          attachments: [{ layerId: "remove", enabled: true }],
        },
      ],
      layers: [
        { id: "remove", name: "remove", zIndex: 0, visible: true, opacity: 1, blendMode: "source-over" },
        { id: "keep", name: "keep", zIndex: 1, visible: true, opacity: 1, blendMode: "source-over" },
      ],
      masks: [],
      presets: [],
      selections: { parts: { part: ["v1"] }, variants: {}, attachments: {} },
      meta: { version: "0.5.0", createdAt: "2026-08-16T00:00:00.000Z" },
    };

    deleteLayer(project, "remove");

    expect(project.layers.map((layer) => layer.id)).toEqual(["keep"]);
    expect(project.variants[0].boundLayers).toEqual(["keep"]);
    expect(project.variants[0].attachments).toEqual([]);
    expect(project.parts[0].variants).toEqual(["v1"]);
  });
});
