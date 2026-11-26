import { distinctUntilChanged, exhaustMap, map, startWith, takeUntil, timer } from 'rxjs';

export function snapshotEvents<T>(load: () => Promise<T>, initial: T) {
  return timer(2500, 2500).pipe(
    exhaustMap(load),
    startWith(initial),
    map(snapshot => JSON.stringify(snapshot)),
    distinctUntilChanged(),
    map(() => ({ data: 'refresh' })),
    takeUntil(timer(20000)),
  );
}
