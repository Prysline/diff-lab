export interface DirectoryPickerHost {
  showDirectoryPicker(options: {
    mode: "readwrite";
    startIn: FileSystemDirectoryHandle | "desktop";
  }): Promise<FileSystemDirectoryHandle>;
}

export function supportsDirectoryPicker(host: unknown): host is DirectoryPickerHost {
  return (
    typeof host === "object" &&
    host !== null &&
    typeof (host as Partial<DirectoryPickerHost>).showDirectoryPicker ===
      "function"
  );
}

export function getPresetExportMode(
  host: unknown
): "directory" | "download" {
  return supportsDirectoryPicker(host) ? "directory" : "download";
}

export function sanitizeFileName(name: string) {
  return (name || "preset")
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, "_")
    .slice(0, 80);
}
