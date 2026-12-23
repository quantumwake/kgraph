import React, { useCallback, useMemo, useRef, useState } from 'react';
import type { KGraphConnection, KGraphNode, LayoutDirection, NodeChange, XY } from '../types';
import { center, nodeBox, type HandleGeometry } from '../geometry/node';
import { withDescendants } from './hierarchy';
import type { CanvasInternals } from './KGraphProvider';
import type { Selection } from './selection';
import type { CanvasState } from './interactions';

/**
 * keyboard — the canvas without a pointer (WCAG 2.1.1).
 *
 * - One Tab stop: the active node (roving tabindex). Arrow keys move the
 *   focus through the nodes in reading order, Home / End to the ends.
 * - Enter / Space select the focused node (with Shift, Ctrl or ⌘: toggle).
 * - Shift + arrow moves it by one grid step (one change, dragging: false).
 * - C starts a connection: arrows choose the target, Enter connects, Escape stops.
 *
 * Focus moves only when the user moves it, or when the focused node is
 * removed (then to the canvas).
 */

export interface KeyboardState extends CanvasState {
    keyboardNavigation: boolean;
    /** The step of a Shift + arrow move (`snapGrid`). */
    gridStep: [number, number];
    direction?: LayoutDirection;
    connectionRefusalReason?: (connection: KGraphConnection) => string | null | undefined;
    nodeLabel?: (node: KGraphNode) => string;
}

type Latest = { readonly current: KeyboardState };

/**
 * The keyboard order of the nodes: top to bottom, then left to right (for a
 * left–right layout, left to right, then top to bottom). Ties go by id, so the
 * order does not change while nothing moves.
 */
export function readingOrder(nodes: KGraphNode[], direction: LayoutDirection = 'TB'): KGraphNode[] {
    const columns = direction === 'LR' || direction === 'RL';
    return nodes.filter((n) => !n.hidden).sort((a, b) => {
        const [pa, pb] = columns ? [a.position.x, b.position.x] : [a.position.y, b.position.y];
        const [qa, qb] = columns ? [a.position.y, b.position.y] : [a.position.x, b.position.x];
        return pa - pb || qa - qb || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
    });
}

/** The first node of `readingOrder`, without sorting them all. */
function firstInOrder(nodes: KGraphNode[], direction: LayoutDirection = 'TB'): string | null {
    let best: KGraphNode | null = null;
    for (const n of nodes) {
        if (n.hidden) continue;
        if (!best || readingOrder([best, n], direction)[0] === n) best = n;
    }
    return best?.id ?? null;
}

const MOVE_KEYS: Record<string, XY> = { ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 }, ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 } };

/** The step through the order for a key, or null. */
function stepOf(key: string): 'next' | 'previous' | 'first' | 'last' | null {
    switch (key) {
        case 'ArrowRight':
        case 'ArrowDown': return 'next';
        case 'ArrowLeft':
        case 'ArrowUp': return 'previous';
        case 'Home': return 'first';
        case 'End': return 'last';
        default: return null;
    }
}

function step(order: KGraphNode[], from: string | null, how: 'next' | 'previous' | 'first' | 'last'): KGraphNode | undefined {
    if (!order.length) return undefined;
    if (how === 'first') return order[0];
    if (how === 'last') return order[order.length - 1];
    const i = from ? order.findIndex((n) => n.id === from) : -1;
    if (i < 0) return order[0];
    // No wrap: the ends stay put, as in a grid.
    return order[Math.min(Math.max(i + (how === 'next' ? 1 : -1), 0), order.length - 1)];
}

function nearest(handles: HandleGeometry[], to: XY): HandleGeometry | undefined {
    let best: HandleGeometry | undefined;
    let bestDistance = Infinity;
    for (const h of handles) {
        const d = Math.hypot(h.x - to.x, h.y - to.y);
        if (d < bestDistance) {
            bestDistance = d;
            best = h;
        }
    }
    return best;
}

export interface KeyboardConnect {
    source: string;
    target: string | null;
    /** The connection to the target, when there is one to make. */
    connection: KGraphConnection | null;
    /** Why the target is refused. */
    refusal: string | null;
    /** Where the preview line starts and ends (canvas coordinates). */
    from?: HandleGeometry;
    to?: XY;
}

export function useKeyboard(
    latestRef: Latest,
    internals: CanvasInternals,
    selection: Selection,
    containerRef: React.RefObject<HTMLDivElement | null>,
) {
    const [activeId, setActiveId] = useState<string | null>(null);
    const [focusedId, setFocusedId] = useState<string | null>(null);
    const [connect, setConnect] = useState<KeyboardConnect | null>(null);
    const [announcement, setAnnouncement] = useState('');
    const focusedRef = useRef<string | null>(null);
    // A focus that a pointer press gives draws no ring (as :focus-visible).
    const pointerRef = useRef(false);

    const labelOf = useCallback((node: KGraphNode): string => {
        const s = latestRef.current;
        const custom = s.nodeLabel?.(node);
        if (custom) return custom;
        if (node.ariaLabel) return node.ariaLabel;
        if (typeof node.data?.label === 'string' && node.data.label) return node.data.label;
        const el = elementOf(containerRef.current, node.id);
        const named = el?.querySelector('[aria-label]')?.getAttribute('aria-label');
        return named || el?.textContent?.trim() || node.id;
    }, [latestRef, containerRef]);

    const focusNode = useCallback((id: string) => {
        setActiveId(id);
        elementOf(containerRef.current, id)?.focus({ preventScroll: false });
    }, [containerRef]);

    /** The connection from `source` to `target`, or why there is none. */
    const plan = useCallback((sourceId: string, targetId: string): Pick<KeyboardConnect, 'connection' | 'refusal' | 'from' | 'to'> => {
        const s = latestRef.current;
        const source = s.nodes.find((n) => n.id === sourceId);
        const target = s.nodes.find((n) => n.id === targetId);
        if (!source || !target) return { connection: null, refusal: 'That node is gone.' };
        const sb = nodeBox(source, internals.store.get(source.id));
        const tb = nodeBox(target, internals.store.get(target.id));
        const tCenter = center(tb);
        const outs = sb.handles.filter((h) => h.type === 'source');
        const from = outs.length ? nearest(outs, tCenter) : undefined;
        const ins = tb.handles.filter((h) => h.type === 'target');
        if (tb.handles.length && !ins.length) return { connection: null, refusal: `${labelOf(target)} has no input.`, from, to: tCenter };
        const into = nearest(ins, from ?? center(sb));
        const connection: KGraphConnection = { source: source.id, sourceHandle: from?.id, target: target.id, targetHandle: into?.id };
        const to = into ? { x: into.x, y: into.y } : tCenter;
        if (s.isValidConnection?.(connection) === false) {
            const why = s.connectionRefusalReason?.(connection) || 'The graph does not allow this connection.';
            return { connection: null, refusal: why, from, to };
        }
        return { connection, refusal: null, from, to };
    }, [latestRef, internals, labelOf]);

    const stopConnect = useCallback((message?: string) => {
        setConnect(null);
        if (message) setAnnouncement(message);
    }, []);

    const startConnect = useCallback((sourceId: string) => {
        const s = latestRef.current;
        const source = s.nodes.find((n) => n.id === sourceId);
        if (!source || !s.connectable || !s.onConnect) return;
        const box = nodeBox(source, internals.store.get(source.id));
        if (box.handles.length && !box.handles.some((h) => h.type === 'source')) {
            setAnnouncement(`${labelOf(source)} has no output.`);
            return;
        }
        setConnect({ source: sourceId, target: null, connection: null, refusal: null });
        setAnnouncement(`Connecting from ${labelOf(source)}. Arrow keys choose the target, Enter connects, Escape stops.`);
    }, [latestRef, internals, labelOf]);

    /** Handle a key; true when it was the keyboard's. */
    const onKeyDown = useCallback((e: React.KeyboardEvent): boolean => {
        const s = latestRef.current;
        if (!s.keyboardNavigation) return false;
        const t = e.target as HTMLElement;
        const container = containerRef.current;
        const nodeId = t.getAttribute?.('data-kgraph-node') ?? null;
        const onContainer = t === container;
        const mod = e.metaKey || e.ctrlKey || e.altKey;

        // ── connect mode ──────────────────────────────────────────────────
        if (connect) {
            if (e.key === 'Escape') {
                e.preventDefault();
                stopConnect('Connecting stopped.');
                return true;
            }
            const how = stepOf(e.key);
            if (how && !mod && !e.shiftKey) {
                e.preventDefault();
                const order = readingOrder(s.nodes, s.direction).filter((n) => n.id !== connect.source);
                const next = step(order, connect.target, how);
                if (!next) {
                    setAnnouncement('There is no other node.');
                    return true;
                }
                const p = plan(connect.source, next.id);
                setConnect({ ...connect, target: next.id, ...p });
                setAnnouncement(p.refusal ? `Target ${labelOf(next)}. Cannot connect: ${p.refusal}` : `Target ${labelOf(next)}. Press Enter to connect.`);
                return true;
            }
            if (e.key === 'Enter') {
                e.preventDefault();
                if (!connect.target) {
                    setAnnouncement('Choose a target with the arrow keys first.');
                    return true;
                }
                const p = plan(connect.source, connect.target);
                if (!p.connection) {
                    setAnnouncement(`Cannot connect: ${p.refusal}`);
                    return true;
                }
                const sourceNode = s.nodes.find((n) => n.id === connect.source)!;
                const targetNode = s.nodes.find((n) => n.id === connect.target)!;
                s.onConnect?.(p.connection);
                stopConnect(`Connected ${labelOf(sourceNode)} to ${labelOf(targetNode)}.`);
                return true;
            }
            // Any other key ends nothing; it is simply not ours.
            return e.key === ' ' || e.key.toLowerCase() === 'c';
        }

        // ── the canvas itself has focus: arrows go to the nodes ───────────
        if (onContainer && !mod && !e.shiftKey && stepOf(e.key)) {
            const order = readingOrder(s.nodes, s.direction);
            const active = activeId && order.some((n) => n.id === activeId) ? activeId : null;
            const target = active ? order.find((n) => n.id === active) : step(order, null, stepOf(e.key)!);
            if (!target) return false;
            e.preventDefault();
            focusNode(target.id);
            return true;
        }

        if (!nodeId) return false;
        const node = s.nodes.find((n) => n.id === nodeId);
        if (!node) return false;

        // ── move: Shift + arrow ──────────────────────────────────────────
        if (e.shiftKey && !mod && MOVE_KEYS[e.key]) {
            e.preventDefault();
            if (!s.draggable || !s.onNodesChange) return true;
            const d = MOVE_KEYS[e.key];
            const [gx, gy] = s.gridStep;
            const group = withDescendants([node], s.nodes);
            const changes: NodeChange[] = group.map((n) => ({
                type: 'position', id: n.id, position: { x: n.position.x + d.x * gx, y: n.position.y + d.y * gy }, dragging: false,
            }));
            s.onNodesChange(changes);
            return true;
        }

        // ── focus: arrows, Home, End ─────────────────────────────────────
        const how = stepOf(e.key);
        if (how && !mod && !e.shiftKey) {
            e.preventDefault();
            const next = step(readingOrder(s.nodes, s.direction), nodeId, how);
            if (next) focusNode(next.id);
            return true;
        }

        // ── select: Enter, Space ─────────────────────────────────────────
        if ((e.key === 'Enter' || e.key === ' ') && !e.altKey) {
            e.preventDefault();
            if (s.selectable) selection.selectNode(node.id, e.shiftKey || e.metaKey || e.ctrlKey);
            return true;
        }

        // ── connect: C ───────────────────────────────────────────────────
        if (e.key.toLowerCase() === 'c' && !mod && !e.shiftKey) {
            e.preventDefault();
            startConnect(node.id);
            return true;
        }
        return false;
    }, [latestRef, containerRef, connect, activeId, plan, labelOf, focusNode, stopConnect, startConnect, selection]);

    const onNodeFocus = useCallback((id: string) => {
        focusedRef.current = id;
        setFocusedId(pointerRef.current ? null : id);
        setActiveId(id);
    }, []);

    /** A pointer press in the canvas: the node under it becomes the tab stop, and its focus draws no ring. */
    const onPointerDown = useCallback((id: string | null) => {
        pointerRef.current = true;
        setTimeout(() => {
            pointerRef.current = false;
        }, 0);
        if (id) setActiveId(id);
    }, []);

    const onNodeBlur = useCallback((id: string) => {
        setFocusedId((f) => (f === id ? null : f));
        // A removed node may report a blur before the canvas sees it gone: forget it a moment later.
        queueMicrotask(() => {
            if (focusedRef.current === id && document.activeElement !== elementOf(containerRef.current, id)) focusedRef.current = null;
        });
    }, [containerRef]);

    /** After a graph change: the focused node went away → focus the canvas. A connect whose ends went away stops. */
    const afterGraphChange = useCallback((nodes: KGraphNode[]) => {
        const visible = new Set(nodes.filter((n) => !n.hidden).map((n) => n.id));
        const f = focusedRef.current;
        if (f && !visible.has(f)) {
            focusedRef.current = null;
            setFocusedId(null);
            const active = document.activeElement;
            if (!active || active === document.body || containerRef.current?.contains(active)) containerRef.current?.focus({ preventScroll: true });
        }
        if (connect && (!visible.has(connect.source) || (connect.target && !visible.has(connect.target)))) {
            stopConnect('Connecting stopped: the node is gone.');
        }
    }, [containerRef, connect, stopConnect]);

    /** The focus left the canvas: a connect stops. */
    const onContainerBlur = useCallback((e: React.FocusEvent) => {
        if (connect && !containerRef.current?.contains(e.relatedTarget as Node | null)) stopConnect('Connecting stopped.');
    }, [connect, containerRef, stopConnect]);

    /** The node in the tab order: the last focused one that is still there, else the first in reading order. */
    const tabStop = useCallback((nodes: KGraphNode[], direction?: LayoutDirection) => {
        if (activeId && nodes.some((n) => n.id === activeId && !n.hidden)) return activeId;
        return firstInOrder(nodes, direction);
    }, [activeId]);

    return useMemo(() => ({
        onKeyDown, onNodeFocus, onNodeBlur, onPointerDown, afterGraphChange, onContainerBlur, tabStop,
        focusedId, connect, announcement,
    }), [onKeyDown, onNodeFocus, onNodeBlur, onPointerDown, afterGraphChange, onContainerBlur, tabStop, focusedId, connect, announcement]);
}

/** The wrapper of a node inside a canvas (no selector string: ids are free-form). */
export function elementOf(container: HTMLElement | null, id: string): HTMLElement | null {
    if (!container) return null;
    for (const el of container.querySelectorAll<HTMLElement>('[data-kgraph-node]')) {
        if (el.getAttribute('data-kgraph-node') === id) return el;
    }
    return null;
}
