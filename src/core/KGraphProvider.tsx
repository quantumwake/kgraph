import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type {
    EdgeChange, FitViewOptions, HandleInfo, KGraphContextValue, KGraphEdge, KGraphNode,
    KGraphTheme, KGraphViewport, LayoutNode, MoveNodesOptions, NodeChange, OrganizeOptions, Rect, XY,
} from '../types';
import { nodeBox } from '../geometry/node';
import { layoutGraph } from '../layout/layered';
import { layoutCompound } from '../layout/compound';
import { lerp, tween } from './tween';
import { parentsFirst, withDescendants } from './hierarchy';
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
/** `organize({ animate: true })` glides for this long. */
const ANIMATE_MS = 400;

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
    const graphRef = useLatest({ nodes, edges, onNodesChange, onEdgesChange });
    // In-flight animations: a new one of the same kind replaces the old.
    const cancelMoveRef = useRef<() => void>(() => {});
    const cancelViewRef = useRef<() => void>(() => {});
    useEffect(() => () => {
        // A move in flight is closed (its last changes get dragging: false), so a history is not left mid-drag.
        cancelMoveRef.current();
        cancelViewRef.current();
    }, []);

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
    const fitBounds = useCallback((bounds: Rect, padding = 0.2, zoomCap = maxZoom, duration = 0) => {
        const rect = containerRef.current?.getBoundingClientRect();
        if (!rect || rect.width === 0 || bounds.width <= 0 || bounds.height <= 0) return;
        const zoom = Math.min(
            clampZoom((rect.width * (1 - padding * 2)) / bounds.width),
            clampZoom((rect.height * (1 - padding * 2)) / bounds.height),
            Math.min(maxZoom, zoomCap),
        );
        const to = {
            x: rect.width / 2 - (bounds.x + bounds.width / 2) * zoom,
            y: rect.height / 2 - (bounds.y + bounds.height / 2) * zoom,
            zoom,
        };
        cancelViewRef.current();
        const from = viewportRef.current;
        cancelViewRef.current = tween(duration, (k) => setViewport(k === 1 ? to : {
            x: lerp(from.x, to.x, k), y: lerp(from.y, to.y, k), zoom: lerp(from.zoom, to.zoom, k),
        }));
    }, [clampZoom, maxZoom, viewportRef]);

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
        fitBounds({ x: minX, y: minY, width: maxX - minX, height: maxY - minY }, options?.padding, options?.maxZoom, options?.duration);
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

    // ── motion ──────────────────────────────────────────────────────────────
    const moveNodes = useCallback((positions: Record<string, XY>, options: MoveNodesOptions = {}) => {
        cancelMoveRef.current();
        const { nodes: ns, edges: es } = graphRef.current;
        const from = new Map(ns.map((n) => [n.id, n.position]));
        const ids = Object.keys(positions).filter((id) => from.has(id));
        const at = (k: number, dragging: boolean): NodeChange[] => ids.map((id) => {
            const a = from.get(id)!;
            const b = positions[id];
            return { type: 'position', id, position: k === 1 ? b : { x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k) }, dragging };
        });

        // Pivots glide too when the count matches; otherwise they go at the start and come back at the end.
        const wanted = options.waypoints ?? {};
        const pivots = es.filter((e) => e.id in wanted).map((e) => ({ id: e.id, a: e.waypoints, b: wanted[e.id] }));
        const glides = pivots.filter((p) => p.a?.length && p.a.length === p.b?.length);
        const jumps = pivots.filter((p) => !glides.includes(p));
        const edgesAt = (list: typeof pivots, k: number): EdgeChange[] => list.map((p) => ({
            type: 'update', id: p.id,
            patch: { waypoints: k === 1 || !p.a || !p.b ? p.b : p.b.map((q, i) => ({ x: lerp(p.a![i].x, q.x, k), y: lerp(p.a![i].y, q.y, k) })) },
            dragging: k < 1,
        }));

        // Every change sent with dragging: true until one with dragging: false — closed on cancel and unmount.
        const openNodes = new Map<string, NodeChange>();
        const openEdges = new Map<string, EdgeChange>();
        const send = (nodeChanges: NodeChange[], edgeChanges: EdgeChange[]) => {
            for (const c of nodeChanges) {
                if (c.type !== 'position') continue;
                if (c.dragging) openNodes.set(c.id, c);
                else openNodes.delete(c.id);
            }
            for (const c of edgeChanges) {
                if (c.type !== 'update') continue;
                if (c.dragging) openEdges.set(c.id, c);
                else openEdges.delete(c.id);
            }
            const g = graphRef.current;
            if (nodeChanges.length) g.onNodesChange?.(nodeChanges);
            if (edgeChanges.length) g.onEdgesChange?.(edgeChanges);
        };

        const duration = options.duration ?? 0;
        if (duration > 0 && jumps.some((p) => p.a?.length)) {
            send([], jumps.filter((p) => p.a?.length).map((p) => ({ type: 'update', id: p.id, patch: { waypoints: undefined }, dragging: true })));
        }
        const cancel = tween(duration, (k) => {
            const last = k === 1;
            send(ids.length ? at(k, !last) : [], last ? edgesAt(pivots, 1) : edgesAt(glides, k));
        });
        cancelMoveRef.current = () => {
            cancel();
            // Stopped part way (also before its first frame): end it where it is.
            if (openNodes.size || openEdges.size) {
                send(
                    [...openNodes.values()].map((c) => ({ ...c, dragging: false }) as NodeChange),
                    [...openEdges.values()].map((c) => ({ ...c, dragging: false }) as EdgeChange),
                );
            }
        };
    }, [graphRef]);

    // ── layout ──────────────────────────────────────────────────────────────
    const organize = useCallback((options?: OrganizeOptions) => {
        const { fitView: frame, ignore, layout, animate, ...opts } = { ...layoutOptions, ...options };
        const visible = nodes.filter((n) => !n.hidden && !ignore?.(n));
        if (visible.length === 0) return;
        const ids = new Set(visible.map((n) => n.id));
        const sized: LayoutNode[] = visible.map((n) => {
            const r = rectOf(n);
            return { id: n.id, width: r.width, height: r.height, parentId: n.parentId && ids.has(n.parentId) ? n.parentId : undefined };
        });
        const links = edges.filter((e) => !e.hidden && ids.has(e.source) && ids.has(e.target));
        // Nested nodes lay out block by block, with whichever algorithm.
        const result = sized.some((n) => n.parentId)
            ? layoutCompound(sized, links, { ...opts, layout: layout ?? layoutGraph })
            : (layout ?? layoutGraph)(sized, links, opts);

        if (result.sizes && Object.keys(result.sizes).length) {
            onNodesChange?.(Object.entries(result.sizes).map(([id, dimensions]) => ({ type: 'dimensions', id, dimensions })));
        }
        // Old pivots are meaningless once the nodes have moved: replace or clear them.
        const waypoints: Record<string, XY[] | undefined> = {};
        for (const e of edges) if (result.waypoints[e.id] || e.waypoints?.length) waypoints[e.id] = result.waypoints[e.id];
        // Hidden descendants (a collapsed group's members) travel with their nearest laid-out ancestor.
        const positions = { ...result.positions };
        if (nodes.some((n) => n.hidden && n.parentId)) {
            for (const n of parentsFirst(visible)) {
                const p = result.positions[n.id];
                if (!p) continue;
                for (const d of withDescendants([n], nodes)) {
                    if (d.hidden) positions[d.id] = { x: d.position.x + p.x - n.position.x, y: d.position.y + p.y - n.position.y };
                }
            }
        }
        const duration = animate === true ? ANIMATE_MS : typeof animate === 'number' ? animate : 0;
        moveNodes(positions, { duration, waypoints });

        if (frame !== false) {
            // The result's own extent: a layout need not start at the origin.
            const rects = visible.map((n) => {
                const p = result.positions[n.id] ?? n.position;
                const size = result.sizes?.[n.id] ?? rectOf(n);
                return { x: p.x, y: p.y, width: size.width, height: size.height };
            });
            const minX = Math.min(...rects.map((r) => r.x));
            const minY = Math.min(...rects.map((r) => r.y));
            const maxX = Math.max(...rects.map((r) => r.x + r.width));
            const maxY = Math.max(...rects.map((r) => r.y + r.height));
            fitBounds({ x: minX, y: minY, width: maxX - minX, height: maxY - minY }, undefined, undefined, duration);
        }
    }, [nodes, edges, layoutOptions, rectOf, onNodesChange, moveNodes, fitBounds]);

    // ── values ──────────────────────────────────────────────────────────────
    const internals = useMemo<CanvasInternals>(() => ({ store, viewportRef, screenToCanvas }), [store, viewportRef, screenToCanvas]);

    const value = useMemo<KGraphContextValue>(() => ({
        viewport, setViewport, screenToCanvasPosition: screenToCanvas, canvasToScreenPosition,
        fitView, zoomIn, zoomOut, zoomTo, organize, moveNodes,
        getNodeRect, getHandlePosition, getAllHandles,
        containerRef, nodes, edges,
    }), [viewport, screenToCanvas, canvasToScreenPosition, fitView, zoomIn, zoomOut, zoomTo, organize, moveNodes,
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
