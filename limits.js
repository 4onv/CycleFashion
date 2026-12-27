// Per-process token buckets. Global gates also cover fresh sessions and
// unrecognized cookies. Use a shared gateway before any multi-host rollout.
export function limiter(clock = Date.now) {
  const buckets = new Map();
  const rules = {
    total: [300, 10], // burst then refill per second
    start: [30, 0.25],
    write: [60, 1],
    read: [90, 2],
    try: [3, 1 / 60],
    credits: [8, 1 / 10],
    provider: [8, 1 / 30],
  };
  return (kind, subject = "") => {
    const now = clock(),
      [cap, perSecond] = rules[kind],
      id = kind + "." + subject;
    if (buckets.size >= 2048 && !buckets.has(id)) {
      for (const [k, v] of buckets) if (v.refilled <= now) buckets.delete(k);
      if (buckets.size >= 2048) return 60;
    }
    const old = buckets.get(id);
    const tokens = old
      ? Math.min(
          cap,
          old.left + (Math.max(0, now - old.when) * perSecond) / 1000,
        )
      : cap;
    const wait = tokens < 1 ? Math.ceil(((1 - tokens) * 1000) / perSecond) : 0;
    const left = wait ? tokens : tokens - 1;
    buckets.set(id, {
      when: now,
      left,
      refilled: now + ((cap - left) * 1000) / perSecond,
    });
    return Math.ceil(wait / 1000);
  };
}
