import { Layer, Project, Variant } from "../types/models";

export function collectControlledLayerIds(p: Project): Set<string> {
  const ids = new Set<string>();
  for (const variant of p.variants) {
    variant.boundLayers.forEach((id) => ids.add(id));
    variant.attachments.forEach((attachment) => ids.add(attachment.layerId));
  }
  return ids;
}

export function collectActiveVariantIds(p: Project): Set<string> {
  const referencedByParts = new Set(p.parts.flatMap((part) => part.variants));
  const active = new Set<string>();

  for (const part of p.parts) {
    const selected = p.selections.parts?.[part.id] ?? [];
    const ids = part.mode === "single" ? selected.slice(0, 1) : selected;
    ids.forEach((id) => active.add(id));
  }

  for (const variant of p.variants) {
    if (
      !referencedByParts.has(variant.id) &&
      p.selections.variants?.[variant.id] === true
    ) {
      active.add(variant.id);
    }
  }
  return active;
}

export function resolveVisibleLayerIds(p: Project): Set<string> {
  const controlled = collectControlledLayerIds(p);
  const show = new Set(
    p.layers
      .filter((layer) => layer.visible && !controlled.has(layer.id))
      .map((layer) => layer.id)
  );
  const variantsById = new Map(
    p.variants.map((variant) => [variant.id, variant])
  );

  const addVariantLayers = (variant: Variant) => {
    variant.boundLayers.forEach((id) => show.add(id));
    variant.attachments.forEach((attachment) => {
      const enabled =
        p.selections.attachments?.[variant.id]?.[attachment.layerId] ??
        attachment.enabled;
      if (enabled) show.add(attachment.layerId);
    });
  };

  collectActiveVariantIds(p).forEach((id) => {
    const variant = variantsById.get(id);
    if (variant) addVariantLayers(variant);
  });

  Object.entries(p.selections.layerVisibility ?? {}).forEach(
    ([layerId, visible]) => {
      if (visible) show.add(layerId);
      else show.delete(layerId);
    }
  );
  return show;
}

/** 根據 selections + 變體 + 部件 + 覆寫，計算最終可見層清單（已排序） */
export function computeVisibleLayers(p: Project): Layer[] {
  const byId = new Map(p.layers.map((layer) => [layer.id, layer]));
  const result = Array.from(resolveVisibleLayerIds(p))
    .map((id) => byId.get(id))
    .filter((layer): layer is Layer => Boolean(layer));
  result.sort((a, b) => a.zIndex - b.zIndex);
  return result;
}
