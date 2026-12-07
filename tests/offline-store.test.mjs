import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const OfflineStore = require("../web/offline-store.js");

test("OfflineStore saves, loads, and evaluates 12h shift TTL & 5m revalidate window", async () => {
  const now = 1765000000000;
  await OfflineStore.saveTabCache("task", {
    savedAt: now,
    url: "/api/sheet",
    gid: "146305735",
    data: { ok: true, rows: [{ TASK: "25-21-01-01" }] }
  });

  const rec = await OfflineStore.loadTabCache("task");
  assert.ok(rec);
  assert.equal(rec.gid, "146305735");
  assert.equal(rec.data.rows[0].TASK, "25-21-01-01");

  // 2 minutes later: still fresh for shift, no background revalidate needed
  assert.equal(OfflineStore.isCacheFreshForShift(rec, now + 2 * 60 * 1000), true);
  assert.equal(OfflineStore.needsBackgroundRevalidate(rec, now + 2 * 60 * 1000), false);

  // 10 minutes later: fresh for shift, should revalidate in background when online
  assert.equal(OfflineStore.isCacheFreshForShift(rec, now + 10 * 60 * 1000), true);
  assert.equal(OfflineStore.needsBackgroundRevalidate(rec, now + 10 * 60 * 1000), true);

  // 13 hours later: outside 12h shift TTL (still usable as emergency stale fallback)
  assert.equal(OfflineStore.isCacheFreshForShift(rec, now + 13 * 60 * 60 * 1000), false);
});

test("OfflineStore persists and clears Part 2 draft", async () => {
  await OfflineStore.savePart2Draft({
    ac: "VN-A874",
    location: "14C",
    wo: "Check found seat cover 14C torn"
  });
  const loaded = await OfflineStore.loadPart2Draft();
  assert.ok(loaded);
  assert.equal(loaded.ac, "VN-A874");
  assert.equal(loaded.location, "14C");

  await OfflineStore.clearPart2Draft();
  const cleared = await OfflineStore.loadPart2Draft();
  assert.equal(cleared, null);
});

test("OfflineStore manages Part 2 offline outbox FIFO queue", async () => {
  const r1 = await OfflineStore.enqueueOutboxItem({ AC: "VN-A861", "Nội dụng WO": "Check found seat 12A" });
  const r2 = await OfflineStore.enqueueOutboxItem({ AC: "VN-A874", "Nội dụng WO": "Check found curtain 2L" });

  assert.equal(r2.list.length, 2);
  assert.equal(r2.list[0].payload.AC, "VN-A861");
  assert.equal(r2.list[1].payload.AC, "VN-A874");

  const afterRemove = await OfflineStore.removeOutboxItem(r1.item.localId);
  assert.equal(afterRemove.length, 1);
  assert.equal(afterRemove[0].payload.AC, "VN-A874");

  await OfflineStore.removeOutboxItem(r2.item.localId);
  const emptyList = await OfflineStore.loadOutbox();
  assert.equal(emptyList.length, 0);
});
