type Handler = (payload?: any) => void;

class EventBus {
  private map = new Map<string, Set<Handler>>();

  on(event: string, handler: Handler) {
    if (!this.map.has(event)) this.map.set(event, new Set());
    this.map.get(event)!.add(handler);
    console.log(`[bus:${event}]`, handler);
    return () => this.off(event, handler);
  }

  off(event: string, handler: Handler) {
    this.map.get(event)?.delete(handler);
  }

  emit(event: string, payload?: any) {
    this.map.get(event)?.forEach(h => {
      try { h(payload); } catch (e) { console.error(`[bus:${event}]`, e); }
    });
  }

  clear() { this.map.clear(); }
}

export const bus = new EventBus();
