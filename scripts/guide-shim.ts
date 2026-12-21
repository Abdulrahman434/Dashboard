// Lets the dashboard's Moments code run in Node for the guide builder: an in-memory Storage, no window.
class MemStorage {
  private m = new Map<string, string>();
  getItem(k: string) { return this.m.has(k) ? this.m.get(k)! : null; }
  setItem(k: string, v: string) { this.m.set(k, String(v)); }
  removeItem(k: string) { this.m.delete(k); }
  clear() { this.m.clear(); }
  key(i: number) { return [...this.m.keys()][i] ?? null; }
  get length() { return this.m.size; }
}
const g = globalThis as any;
g.Storage = MemStorage;
g.localStorage = new MemStorage();
g.sessionStorage = new MemStorage();
// Modules that listen for browser events at load get a window that ignores them.
g.window = g.window ?? { addEventListener() {}, removeEventListener() {}, dispatchEvent() { return true; }, location: { href: '', origin: '', search: '' }, setTimeout, clearTimeout };
