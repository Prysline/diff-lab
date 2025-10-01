/** 判斷是否為 blob: URL */
export function isBlobUrl(u: unknown): u is string {
  return typeof u === "string" && u.startsWith("blob:");
}

/** 安全撤銷（傳入可能為空或非 blob 的 URL 也不會丟例外） */
export function revokeIfBlobUrl(url?: string | null) {
  if (!url || !isBlobUrl(url)) return;
  try {
    URL.revokeObjectURL(url);
  } catch {}
}
