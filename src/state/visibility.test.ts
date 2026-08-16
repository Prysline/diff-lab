import { describe, expect, it } from "vitest";
import type { Project, Variant } from "../types/models";
import { computeVisibleLayers } from "./visibility";

function makeVariant(
  id: string,
  boundLayers: string[],
  attachmentLayer?: string
): Variant {
  return {
    id,
    name: id,
    type: "expression",
    boundLayers,
    attachments: attachmentLayer
      ? [{ layerId: attachmentLayer, enabled: true }]
      : [],
  };
}

function makeProject(): Project {
  return {
    canvas: { width: 512, height: 512, scale: 1, background: "checker" },
    parts: [
      { id: "eyes", name: "眼睛", mode: "single", variants: ["open"] },
      {
        id: "accessories",
        name: "配件",
        mode: "multi",
        variants: ["hat", "ribbon"],
      },
    ],
    variants: [
      makeVariant("open", ["eye"]),
      makeVariant("hat", ["hat-layer"], "hat-shadow"),
      makeVariant("ribbon", ["ribbon-layer"]),
      makeVariant("free", ["free-layer"]),
    ],
    layers: [
      { id: "base", name: "base", zIndex: 0, visible: true, opacity: 1, blendMode: "source-over" },
      { id: "eye", name: "eye", zIndex: 1, visible: false, opacity: 1, blendMode: "source-over" },
      { id: "hat-layer", name: "hat", zIndex: 2, visible: false, opacity: 1, blendMode: "source-over" },
      { id: "hat-shadow", name: "shadow", zIndex: 3, visible: false, opacity: 1, blendMode: "source-over" },
      { id: "ribbon-layer", name: "ribbon", zIndex: 4, visible: false, opacity: 1, blendMode: "source-over" },
      { id: "free-layer", name: "free", zIndex: 5, visible: false, opacity: 1, blendMode: "source-over" },
    ],
    masks: [],
    presets: [],
    selections: {
      parts: { eyes: ["open"], accessories: ["hat", "ribbon"] },
      variants: { free: true },
      attachments: { hat: { "hat-shadow": false } },
    },
    meta: { version: "0.5.0", createdAt: "2026-08-16T00:00:00.000Z" },
  };
}

describe("computeVisibleLayers", () => {
  it("uses selected Part variants and attachment overrides as the visible-layer contract", () => {
    const ids = computeVisibleLayers(makeProject()).map((layer) => layer.id);

    expect(ids).toEqual([
      "base",
      "eye",
      "hat-layer",
      "ribbon-layer",
      "free-layer",
    ]);
  });

  it("lets explicit layer visibility override every lower-priority source", () => {
    const project = makeProject();
    project.selections.layerVisibility = {
      base: false,
      "hat-shadow": true,
      "free-layer": false,
    };

    const ids = computeVisibleLayers(project).map((layer) => layer.id);

    expect(ids).not.toContain("base");
    expect(ids).toContain("hat-shadow");
    expect(ids).not.toContain("free-layer");
  });
});
