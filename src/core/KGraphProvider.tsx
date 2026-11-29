import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import type {
    EdgeChange, FitViewOptions, HandleInfo, KGraphContextValue, KGraphEdge, KGraphNode,
    KGraphTheme, KGraphViewport, NodeChange, OrganizeOptions, Rect, XY,
} from '../types';
import { nodeBox } from '../geometry/node';
import { layoutGraph } from '../layout/layered';
import { ThemeContext, defaultTheme } from '../theme';
import { createGeometryStore, type GeometryStore } from './store';
import { useLatest } from './hooks';

// ============================================================================
// Contexts
// ============================================================================

const KGraphContext = createContext<KGraphContextValue | null>(null);

/**
 * Internal, referentially stable: everything a node or edge needs that must
 * NOT re-render it on every pan frame.
 */
export interface CanvasInternals {
    store: GeometryStore;
    viewportRef: { readonly current: KGraphViewport };
    screenToCanvas: (clientX: number, clientY: number) => XY;
}

const InternalsContext = createContext<CanvasInternals | null>(null);

export function useKGraphContext(): KGraphContextValue {
    const ctx = useContext(KGraphContext);
    if (!ctx) throw new Error('useKGraphContext must be used within a KGraphCanvas');
    return ctx;
}

export function useCanvasInternals(): CanvasInternals {
    const ctx = useContext(InternalsContext);
    if (!ctx) throw new Error('kgraph internals used outside a KGraphCanvas');
    return ctx;
}

// ============================================================================
// Provider
// ============================================================================

interface KGraphProviderProps {
    children: React.ReactNode;
    nodes: KGraphNode[];
    edges: KGraphEdge[];
    onNodesChange?: (changes: NodeChange[]) => void;
    onEdgesChange?: (changes: EdgeChange[]) => void;
    initialViewport?: KGraphViewport;
    minZoom?: number;
    maxZoom?: number;
    theme?: Partial<KGraphTheme>;
    layoutOptions?: OrganizeOptions;
}

const ZOOM_STEP = 1.2;

export const KGraphProvider: React.FC<KGraphProviderProps> = ({
    children,
    nodes,
    edges,
    onNodesChange,
    onEdgesChange,
    initialViewport = { x: 0, y: 0, zoom: 1 },
    minZoom = 0.1,
    maxZoom = 4,
    theme,
    layoutOptions,
}) => {
    const [viewport, setViewport] = useState<KGraphViewport>(initialViewport);
    const [store] = useState(createGeometryStore);
    const containerRef = useRef<HTMLDivElement>(null);
    const viewportRef = useLatest(viewport);

    const clampZoom = useCallback((z: number) => Math.min(Math.max(z, minZoom), maxZoom), [minZoom, maxZoom]);

    // ── coordinates ─────────────────────────────────────────────────────────
    const screenToCanvas = useCallback((clientX: number, clientY: number): XY => {
        const rect = containerRef.current?.getBoundingClientRect();
        const v = viewportRef.current;
        if (!rect) return { x: clientX, y: clientY };
        return { x: (clientX - rect.left - v.x) / v.zoom, y: (clientY - rect.top - v.y) / v.zoom };
    }, [viewportRef]);

    const canvasToScreenPosition = useCallback((canvasX: number, canvasY: number): XY => {
        const rect = containerRef.current?.getBoundingClientRect();
        if (!rect) return { x: canvasX, y: canvasY };
        return { x: canvasX * viewport.zoom + viewport.x + rect.left, y: canvasY * viewport.zoom + viewport.y + rect.top };
    }, [viewport]);

    // ── geometry ────────────────────────────────────────────────────────────
    const rectOf = useCallback((node: KGraphNode): Rect => nodeBox(node, store.get(node.id)), [store]);

    const getNodeRect = useCallback((nodeId: string) => {
        const node = nodes.find((n) => n.id === nodeId);
        return node && rectOf(node);
    }, [nodes, rectOf]);

    const getHandlePosition = useCallback((nodeId: string, handleId: string): HandleInfo | undefined => {
        const node = nodes.find((n) => n.id === nodeId);
        const h = node && nodeBox(node, store.get(nodeId)).handles.find((x) => x.id === handleId);
        return h && { nodeId, handleId, type: h.type, position: h.position, x: h.x, y: h.y };
    }, [nodes, store]);

    const getAllHandles = useCallback(() => {
        const all = new Map<string, HandleInfo>();
        for (const node of nodes) {
            for (const h of nodeBox(node, store.get(node.id)).handles) {
                all.set(`${node.id}:${h.id}`, { nodeId: node.id, handleId: h.id, type: h.type, position: h.position, x: h.x, y: h.y });
            }
        }
        return all;
    }, [nodes, store]);

    // ── viewport ────────────────────────────────────────────────────────────
    const fitBounds = useCallback((bounds: Rect, padding = 0.2, zoomCap = maxZoom) => {
        const rect = containerRef.current?.getBoundingClientRect();
        if (!rect || rect.width === 0 || bounds.width <= 0 || bounds.height <= 0) return;
        const zoom = Math.min(
            clampZoom((rect.width * (1 - padding * 2)) / bounds.width),
            clampZoom((rect.height * (1 - padding * 2)) / bounds.height),
            Math.min(maxZoom, zoomCap),
        );
        setViewport({
            x: rect.width / 2 - (bounds.x + bounds.width / 2) * zoom,
            y: rect.height / 2 - (bounds.y + bounds.height / 2) * zoom,
            zoom,
        });
    }, [clampZoom, maxZoom]);

    // Frames the whole graph, or just `options.nodes`; `maxZoom` keeps a small subset legible.
    const fitView = useCallback((options?: FitViewOptions) => {
        const wanted = options?.nodes && new Set(options.nodes);
        const subset = nodes.filter((n) => !n.hidden && (!wanted || wanted.has(n.id)));
        if (subset.length === 0) return;
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        for (const node of subset) {
            const r = rectOf(node);
            minX = Math.min(minX, r.x);
            minY = Math.min(minY, r.y);
            maxX = Math.max(maxX, r.x + r.width);
            maxY = Math.max(maxY, r.y + r.height);
        }
        fitBounds({ x: minX, y: minY, width: maxX - minX, height: maxY - minY }, options?.padding, options?.maxZoom);
    }, [nodes, rectOf, fitBounds]);

    // Zoom about the container's centre.
    const zoomTo = useCallback((level: number) => {
        setViewport((v) => {
            const rect = containerRef.current?.getBoundingClientRect();
            const zoom = clampZoom(level);
            if (!rect) return { ...v, zoom };
            const cx = rect.width / 2;
            const cy = rect.height / 2;
            return { x: cx - (cx - v.x) * (zoom / v.zoom), y: cy - (cy - v.y) * (zoom / v.zoom), zoom };
        });
    }, [clampZoom]);

    const zoomIn = useCallback(() => zoomTo(viewportRef.current.zoom * ZOOM_STEP), [zoomTo, viewportRef]);
    const zoomOut = useCallback(() => zoomTo(viewportRef.current.zoom / ZOOM_STEP), [zoomTo, viewportRef]);

    // ── layout ──────────────────────────────────────────────────────────────
    const organize = useCallback((options?: OrganizeOptions) => {
        const opts = { ...layoutOptions, ...options };
        const visible = nodes.filter((n) => !n.hidden && !opts.ignore?.(n));
        if (visible.length === 0) return;
        const sized = visible.map((n) => {
            const r = rectOf(n);
            return { id: n.id, width: r.width, height: r.height };
        });
        const layout = layoutGraph(sized, edges.filter((e) => !e.hidden), opts);

        onNodesChange?.(visible.map((n) => ({ type: 'position', id: n.id, position: layout.positions[n.id], dragging: false })));
        // Old pivots are meaningless once the nodes have moved: replace or clear them.
        const edgeChanges: EdgeChange[] = edges
            .filter((e) => layout.waypoints[e.id] || e.waypoints?.length)
            .map((e) => ({ type: 'update', id: e.id, patch: { waypoints: layout.waypoints[e.id] } }));
        if (edgeChanges.length) onEdgesChange?.(edgeChanges);

        if (opts.fitView !== false) {
            const o = opts.origin ?? { x: 0, y: 0 };
            fitBounds({ x: o.x, y: o.y, width: layout.width, height: layout.height });
        }
    }, [nodes, edges, layoutOptions, rectOf, onNodesChange, onEdgesChange, fitBounds]);

    // ── values ──────────────────────────────────────────────────────────────
    const internals = useMemo<CanvasInternals>(() => ({ store, viewportRef, screenToCanvas }), [store, viewportRef, screenToCanvas]);

    const value = useMemo<KGraphContextValue>(() => ({
        viewport, setViewport, screenToCanvasPosition: screenToCanvas, canvasToScreenPosition,
        fitView, zoomIn, zoomOut, zoomTo, organize,
        getNodeRect, getHandlePosition, getAllHandles,
        containerRef, nodes, edges,
    }), [viewport, screenToCanvas, canvasToScreenPosition, fitView, zoomIn, zoomOut, zoomTo, organize,
        getNodeRect, getHandlePosition, getAllHandles, nodes, edges]);

    const mergedTheme = useMemo(() => (theme ? { ...defaultTheme, ...theme } : defaultTheme), [theme]);

    return (
        <ThemeContext.Provider value={mergedTheme}>
            <InternalsContext.Provider value={internals}>
                <KGraphContext.Provider value={value}>
                    {children}
                </KGraphContext.Provider>
            </InternalsContext.Provider>
        </ThemeContext.Provider>
    );
};

export default KGraphProvider;
