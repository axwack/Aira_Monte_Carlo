/**
 * What happens to saved checkpoints when a profile file is imported. A file
 * without checkpoints must never erase the ones already saved: they are typed by
 * hand and nothing can regenerate them.
 *
 * `fileOnly` is set only when both sides hold checkpoints that differ, so the
 * caller can offer it as the alternative to the combined list.
 */
export function resolveImportedCheckpoints(existing, imported) {
  const mine = Array.isArray(existing) ? existing : [];
  const file = (Array.isArray(imported) ? imported : []).filter((c) => c && typeof c === "object");
  if (!file.length) return { checkpoints: mine, fileOnly: null, replaced: 0 };
  if (!mine.length) return { checkpoints: file, fileOnly: null, replaced: 0 };

  const same = (a, b) => String(a.id) === String(b.id) || a.date === b.date;
  const equal = (a, b) => a.date === b.date && Number(a.value) === Number(b.value) && (a.note || "") === (b.note || "");
  const kept = mine.filter((m) => !file.some((f) => same(m, f)));
  const replaced = mine.filter((m) => file.some((f) => same(m, f)) && !file.some((f) => equal(m, f))).length;
  const checkpoints = [...kept, ...file].sort((a, b) => String(a.date).localeCompare(String(b.date)));
  return { checkpoints, fileOnly: kept.length || replaced ? file : null, replaced };
}
