export function uid(prefix = "id"): string {
    return `${prefix}_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-4)}`;
  }

  export function byId<T extends { id: string }>(
    arr: T[],
    id: string
  ): T | undefined {
    return arr.find((x) => x.id === id);
  }