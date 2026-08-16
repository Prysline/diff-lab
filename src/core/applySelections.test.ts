import { describe, expect, it } from "vitest";
import type { Project } from "../types/models";
import { applySelectionsToLayers } from "./applySelections";

function makeImportedProject(): Project {
  return {
    canvas: { width: 400, height: 500, scale: 1, background: "checker" },
    parts: [
      {
        id: "skin",
        name: "皮膚",
        mode: "single",
        variants: ["normal", "pale"],
      },
    ],
    variants: [
      {
        id: "normal",
        name: "一般",
        type: "custom",
        boundLayers: ["skin-normal"],
        attachments: [],
      },
      {
        id: "pale",
        name: "蒼白",
        type: "custom",
        boundLayers: ["skin-pale"],
        attachments: [],
      },
    ],
    layers: [
      {
        id: "base",
        name: "底圖",
        zIndex: 0,
        visible: true,
        opacity: 1,
        blendMode: "source-over",
      },
      {
        id: "skin-normal",
        name: "一般皮膚",
        zIndex: 1,
        visible: true,
        opacity: 1,
        blendMode: "source-over",
      },
      {
        id: "skin-pale",
        name: "蒼白皮膚",
        zIndex: 1,
        visible: false,
        opacity: 1,
        blendMode: "source-over",
      },
    ],
    masks: [],
    presets: [],
    selections: {
      parts: { skin: ["pale"] },
      variants: {},
      attachments: {},
    },
    meta: { version: "0.5.0", createdAt: "2025-10-04T15:38:26.551Z" },
  };
}

describe("applySelectionsToLayers", () => {
  it("switches imported variant-controlled layers without runtime-only markers", () => {
    const project = makeImportedProject();

    applySelectionsToLayers(project);

    expect(project.layers.find((layer) => layer.id === "base")?.visible).toBe(true);
    expect(project.layers.find((layer) => layer.id === "skin-normal")?.visible).toBe(false);
    expect(project.layers.find((layer) => layer.id === "skin-pale")?.visible).toBe(true);
    expect(project.layers.some((layer) => "_linked" in layer)).toBe(false);
  });
});
