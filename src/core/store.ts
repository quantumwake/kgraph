import type { NodeGeometry } from '../geometry/node';

/**
 * store — the measured geometry of every rendered node (size + handles,
 * relative to the node). Nodes write it from layout effects; the edge layer
 * reads it through `useSyncExternalStore`, so a measurement re-renders the
 * edges and nothing else. Panning, zooming and dragging never write here.
 */
export interface GeometryStore {
    get: (nodeId: string) => NodeGeometry | undefined;
    set: (nodeId: string, geometry: NodeGeometry) => void;
    delete: (nodeId: string) => void;
    subscribe: (listener: () => void) => () => void;
    /** Bumps on every change — the `useSyncExternalStore` snapshot. */
    version: () => number;
}

function sameGeometry(a: NodeGeometry, b: NodeGeometry): boolean {
    if (a.width !== b.width || a.height !== b.height || a.handles.length !== b.handles.length) return false;
    return a.handles.every((h, i) => {
        const o = b.handles[i];
        return h.id === o.id && h.type === o.type && h.position === o.position
            && Math.abs(h.x - o.x) < 0.5 && Math.abs(h.y - o.y) < 0.5;
    });
}

export function createGeometryStore(): GeometryStore {
    const geometry = new Map<string, NodeGeometry>();
    const listeners = new Set<() => void>();
    let version = 0;
    const emit = () => {
        version++;
        listeners.forEach((l) => l());
    };

    return {
        get: (id) => geometry.get(id),
        set: (id, g) => {
            const prev = geometry.get(id);
            if (prev && sameGeometry(prev, g)) return;
            geometry.set(id, g);
            emit();
        },
        delete: (id) => {
            if (geometry.delete(id)) emit();
        },
        subscribe: (listener) => {
            listeners.add(listener);
            return () => listeners.delete(listener);
        },
        version: () => version,
    };
}
