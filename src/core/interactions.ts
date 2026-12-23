import React, { useMemo, useState } from 'react';
import type { KGraphCanvasProps, KGraphEdge, KGraphNode, KGraphViewport, NodeChange, XY } from '../types';
import type { Anchor } from '../geometry/anchors';
import { nodeBox } from '../geometry/node';
import { moveWaypoint, snapPoint } from '../geometry/waypoints';
import { withDescendants } from './hierarchy';
import type { CanvasInternals } from './KGraphProvider';
import type { Selection } from './selection';

/**
 * interactions — the canvas's pointer gestures as hooks. Each reads the
 * latest props from one `latestRef`, so the handlers they return are stable
 * and the memoised nodes and edges never re-render because of them.
 */
export interface CanvasState extends Pick<KGraphCanvasProps,
    'onNodesChange' | 'onEdgesChange' | 'onConnect' | 'isValidConnection' | 'onNodeClick' | 'onPaneClick'> {
    nodes: KGraphNode[];
    edges: KGraphEdge[];
    selectable: boolean;
    draggable: boolean;
    connectable: boolean;
    panOnDrag: boolean;
    /** Grid to snap to, or null. */
    grid: [number, number] | null;
}

type Latest = { readonly current: CanvasState };

/**
 * Shared by every gesture: set once a press has moved past the threshold,
 * cleared by the canvas on the next press. A click after a drag — on a node,
 * or on the pane where a drag happened to end — is not a click.
 */
export type Gesture = { current: boolean };

const DRAG_THRESHOLD = 3;

/** Window mousemove/mouseup until release. */
function track(onMove: (e: MouseEvent) => void, onUp: (e: MouseEvent) => void) {
    const up = (e: MouseEvent) => {
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', up);
        onUp(e);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', up);
}

const isModified = (e: React.MouseEvent) => e.shiftKey || e.metaKey || e.ctrlKey;

/** Focus inside these keeps its keys and its pointer: typing never deletes, selecting text never drags. */
export function isEditable(el: EventTarget | null): boolean {
    const t = el as HTMLElement | null;
    return !!t && (
        t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable
        || !!t.closest('[role="dialog"], [role="combobox"], [role="listbox"], [role="menu"]')
    );
}

/**
 * The pane is the canvas's own empty background — not a node, not an overlay
 * a host rendered as `children`. Edges count for panning, not for clicks.
 */
export function isPane(e: React.SyntheticEvent, includeEdges: boolean): boolean {
    const t = e.target as Element;
    if (t === e.currentTarget) return true;
    return includeEdges && !!t.closest('.kgraph-svg-layer') && !t.closest('.kgraph-waypoints');
}

// ============================================================================
// Nodes: select, drag (the whole selection), click
// ============================================================================

export function useNodeGestures(latestRef: Latest, internals: CanvasInternals, selection: Selection, gestureRef: Gesture) {
    return useMemo(() => ({
        onMouseDown: (e: React.MouseEvent, node: KGraphNode) => {
            const s = latestRef.current;
            const t = e.target as HTMLElement;
            if (t.closest('[data-handleid]') || isEditable(t)) return;

            // Right button: select what is about to get a context menu.
            if (e.button === 2) {
                if (s.selectable && !node.selected) selection.selectNode(node.id, false);
                return;
            }
            if (e.button !== 0) return;

            const additive = isModified(e);
            if (s.selectable && (additive || !node.selected)) selection.selectNode(node.id, additive);
            // A node that can't move lets the press through: dragging it pans.
            if (!s.draggable) return;
            e.stopPropagation();
            e.preventDefault();

            // Dragging a selected node moves the whole selection; children ride along with their parents.
            const group = withDescendants(node.selected && !additive ? s.nodes.filter((n) => n.selected) : [node], s.nodes);
            const start = { x: e.clientX, y: e.clientY };
            let last: NodeChange[] = [];

            track((ev) => {
                const sx = ev.clientX - start.x;
                const sy = ev.clientY - start.y;
                if (!gestureRef.current && Math.hypot(sx, sy) < DRAG_THRESHOLD) return;
                gestureRef.current = true;
                const zoom = internals.viewportRef.current.zoom;
                last = group.map((n) => ({
                    type: 'position',
                    id: n.id,
                    position: snapPoint({ x: n.position.x + sx / zoom, y: n.position.y + sy / zoom }, latestRef.current.grid),
                    dragging: true,
                }));
                latestRef.current.onNodesChange?.(last);
            }, () => {
                if (last.length) latestRef.current.onNodesChange?.(last.map((c) => ({ ...c, dragging: false })));
            });
        },

        onClick: (e: React.MouseEvent, node: KGraphNode) => {
            if (gestureRef.current) return;
            const s = latestRef.current;
            // A plain click inside a multi-selection narrows it to this node.
            if (s.selectable && !isModified(e) && s.nodes.some((n) => n.selected && n.id !== node.id)) {
                selection.selectNode(node.id, false);
            }
            s.onNodeClick?.(e, node);
        },
    }), [latestRef, internals, selection, gestureRef]);
}

// ============================================================================
// Connections: drag from a source handle, drop on a handle or a node
// ============================================================================

export interface ConnectionDrag {
    from: Anchor;
    to: XY;
}

export function useConnection(latestRef: Latest, internals: CanvasInternals, gestureRef: Gesture) {
    const [drag, setDrag] = useState<ConnectionDrag | null>(null);

    const startConnection = useMemo(() => (nodeId: string, handleId: string) => {
        const s = latestRef.current;
        if (!s.connectable) return;
        const node = s.nodes.find((n) => n.id === nodeId);
        const handle = node && nodeBox(node, internals.store.get(nodeId)).handles.find((h) => h.id === handleId);
        if (!handle) return;

        setDrag({ from: handle, to: { x: handle.x, y: handle.y } });
        track((ev) => {
            gestureRef.current = true;
            const to = internals.screenToCanvas(ev.clientX, ev.clientY);
            setDrag((d) => d && { ...d, to });
        }, (ev) => {
            setDrag(null);
            const target = dropTarget(ev, nodeId, latestRef.current.nodes, internals);
            if (!target) return;
            const connection = { source: nodeId, sourceHandle: handleId, target: target.nodeId, targetHandle: target.handleId };
            const st = latestRef.current;
            if (st.isValidConnection?.(connection) === false) return;
            st.onConnect?.(connection);
        });
    }, [latestRef, internals, gestureRef]);

    return { drag, startConnection };
}

/**
 * Where a connection lands: a target handle as-is; a source handle or the
 * node body resolves to the node's nearest target handle (none: undefined,
 * which `auto` / `floating` anchors handle fine).
 */
function dropTarget(ev: MouseEvent, sourceId: string, nodes: KGraphNode[], internals: CanvasInternals) {
    const el = document.elementFromPoint(ev.clientX, ev.clientY) as HTMLElement | null;
    const nodeId = el?.closest('[data-kgraph-node]')?.getAttribute('data-kgraph-node');
    if (!el || !nodeId || nodeId === sourceId) return null;

    const handleEl = el.closest<HTMLElement>('[data-handleid]');
    if (handleEl?.dataset.handletype === 'target') return { nodeId, handleId: handleEl.dataset.handleid };

    const node = nodes.find((n) => n.id === nodeId);
    if (!node) return null;
    const handles = nodeBox(node, internals.store.get(nodeId)).handles;
    const at = handles.find((h) => h.id === handleEl?.dataset.handleid) ?? internals.screenToCanvas(ev.clientX, ev.clientY);
    let best: string | undefined;
    let bestDistance = Infinity;
    for (const h of handles) {
        if (h.type !== 'target') continue;
        const d = Math.hypot(h.x - at.x, h.y - at.y);
        if (d < bestDistance) {
            bestDistance = d;
            best = h.id;
        }
    }
    return { nodeId, handleId: best };
}

// ============================================================================
// Waypoints: drag a pivot of a selected edge
// ============================================================================

export function useWaypointDrag(latestRef: Latest, internals: CanvasInternals, gestureRef: Gesture) {
    return useMemo(() => (e: React.MouseEvent, edge: KGraphEdge, index: number) => {
        if (e.button !== 0 || !edge.waypoints) return;
        e.stopPropagation();
        e.preventDefault();
        const waypoints = edge.waypoints;
        let last: XY[] | null = null;
        track((ev) => {
            gestureRef.current = true;
            const p = snapPoint(internals.screenToCanvas(ev.clientX, ev.clientY), latestRef.current.grid);
            last = moveWaypoint(waypoints, index, p);
            latestRef.current.onEdgesChange?.([{ type: 'update', id: edge.id, patch: { waypoints: last }, dragging: true }]);
        }, () => {
            // The end of the drag, so a history can close the gesture.
            if (last) latestRef.current.onEdgesChange?.([{ type: 'update', id: edge.id, patch: { waypoints: last }, dragging: false }]);
        });
    }, [latestRef, internals, gestureRef]);
}

// ============================================================================
// Pane: pan by dragging, click to clear the selection
// ============================================================================

export function usePaneGestures(
    latestRef: Latest,
    internals: CanvasInternals,
    selection: Selection,
    gestureRef: Gesture,
    setViewport: React.Dispatch<React.SetStateAction<KGraphViewport>>,
) {
    return useMemo(() => ({
        onMouseDown: (e: React.MouseEvent) => {
            // Draggable nodes stop the press themselves; a fixed node pans like the pane.
            const onFixedNode = !latestRef.current.draggable && !!(e.target as Element).closest('.kgraph-node-wrapper');
            if (e.button !== 0 || !(isPane(e, true) || onFixedNode)) return;
            const start = { x: e.clientX, y: e.clientY };
            const origin = internals.viewportRef.current;
            track((ev) => {
                const dx = ev.clientX - start.x;
                const dy = ev.clientY - start.y;
                if (!gestureRef.current && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
                gestureRef.current = true;
                if (latestRef.current.panOnDrag) setViewport((v) => ({ ...v, x: origin.x + dx, y: origin.y + dy }));
            }, () => {});
        },

        onClick: (e: React.MouseEvent) => {
            if (gestureRef.current || !isPane(e, false)) return;
            selection.clear();
            latestRef.current.onPaneClick?.(e);
        },
    }), [latestRef, internals, selection, gestureRef, setViewport]);
}
