import { describe, expect, it } from "vitest";
import { migrate } from "./project";

describe("migrate", () => {
  it("normalizes legacy linkedBy arrays and attachment defaults without losing selections", () => {
    const project = migrate({
      canvas: { width: 320, height: 480 },
      parts: [{ id: "face", name: "臉", type: "single", variants: ["smile"] }],
      variants: {
        smile: {
          name: "笑",
          type: "expression",
          attachLayers: [{ layerId: "sparkle" }],
        },
        blush: { name: "紅暈", type: "expression" },
      },
      layers: [
        { id: "mouth", linkedBy: ["smile", "blush"] },
        { id: "sparkle" },
      ],
      selections: { face: ["smile"] },
    });

    expect(project.variants.find((variant) => variant.id === "smile")?.boundLayers).toEqual(["mouth"]);
    expect(project.variants.find((variant) => variant.id === "blush")?.boundLayers).toEqual(["mouth"]);
    expect(project.variants.find((variant) => variant.id === "smile")?.attachments).toEqual([
      { layerId: "sparkle", enabled: true },
    ]);
    expect(project.selections.parts.face).toEqual(["smile"]);
  });

  it("prefers complete layer-side legacy bindings over stale variant-side links", () => {
    const project = migrate({
      canvas: { width: 320, height: 480 },
      parts: [{ id: "mouth", name: "嘴", type: "single", variants: ["eight"] }],
      variants: {
        eight: {
          name: "8",
          linkedLayers: ["left-paren"],
        },
      },
      layers: [
        { id: "left-paren", name: "(" },
        { id: "eight-layer", name: "8", linkedBy: ["eight"] },
      ],
      selections: { mouth: ["eight"] },
    });

    expect(project.variants.find((variant) => variant.id === "eight")?.boundLayers).toEqual([
      "eight-layer",
    ]);
  });
});
