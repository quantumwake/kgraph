import { useEffect, useLayoutEffect, useRef } from 'react';

export const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

/**
 * A ref that always holds the latest `value` — for window listeners and
 * stable callbacks that must read current props without re-subscribing.
 */
export function useLatest<T>(value: T): { readonly current: T } {
    const ref = useRef(value);
    useIsomorphicLayoutEffect(() => {
        ref.current = value;
    });
    return ref;
}
