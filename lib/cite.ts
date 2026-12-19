export const MAX_EVIDENCE = 5;

/** Merge alternatives from each part, keeping only unions no other union beats. */
export function combine(parts: string[][][]): string[][] {
  let sets: string[][] = [[]];
  for (const options of parts) {
    const unique = new Map<string, string[]>();
    for (const set of sets) {
      for (const option of options) {
        const union = [...new Set([...set, ...option])];
        const key = JSON.stringify([...union].sort());
        if (!unique.has(key)) unique.set(key, union);
      }
    }
    const bySize = [...unique.values()].sort((a, b) => a.length - b.length);
    const kept: string[][] = [];
    for (const set of bySize) {
      if (!kept.some((k) => k.every((id) => set.includes(id)))) kept.push(set);
      if (kept.length === 500) break; // Bounds the search on absurd packets.
    }
    sets = kept;
  }
  return sets;
}

/** The smallest set; the earliest one wins a tie. */
export function smallest(sets: string[][]): string[] | undefined {
  return sets.reduce<string[] | undefined>(
    (best, set) => (best === undefined || set.length < best.length ? set : best),
    undefined,
  );
}

/**
 * Cut a proof to five records. Policies stay first, then notices, then the
 * records proving the most requirements. On a tie, the record for the
 * requirement listed last goes.
 */
export function trim(
  evidence: string[],
  policies: string[],
  notices: string[],
  proofsByRequirement: string[][][],
): { evidence: string[]; cut: string[] } {
  if (evidence.length <= MAX_EVIDENCE) return { evidence, cut: [] };
  const uses = (id: string) =>
    proofsByRequirement.flatMap((options, i) => {
      const used = options.find((option) => option.every((x) => evidence.includes(x)));
      return used?.includes(id) ? [i] : [];
    });
  const rank = (id: string) => (policies.includes(id) ? 0 : notices.includes(id) ? 1 : 2);
  const ranked = [...evidence].sort((a, b) => {
    if (rank(a) !== rank(b)) return rank(a) - rank(b);
    if (rank(a) < 2) return 0;
    const [ua, ub] = [uses(a), uses(b)];
    return ub.length - ua.length || Math.max(-1, ...ua) - Math.max(-1, ...ub);
  });
  return { evidence: ranked.slice(0, MAX_EVIDENCE), cut: ranked.slice(MAX_EVIDENCE) };
}
