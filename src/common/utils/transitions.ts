// A status machine: for each status, the statuses it may move to.
export type TransitionMap<S extends string> = Record<S, readonly S[]>;

export function canTransition<S extends string>(
  map: TransitionMap<S>,
  from: S,
  to: S,
): boolean {
  return map[from].includes(to);
}

// Every status that may move to `to`. Used as the `status: { in }`
// guard of an atomic updateMany.
export function sourcesFor<S extends string>(
  map: TransitionMap<S>,
  to: S,
): S[] {
  return (Object.keys(map) as S[]).filter((from) =>
    map[from].includes(to),
  );
}
