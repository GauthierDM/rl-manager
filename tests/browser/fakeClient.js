// Faux client Supabase : une table en mémoire persistée dans IndexedDB.
const db = () => new Promise((ok, ko) => { const r = indexedDB.open("fakeCloud", 1); r.onupgradeneeded = () => r.result.createObjectStore("rows"); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
const run = async (mode, f) => { const d = await db(); return new Promise((ok, ko) => { const tx = d.transaction("rows", mode); const r = f(tx.objectStore("rows")); tx.oncomplete = () => { d.close(); ok(r.result); }; tx.onerror = () => ko(tx.error); }); };
const all = async () => { const keys = await run("readonly", (s) => s.getAllKeys()); const vals = await run("readonly", (s) => s.getAll()); return vals.map((v, i) => ({ ...v, _k: keys[i] })); };
const path = (row, p) => { const [head, ...rest] = p.split(/->>?/); let v = row[head]; for (const k of rest) v = v?.[k]; return v ?? null; };
class Q {
  constructor(t) { this.t = t; this.f = []; this.op = "select"; this.cols = "*"; }
  select(c = "*") { this.cols = c; return this; }
  update(r) { this.op = "update"; this.r = r; return this; }
  upsert(r) { this.op = "upsert"; this.r = r; return this; }
  delete() { this.op = "delete"; return this; }
  eq(k, v) { this.f.push((r) => String(path(r, k)) === String(v)); return this; }
  is(k, v) { this.f.push((r) => path(r, k) === v); return this; }
  in(k, v) { this.f.push((r) => v.includes(path(r, k))); return this; }
  order() { return this; }
  limit() { return this; }
  maybeSingle() { this.one = true; return this; }
  async exec() {
    if (window.__offline) return { data: null, error: new Error("offline") };
    const key = (r) => `${this.t}:${r.user_id}:${r.slot ?? ""}`;
    if (this.op === "upsert") { await run("readwrite", (s) => s.put(this.r, key(this.r))); return { data: [this.r], error: null }; }
    const rows = (await all()).filter((r) => r._k.startsWith(this.t + ":") && this.f.every((f) => f(r)));
    if (this.op === "update") for (const r of rows) { const { _k, ...rest } = r; await run("readwrite", (s) => s.put({ ...rest, ...this.r }, _k)); }
    if (this.op === "delete") for (const r of rows) await run("readwrite", (s) => s.delete(r._k));
    const data = rows.map((r) => this.cols === "*" ? r : Object.fromEntries(this.cols.split(",").map((c) => { const [n, p] = c.includes(":") ? c.split(":") : [c.trim(), c.trim()]; return [n.trim(), path(r, p.trim())]; })));
    return { data: this.one ? data[0] ?? null : data, error: null };
  }
  then(a, b) { return this.exec().then(a, b); }
}
const user = { id: "local-tester" };
export const sb = { from: (t) => new Q(t), auth: { getSession: async () => ({ data: { session: { user } }, error: null }), signOut: async () => ({}), signUp: async () => ({ data: { session: { user } } }), signInWithPassword: async () => ({}), resetPasswordForEmail: async () => ({}), updateUser: async () => ({}), onAuthStateChange: () => ({}) }, rpc: async () => ({ data: null, error: null }) };
