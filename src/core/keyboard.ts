import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { HandleType, KGraphConnection, KGraphNode, LayoutDirection, NodeChange, XY } from '../types';
import { center, nodeBox, type HandleGeometry } from '../geometry/node';
import { withDescendants } from './hierarchy';
import type { CanvasInternals } from './KGraphProvider';
import type { Selection } from './selection';
import type { CanvasState } from './interactions';

/**
 * keyboard — the canvas without a pointer (WCAG 2.1.1).
 *
 * - One Tab stop: the active node (roving tabindex). The controls inside the
 *   nodes are out of the tab order; F2 (or Enter) goes into the active
 *   node's controls, Escape comes back to the node.
 * - Arrow keys move the focus through the nodes in reading order, Home / End
 *   to the ends.
 * - Space selects the focused node (with Shift, Ctrl or ⌘: toggle); Enter
 *   selects a node that has no controls.
 * - Shift + arrow moves it (or the selection it is in) by one grid step.
 * - C starts a connection: arrows choose the target, O / I the output and
 *   input, Enter connects, Escape stops.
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
 * order does not change while nothing moves. Hidden nodes are left out.
 */
export function readingOrder(nodes: KGraphNode[], direction: LayoutDirection = 'TB'): KGraphNode[] {
    const columns = direction === 'LR' || direction === 'RL';
    return nodes.filter((n) => !n.hidden).sort((a, b) => {
        const [pa, pb] = columns ? [a.position.x, b.position.x] : [a.position.y, b.position.y];
        const [qa, qb] = columns ? [a.position.y, b.position.y] : [a.position.x, b.position.x];
        return pa - pb || qa - qb || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
    });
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

/**
 * A letter key: by the character for a Latin layout, else by the physical key
 * (`KeyC` on a Cyrillic, Greek, … layout).
 */
function isLetter(e: React.KeyboardEvent, letter: string): boolean {
    if (/^[a-z]$/i.test(e.key)) return e.key.toLowerCase() === letter;
    return e.code === `Key${letter.toUpperCase()}`;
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

// ── controls inside nodes ────────────────────────────────────────────────────

const FOCUSABLE = [
    'a[href]', 'area[href]', 'button', 'input:not([type="hidden"])', 'select', 'textarea', 'iframe', 'summary',
    'audio[controls]', 'video[controls]', '[contenteditable]:not([contenteditable="false"])', '[tabindex]',
].join(',');

/** Where a control's own `tabindex` is kept while the canvas holds it at -1 ('' = it had none). */
const KEPT = 'data-kgraph-tabindex';

/** The controls of a node wrapper that would be in the tab order, in DOM order (held ones too). */
function controlsOf(wrapper: HTMLElement): HTMLElement[] {
    return [...wrapper.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) =>
        !(el as HTMLButtonElement).disabled && (el.hasAttribute(KEPT) || el.tabIndex >= 0));
}

function hold(el: HTMLElement) {
    const now = el.getAttribute('tabindex');
    if (now === '-1' && el.hasAttribute(KEPT)) return;
    el.setAttribute(KEPT, now ?? '');
    el.setAttribute('tabindex', '-1');
}

function release(el: HTMLElement) {
    if (!el.hasAttribute(KEPT)) return;
    const was = el.getAttribute(KEPT);
    el.removeAttribute(KEPT);
    if (was) el.setAttribute('tabindex', was);
    else el.removeAttribute('tabindex');
}

/** The wrapper of a node inside a canvas (no selector string: ids are free-form). */
export function elementOf(container: HTMLElement | null, id: string): HTMLElement | null {
    if (!container) return null;
    for (const el of container.querySelectorAll<HTMLElement>('[data-kgraph-node]')) {
        if (el.getAttribute('data-kgraph-node') === id) return el;
    }
    return null;
}

/** The node wrapper an element is in (not the wrapper itself), inside `container`. */
function wrapperAround(container: HTMLElement | null, el: Element | null): HTMLElement | null {
    const w = el?.parentElement?.closest<HTMLElement>('[data-kgraph-node]') ?? null;
    return w && container?.contains(w) ? w : null;
}

/** A handle's name for messages: its `label`, else its id. */
function handleName(container: HTMLElement | null, nodeId: string, handle: { id: string; type: HandleType }): string {
    const w = elementOf(container, nodeId);
    for (const el of w?.querySelectorAll<HTMLElement>('[data-handleid]') ?? []) {
        if (el.dataset.handleid === handle.id && el.dataset.handletype === handle.type) return el.dataset.handlelabel || handle.id;
    }
    return handle.id;
}

export interface KeyboardConnect {
    source: string;
    /** The chosen output of the source (O changes it). */
    sourceHandle?: string;
    target: string | null;
    /** The input chosen with I; undefined: the input nearest the output. */
    targetHandle?: string;
    /** The connection to the target, when there is one to make. */
    connection: KGraphConnection | null;
    /** Why the target is refused. */
    refusal: string | null;
    /** Where the preview line starts and ends (canvas coordinates). */
    from?: HandleGeometry;
    to?: XY;
}

type Plan = Pick<KeyboardConnect, 'connection' | 'refusal' | 'from' | 'to'> & { ins: HandleGeometry[]; into?: HandleGeometry };

export function useKeyboard(
    latestRef: Latest,
    internals: CanvasInternals,
    selection: Selection,
    containerRef: React.RefObject<HTMLDivElement | null>,
    navOn: boolean,
) {
    const [activeId, setActiveId] = useState<string | null>(null);
    const [focusedId, setFocusedId] = useState<string | null>(null);
    const [connect, setConnect] = useState<KeyboardConnect | null>(null);
    const [announcement, setAnnouncement] = useState('');
    // The node that has the focus (its wrapper or a control in it).
    const focusedRef = useRef<string | null>(null);
    // The node whose controls are in the tab order (F2, Enter, or a control focused in it).
    const openRef = useRef<string | null>(null);
    // A focus that a pointer press gives draws no ring (as :focus-visible).
    const pointerRef = useRef(false);
    const navRef = useRef(navOn);

    // ── controls: out of the tab order except in the open node ────────────
    const syncControls = useCallback(() => {
        const root = containerRef.current;
        if (!root) return;
        const on = navRef.current;
        for (const w of root.querySelectorAll<HTMLElement>('[data-kgraph-node]')) {
            const open = !on || w.getAttribute('data-kgraph-node') === openRef.current;
            for (const el of controlsOf(w)) {
                if (open) release(el);
                else hold(el);
            }
        }
    }, [containerRef]);

    useEffect(() => {
        navRef.current = navOn;
        const root = containerRef.current;
        if (!root) return;
        syncControls();
        if (!navOn || typeof MutationObserver === 'undefined') return;
        // New nodes, a control that appears (an editor), a component that sets its tabindex again.
        const observer = new MutationObserver(syncControls);
        observer.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ['tabindex', 'disabled', 'href', 'contenteditable'] });
        return () => observer.disconnect();
    }, [navOn, syncControls, containerRef]);

    const setOpen = useCallback((id: string | null) => {
        if (openRef.current === id) return;
        openRef.current = id;
        syncControls();
    }, [syncControls]);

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

    /** Into a node's controls: they join the tab order and the first one gets the focus. */
    const openControls = useCallback((node: KGraphNode): boolean => {
        const w = elementOf(containerRef.current, node.id);
        const list = w ? controlsOf(w) : [];
        if (!list.length) return false;
        setOpen(node.id);
        list[0].focus();
        return true;
    }, [containerRef, setOpen]);

    const outputsOf = useCallback((node: KGraphNode) =>
        nodeBox(node, internals.store.get(node.id)).handles.filter((h) => h.type === 'source'), [internals]);

    /** The connection from the chosen output of `source` to `target`, or why there is none. */
    const plan = useCallback((c: Pick<KeyboardConnect, 'source' | 'sourceHandle' | 'targetHandle'>, targetId: string): Plan => {
        const s = latestRef.current;
        const source = s.nodes.find((n) => n.id === c.source);
        const target = s.nodes.find((n) => n.id === targetId);
        if (!source || !target) return { connection: null, refusal: 'That node is gone.', ins: [] };
        const outs = outputsOf(source);
        const from = outs.find((h) => h.id === c.sourceHandle) ?? outs[0];
        const tb = nodeBox(target, internals.store.get(target.id));
        const tCenter = center(tb);
        const ins = tb.handles.filter((h) => h.type === 'target');
        if (!from) return { connection: null, refusal: `${labelOf(source)} has no output.`, ins };
        if (tb.handles.length && !ins.length) return { connection: null, refusal: `${labelOf(target)} has no input.`, from, to: tCenter, ins };
        const into = ins.find((h) => h.id === c.targetHandle) ?? nearest(ins, from);
        const connection: KGraphConnection = { source: source.id, sourceHandle: from.id, target: target.id, targetHandle: into?.id };
        const to = into ? { x: into.x, y: into.y } : tCenter;
        if (s.isValidConnection?.(connection) === false) {
            const why = s.connectionRefusalReason?.(connection) || 'The graph does not allow this connection.';
            return { connection: null, refusal: why, from, to, ins, into };
        }
        return { connection, refusal: null, from, to, ins, into };
    }, [latestRef, internals, labelOf, outputsOf]);

    /** "Target B, input x (2 of 3; I for the next). Press Enter to connect." */
    const targetMessage = useCallback((target: KGraphNode, p: Plan): string => {
        const many = p.ins.length > 1 && p.into;
        const input = many ? `, input ${handleName(containerRef.current, target.id, p.into!)} (${p.ins.indexOf(p.into!) + 1} of ${p.ins.length}; I for the next)` : '';
        return `Target ${labelOf(target)}${input}. ${p.refusal ? `Cannot connect: ${p.refusal}` : 'Press Enter to connect.'}`;
    }, [containerRef, labelOf]);

    const stopConnect = useCallback((message?: string) => {
        setConnect(null);
        if (message) setAnnouncement(message);
    }, []);

    const startConnect = useCallback((sourceId: string) => {
        const s = latestRef.current;
        const source = s.nodes.find((n) => n.id === sourceId);
        if (!source || !s.connectable || !s.onConnect) return;
        // As with the pointer: a connection starts at an output.
        const outs = outputsOf(source);
        if (!outs.length) {
            setAnnouncement(`${labelOf(source)} has no output.`);
            return;
        }
        setConnect({ source: sourceId, sourceHandle: outs[0].id, target: null, connection: null, refusal: null });
        const output = outs.length > 1 ? `, output ${handleName(containerRef.current, sourceId, outs[0])} (1 of ${outs.length}; O for the next)` : '';
        setAnnouncement(`Connecting from ${labelOf(source)}${output}. Arrow keys choose the target, Enter connects, Escape stops.`);
    }, [latestRef, labelOf, outputsOf, containerRef]);

    /** Handle a key; true when it was the keyboard's. */
    const onKeyDown = useCallback((e: React.KeyboardEvent): boolean => {
        const s = latestRef.current;
        if (!s.keyboardNavigation) return false;
        const t = e.target as HTMLElement;
        const container = containerRef.current;
        const nodeId = t.getAttribute?.('data-kgraph-node') ?? null;
        const onContainer = t === container;
        const mod = e.metaKey || e.ctrlKey || e.altKey;

        // ── a control inside a node: Escape goes back to the node ─────────
        if (!nodeId && !onContainer) {
            const w = wrapperAround(container, t);
            if (!w) return false;
            const popup = t.closest('[role="dialog"],[role="menu"],[role="listbox"],[role="combobox"]') || t.getAttribute('aria-expanded') === 'true';
            if (e.key === 'Escape' && !mod && !e.shiftKey && !e.defaultPrevented && !popup) {
                e.preventDefault();
                const id = w.getAttribute('data-kgraph-node')!;
                setOpen(null);
                focusNode(id);
                return true;
            }
            // Every other key is the control's (Enter presses a button).
            return false;
        }

        // ── connect mode: keys on the node only ──────────────────────────
        if (connect) {
            if (!nodeId) return false;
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
                // A new target: its input is again the one nearest the output.
                const c = { ...connect, target: next.id, targetHandle: undefined };
                const p = plan(c, next.id);
                setConnect({ ...c, connection: p.connection, refusal: p.refusal, from: p.from, to: p.to });
                setAnnouncement(targetMessage(next, p));
                return true;
            }
            if (!mod && (isLetter(e, 'o') || isLetter(e, 'i'))) {
                e.preventDefault();
                const output = isLetter(e, 'o');
                const back = e.shiftKey ? -1 : 1;
                const source = s.nodes.find((n) => n.id === connect.source)!;
                const target = connect.target ? s.nodes.find((n) => n.id === connect.target) : undefined;
                if (output) {
                    const outs = outputsOf(source);
                    if (outs.length < 2) {
                        setAnnouncement(`${labelOf(source)} has one output.`);
                        return true;
                    }
                    const i = Math.max(outs.findIndex((h) => h.id === connect.sourceHandle), 0);
                    const out = outs[(i + back + outs.length) % outs.length];
                    const c = { ...connect, sourceHandle: out.id };
                    const said = `Output ${handleName(container, source.id, out)} (${outs.indexOf(out) + 1} of ${outs.length}).`;
                    if (!target) {
                        setConnect(c);
                        setAnnouncement(said);
                        return true;
                    }
                    const p = plan(c, target.id);
                    setConnect({ ...c, connection: p.connection, refusal: p.refusal, from: p.from, to: p.to });
                    setAnnouncement(`${said} ${targetMessage(target, p)}`);
                    return true;
                }
                if (!target) {
                    setAnnouncement('Choose a target with the arrow keys first.');
                    return true;
                }
                const { ins, into: current } = plan(connect, target.id);
                if (ins.length < 2) {
                    setAnnouncement(`${labelOf(target)} has ${ins.length ? 'one input' : 'no input'}.`);
                    return true;
                }
                const i = Math.max(current ? ins.indexOf(current) : 0, 0);
                const c = { ...connect, targetHandle: ins[(i + back + ins.length) % ins.length].id };
                const p = plan(c, target.id);
                setConnect({ ...c, connection: p.connection, refusal: p.refusal, from: p.from, to: p.to });
                setAnnouncement(targetMessage(target, p));
                return true;
            }
            if (e.key === 'Enter') {
                e.preventDefault();
                if (!connect.target) {
                    setAnnouncement('Choose a target with the arrow keys first.');
                    return true;
                }
                const p = plan(connect, connect.target);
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
            // Space and C do nothing while connecting; other keys are not ours.
            return e.key === ' ' || isLetter(e, 'c');
        }

        // ── the canvas itself has focus: arrows go to the nodes ───────────
        if (onContainer) {
            if (mod || e.shiftKey || !stepOf(e.key)) return false;
            const order = readingOrder(s.nodes, s.direction);
            const active = activeId && order.some((n) => n.id === activeId) ? activeId : null;
            const target = active ? order.find((n) => n.id === active) : step(order, null, stepOf(e.key)!);
            if (!target) return false;
            e.preventDefault();
            focusNode(target.id);
            return true;
        }

        const node = s.nodes.find((n) => n.id === nodeId);
        if (!node) return false;

        // ── move: Shift + arrow (the selection, when the node is in it) ──
        if (e.shiftKey && !mod && MOVE_KEYS[e.key]) {
            e.preventDefault();
            if (!s.draggable || !s.onNodesChange) return true;
            const d = MOVE_KEYS[e.key];
            const [gx, gy] = s.gridStep;
            const group = withDescendants(node.selected ? s.nodes.filter((n) => n.selected) : [node], s.nodes);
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

        // ── into the node's controls: F2, or Enter ───────────────────────
        if ((e.key === 'F2' || (e.key === 'Enter' && !e.shiftKey)) && !mod) {
            e.preventDefault();
            if (openControls(node)) return true;
            if (e.key === 'F2') {
                setAnnouncement(`${labelOf(node)} has no controls.`);
                return true;
            }
            // Enter on a node with no controls selects it.
        }

        // ── select: Space, Enter ─────────────────────────────────────────
        if ((e.key === 'Enter' || e.key === ' ') && !e.altKey) {
            e.preventDefault();
            if (s.selectable) selection.selectNode(node.id, e.shiftKey || e.metaKey || e.ctrlKey);
            return true;
        }

        // ── connect: C ───────────────────────────────────────────────────
        if (isLetter(e, 'c') && !mod && !e.shiftKey) {
            e.preventDefault();
            startConnect(node.id);
            return true;
        }
        return false;
    }, [latestRef, containerRef, connect, activeId, plan, targetMessage, labelOf, focusNode, stopConnect, startConnect, selection, openControls, outputsOf, setOpen]);

    /** The focus went away from `id`: forget it, unless it went into the same node — or the node is gone (`afterGraphChange` sees to that). */
    const forgetLater = useCallback((id: string) => {
        queueMicrotask(() => {
            if (focusedRef.current !== id) return;
            const w = elementOf(containerRef.current, id);
            if (w && !w.contains(document.activeElement)) focusedRef.current = null;
        });
    }, [containerRef]);

    const onNodeFocus = useCallback((id: string) => {
        focusedRef.current = id;
        setFocusedId(pointerRef.current ? null : id);
        setActiveId(id);
    }, []);

    const onNodeBlur = useCallback((id: string) => {
        setFocusedId((f) => (f === id ? null : f));
        forgetLater(id);
    }, [forgetLater]);

    /** A focus anywhere in the canvas: a control in a node opens that node (its controls join the tab order). */
    const onFocusIn = useCallback((e: React.FocusEvent) => {
        const w = wrapperAround(containerRef.current, e.target as Element);
        if (!w) return;
        const id = w.getAttribute('data-kgraph-node')!;
        focusedRef.current = id;
        setActiveId(id);
        setOpen(id);
    }, [containerRef, setOpen]);

    /** The focus left a node's controls (or the canvas): close it; a connect stops when the focus leaves the canvas. */
    const onFocusOut = useCallback((e: React.FocusEvent) => {
        const next = e.relatedTarget as Element | null;
        const open = openRef.current;
        if (open) {
            const w = elementOf(containerRef.current, open);
            if (!(next && w && next !== w && w.contains(next))) setOpen(null);
        }
        const from = wrapperAround(containerRef.current, e.target as Element);
        if (from) forgetLater(from.getAttribute('data-kgraph-node')!);
        if (connect && !containerRef.current?.contains(next)) stopConnect('Connecting stopped.');
    }, [containerRef, connect, stopConnect, setOpen, forgetLater]);

    /** A pointer press in the canvas: the node under it becomes the tab stop, and its focus draws no ring. */
    const onPointerDown = useCallback((id: string | null) => {
        pointerRef.current = true;
        setTimeout(() => {
            pointerRef.current = false;
        }, 0);
        if (id) setActiveId(id);
    }, []);

    /** After a graph change: the focused node went away → focus the canvas. A connect whose ends went away stops. */
    const afterGraphChange = useCallback((nodes: KGraphNode[]) => {
        const visible = new Set(nodes.filter((n) => !n.hidden).map((n) => n.id));
        const f = focusedRef.current;
        if (f && !visible.has(f)) {
            focusedRef.current = null;
            if (openRef.current === f) openRef.current = null;
            setFocusedId(null);
            const active = document.activeElement;
            if (!active || active === document.body || containerRef.current?.contains(active)) containerRef.current?.focus({ preventScroll: true });
        }
        if (connect && (!visible.has(connect.source) || (connect.target && !visible.has(connect.target)))) {
            stopConnect('Connecting stopped: the node is gone.');
        }
    }, [containerRef, connect, stopConnect]);

    /** The node in the tab order: the last focused one that is still there, else the first in reading order. */
    const tabStop = useCallback((order: KGraphNode[]) => {
        if (activeId && order.some((n) => n.id === activeId)) return activeId;
        return order[0]?.id ?? null;
    }, [activeId]);

    return useMemo(() => ({
        onKeyDown, onNodeFocus, onNodeBlur, onFocusIn, onFocusOut, onPointerDown, afterGraphChange, tabStop,
        focusedId, connect, announcement,
    }), [onKeyDown, onNodeFocus, onNodeBlur, onFocusIn, onFocusOut, onPointerDown, afterGraphChange, tabStop, focusedId, connect, announcement]);
}
