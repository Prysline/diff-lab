import { describe, expect, it } from "vitest";
import { sanitizeFileName, supportsDirectoryPicker } from "../lib/presetExport";

describe("preset export helpers", () => {
  it("sanitizes unsafe path characters while keeping a useful fallback name", () => {
    expect(sanitizeFileName("face:happy/01*")) .toBe("face_happy_01_");
    expect(sanitizeFileName("")) .toBe("preset");
    expect(sanitizeFileName("a".repeat(100))).toHaveLength(80);
  });

  it("detects the unsupported-browser path before requesting a directory", () => {
    expect(supportsDirectoryPicker({})).toBe(false);
    expect(
      supportsDirectoryPicker({ showDirectoryPicker: async () => ({}) })
    ).toBe(true);
  });
});
