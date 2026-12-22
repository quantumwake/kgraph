import type { EdgeChange, KGraphEdge, KGraphNode, NodeChange } from '../types';
import { applyEdgeChanges, applyNodeChanges } from '../core/applyChanges';

/**
 * history — undo and redo from the change stream, with no React in it.
 *
 * The store holds the graph (nodes and edges). Every change goes through it:
 * the canvas's `NodeChange` / `EdgeChange` batches, and data edits. A change
 * that the user would call one action becomes one entry:
 *
 * - Changes in the same task (one tick) group into one entry. Deleting a node
 *   removes it and its edges in two batches: one undo brings back all three.
 * - A drag (`dragging: true` … `dragging: false`) is one entry, however many
 *   frames it had. So is an animated `moveNodes` / `organize`.
 * - Selection, measurement (`dimensions`) and `dragging` itself are view state:
 *   applied, never recorded, and never undone.
 *
 * An entry stores the items it touched as they were before and after, not the
 * whole graph. Undo puts back only those items, so a change made around the
 * history (a status from the server) survives an undo of something else.
 */

/** What an entry did, for a menu ("Undo move"). */
export type HistoryEntryKind = 'move' | 'add' | 'remove' | 'connect' | 'disconnect' | 'edit' | 'change';

export interface HistoryOp<T> {
    id: string;
    /** The item before the entry (absent: the entry added it). */
    before?: T;
    /** The item after the entry (absent: the entry removed it). */
    after?: T;
    /** Its index in the list before / after, for putting it back in place. */
    beforeIndex: number;
    afterIndex: number;
}

export interface HistoryEntry {
    kind: HistoryEntryKind;
    /** The label given to `batch` / `updateNodeData`, if any. */
    label?: string;
    nodes: HistoryOp<KGraphNode>[];
    edges: HistoryOp<KGraphEdge>[];
}

export interface GraphState {
    nodes: KGraphNode[];
    edges: KGraphEdge[];
}

export interface GraphHistoryOptions {
    /** The most entries kept for undo; the oldest go first (default 100). An integer of 1 or more. */
    limit?: number;
    /**
     * Keys of `node.data` that undo and redo never change: the current value
     * stays. For runtime values the host sets around the history, such as a
     * run status (default none).
     */
    transientDataKeys?: readonly string[];
    /** Called after every change of the graph or of the undo / redo stacks. */
    onChange?: (state: GraphState) => void;
}

export interface UpdateOptions {
    /** Name the entry, e.g. "rename". */
    label?: string;
}

export interface GraphHistory {
    getState: () => GraphState;
    /** Bumps on every change of the graph or the stacks — a `useSyncExternalStore` snapshot. */
    getVersion: () => number;
    /** For `useSyncExternalStore`. Returns the unsubscribe function. */
    subscribe: (listener: () => void) => () => void;

    /** Apply a canvas batch (wire it to `onNodesChange`). */
    applyNodeChanges: (changes: NodeChange[]) => void;
    /** Apply a canvas batch (wire it to `onEdgesChange`). */
    applyEdgeChanges: (changes: EdgeChange[]) => void;
    /** Replace or merge a node's `data`, as one undoable edit. An unknown id changes nothing. */
    updateNodeData: (id: string, update: Record<string, any> | ((data: Record<string, any>) => Record<string, any>), options?: UpdateOptions) => void;
    /** Replace or merge an edge's `data`, as one undoable edit. An unknown id changes nothing. */
    updateEdgeData: (id: string, update: Record<string, any> | ((data: Record<string, any>) => Record<string, any>), options?: UpdateOptions) => void;
    /** Everything `fn` changes becomes one entry. Batches nest. */
    batch: (fn: () => void, label?: string) => void;

    /**
     * Change the graph without an entry — for what the user did not do here
     * (a status from the server). It does not clear the stacks.
     */
    setUnrecorded: (update: (state: GraphState) => GraphState) => void;
    /** Load a new graph and forget the history (a fresh draft). */
    reset: (nodes: KGraphNode[], edges: KGraphEdge[]) => void;

    /** True from a change with `dragging: true` until every dragged item has had `dragging: false`. */
    isDragging: () => boolean;
    /**
     * End a drag that never got its `dragging: false` (e.g. its sender went
     * away). The moves so far become one entry, and undo works again.
     */
    endDrag: () => void;
    /** Undo the last entry. False when there is none, or while a drag is in progress. */
    undo: () => boolean;
    /** Redo the last undone entry. False when there is none, or while a drag is in progress. */
    redo: () => boolean;
    /** False while a drag is in progress. */
    canUndo: () => boolean;
    canRedo: () => boolean;
    /** The entry that `undo` / `redo` would apply, for a menu label. */
    peekUndo: () => HistoryEntry | undefined;
    peekRedo: () => HistoryEntry | undefined;
    /** Close the open entry now instead of at the end of the task. */
    flush: () => void;
    /** Forget all entries; the graph stays. */
    clear: () => void;
}

// ============================================================================
// Item comparison and view state
// ============================================================================

const NODE_VIEW_KEYS = ['selected', 'dragging', 'width', 'height'] as const;
const EDGE_VIEW_KEYS = ['selected'] as const;

function sameXY(a: unknown, b: unknown): boolean {
    if (a === b) return true;
    const p = a as { x: number; y: number } | undefined;
    const q = b as { x: number; y: number } | undefined;
    return !!p && !!q && p.x === q.x && p.y === q.y;
}

function samePoints(a: unknown, b: unknown): boolean {
    if (a === b) return true;
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    return a.every((p, i) => sameXY(p, b[i]));
}

/** Equal for the history: view keys ignored, positions and pivots by value, the rest by reference. */
function sameItem(a: object, b: object, viewKeys: readonly string[]): boolean {
    if (a === b) return true;
    const ra = a as Record<string, unknown>;
    const rb = b as Record<string, unknown>;
    const keys = new Set([...Object.keys(ra), ...Object.keys(rb)]);
    for (const k of keys) {
        if (viewKeys.includes(k)) continue;
        if (k === 'position') {
            if (!sameXY(ra[k], rb[k])) return false;
        } else if (k === 'waypoints') {
            if (!samePoints(ra[k], rb[k])) return false;
        } else if (ra[k] !== rb[k]) return false;
    }
    return true;
}

/** `target`'s recorded fields, with the view keys of `current` (and no `dragging`). */
function restore<T extends object>(target: T, current: T | undefined, viewKeys: readonly string[], transientData: readonly string[]): T {
    const out = { ...target } as Record<string, unknown>;
    for (const k of viewKeys) delete out[k];
    if (current) {
        const cur = current as Record<string, unknown>;
        for (const k of viewKeys) if (k !== 'dragging' && cur[k] !== undefined) out[k] = cur[k];
        if (transientData.length && out.data && cur.data) {
            const data = { ...(out.data as Record<string, unknown>) };
            const curData = cur.data as Record<string, unknown>;
            for (const k of transientData) {
                if (k in curData) data[k] = curData[k];
                else delete data[k];
            }
            out.data = data;
        }
    }
    return out as T;
}

// ============================================================================
// Entries
// ============================================================================

function diff<T extends { id: string }>(start: T[], end: T[], touched: Set<string>, viewKeys: readonly string[]): HistoryOp<T>[] {
    if (touched.size === 0) return [];
    const before = new Map<string, number>();
    start.forEach((item, i) => {
        if (touched.has(item.id)) before.set(item.id, i);
    });
    const after = new Map<string, number>();
    end.forEach((item, i) => {
        if (touched.has(item.id)) after.set(item.id, i);
    });
    const ops: HistoryOp<T>[] = [];
    for (const id of touched) {
        const bi = before.get(id);
        const ai = after.get(id);
        const b = bi === undefined ? undefined : start[bi];
        const a = ai === undefined ? undefined : end[ai];
        if (!b && !a) continue;
        if (b && a && sameItem(b, a, viewKeys)) continue;
        ops.push({ id, before: b, after: a, beforeIndex: bi ?? -1, afterIndex: ai ?? -1 });
    }
    return ops;
}

function kindOf(nodes: HistoryOp<KGraphNode>[], edges: HistoryOp<KGraphEdge>[]): HistoryEntryKind {
    const all = [...nodes, ...edges];
    if (all.every((o) => o.before && o.after)) {
        const onlyMoves = nodes.every((o) => sameItem({ ...o.before!, position: undefined }, { ...o.after!, position: undefined }, NODE_VIEW_KEYS))
            && edges.every((o) => sameItem({ ...o.before!, waypoints: undefined }, { ...o.after!, waypoints: undefined }, EDGE_VIEW_KEYS));
        return onlyMoves ? 'move' : 'edit';
    }
    if (all.every((o) => !o.before)) return nodes.length ? 'add' : 'connect';
    if (all.every((o) => !o.after)) return nodes.length ? 'remove' : 'disconnect';
    return 'change';
}

/** Apply one side of an entry: drop, replace, then insert at the recorded indices. */
function applySide<T extends { id: string }>(
    list: T[],
    ops: HistoryOp<T>[],
    side: 'before' | 'after',
    viewKeys: readonly string[],
    transientData: readonly string[],
): T[] {
    if (!ops.length) return list;
    const index = side === 'before' ? 'beforeIndex' : 'afterIndex';
    const byId = new Map(ops.map((o) => [o.id, o]));
    const result: T[] = [];
    for (const item of list) {
        const op = byId.get(item.id);
        if (!op) {
            result.push(item);
            continue;
        }
        const target = op[side];
        if (target) result.push(restore(target, item, viewKeys, transientData));
        // No target: this side does not have it — drop it.
    }
    const present = new Set(result.map((i) => i.id));
    const inserts = ops.filter((o) => o[side] && !present.has(o.id)).sort((a, b) => a[index] - b[index]);
    for (const op of inserts) {
        const at = Math.min(Math.max(op[index], 0), result.length);
        result.splice(at, 0, restore(op[side]!, undefined, viewKeys, transientData));
    }
    return result;
}

// ============================================================================
// The store
// ============================================================================

interface OpenEntry {
    startNodes: KGraphNode[];
    startEdges: KGraphEdge[];
    nodeIds: Set<string>;
    edgeIds: Set<string>;
    label?: string;
}

export function createGraphHistory(initial: GraphState, options: GraphHistoryOptions = {}): GraphHistory {
    const limit = options.limit ?? 100;
    if (!Number.isInteger(limit) || limit < 1) throw new RangeError(`history limit must be an integer of 1 or more, not ${String(limit)}`);
    const transientData = options.transientDataKeys ?? [];

    let state: GraphState = { nodes: initial.nodes, edges: initial.edges };
    let undoStack: HistoryEntry[] = [];
    let redoStack: HistoryEntry[] = [];
    let open: OpenEntry | null = null;
    let sealQueued = false;
    let batchDepth = 0;
    const draggingNodes = new Set<string>();
    const draggingEdges = new Set<string>();
    const listeners = new Set<() => void>();
    let version = 0;

    const emit = () => {
        version++;
        options.onChange?.(state);
        listeners.forEach((l) => l());
    };

    const dragging = () => draggingNodes.size > 0 || draggingEdges.size > 0;

    function seal() {
        sealQueued = false;
        if (!open || batchDepth > 0 || dragging()) return;
        const entry = open;
        open = null;
        const nodes = diff(entry.startNodes, state.nodes, entry.nodeIds, NODE_VIEW_KEYS);
        const edges = diff(entry.startEdges, state.edges, entry.edgeIds, EDGE_VIEW_KEYS);
        if (!nodes.length && !edges.length) return;
        undoStack = [...undoStack, { kind: kindOf(nodes, edges), label: entry.label, nodes, edges }].slice(-limit);
        redoStack = [];
        emit();
    }

    function scheduleSeal() {
        if (sealQueued || batchDepth > 0) return;
        sealQueued = true;
        queueMicrotask(seal);
    }

    function touch(nodeIds: string[], edgeIds: string[], label?: string) {
        if (!open) open = { startNodes: state.nodes, startEdges: state.edges, nodeIds: new Set(), edgeIds: new Set(), label };
        else if (label && !open.label) open.label = label;
        nodeIds.forEach((id) => open!.nodeIds.add(id));
        edgeIds.forEach((id) => open!.edgeIds.add(id));
    }

    function set(next: GraphState) {
        if (next.nodes === state.nodes && next.edges === state.edges) return;
        state = next;
        emit();
    }

    const applyNodes: GraphHistory['applyNodeChanges'] = (changes) => {
        const known = new Set(state.nodes.map((n) => n.id));
        const accepted: NodeChange[] = [];
        const recorded: string[] = [];
        for (const c of changes) {
            if (c.type === 'add') {
                // An id that is already there would make two nodes with one id.
                if (known.has(c.item.id)) continue;
                known.add(c.item.id);
                recorded.push(c.item.id);
            } else {
                if (!known.has(c.id)) continue;
                if (c.type === 'remove') {
                    known.delete(c.id);
                    draggingNodes.delete(c.id);
                    recorded.push(c.id);
                } else if (c.type === 'position') {
                    if (c.dragging) draggingNodes.add(c.id);
                    else draggingNodes.delete(c.id);
                    recorded.push(c.id);
                }
            }
            accepted.push(c);
        }
        if (!accepted.length) return;
        if (recorded.length) touch(recorded, []);
        set({ ...state, nodes: applyNodeChanges(accepted, state.nodes) });
        if (recorded.length) scheduleSeal();
    };

    const applyEdges: GraphHistory['applyEdgeChanges'] = (changes) => {
        const known = new Set(state.edges.map((e) => e.id));
        const accepted: EdgeChange[] = [];
        const recorded: string[] = [];
        for (const c of changes) {
            if (c.type === 'add') {
                if (known.has(c.item.id)) continue;
                known.add(c.item.id);
                recorded.push(c.item.id);
            } else {
                if (!known.has(c.id)) continue;
                if (c.type === 'remove') {
                    known.delete(c.id);
                    draggingEdges.delete(c.id);
                    recorded.push(c.id);
                } else if (c.type === 'update') {
                    if (c.dragging) draggingEdges.add(c.id);
                    else draggingEdges.delete(c.id);
                    recorded.push(c.id);
                }
            }
            accepted.push(c);
        }
        if (!accepted.length) return;
        if (recorded.length) touch([], recorded);
        set({ ...state, edges: applyEdgeChanges(accepted, state.edges) });
        if (recorded.length) scheduleSeal();
    };

    function updateData<T extends KGraphNode | KGraphEdge>(
        list: T[],
        id: string,
        update: Record<string, any> | ((data: Record<string, any>) => Record<string, any>),
    ): T[] | null {
        const i = list.findIndex((x) => x.id === id);
        if (i < 0) return null;
        const item = list[i];
        const data = typeof update === 'function' ? update(item.data ?? {}) : { ...(item.data ?? {}), ...update };
        if (data === item.data) return null;
        const next = list.slice();
        next[i] = { ...item, data };
        return next;
    }

    const history: GraphHistory = {
        getState: () => state,
        getVersion: () => version,
        subscribe: (listener) => {
            listeners.add(listener);
            return () => {
                listeners.delete(listener);
            };
        },
        applyNodeChanges: applyNodes,
        applyEdgeChanges: applyEdges,
        updateNodeData: (id, update, opts) => {
            const nodes = updateData(state.nodes, id, update);
            if (!nodes) return;
            touch([id], [], opts?.label);
            set({ ...state, nodes });
            scheduleSeal();
        },
        updateEdgeData: (id, update, opts) => {
            const edges = updateData(state.edges, id, update);
            if (!edges) return;
            touch([], [id], opts?.label);
            set({ ...state, edges });
            scheduleSeal();
        },
        batch: (fn, label) => {
            if (batchDepth === 0 && open && !dragging()) seal();
            batchDepth++;
            try {
                if (label) touch([], [], label);
                fn();
            } finally {
                batchDepth--;
                if (batchDepth === 0) seal();
            }
        },
        setUnrecorded: (update) => {
            set(update(state));
        },
        reset: (nodes, edges) => {
            open = null;
            draggingNodes.clear();
            draggingEdges.clear();
            undoStack = [];
            redoStack = [];
            state = { nodes, edges };
            emit();
        },
        undo: () => {
            if (dragging() || batchDepth > 0) return false;
            seal();
            const entry = undoStack[undoStack.length - 1];
            if (!entry) return false;
            undoStack = undoStack.slice(0, -1);
            redoStack = [...redoStack, entry];
            state = {
                nodes: applySide(state.nodes, entry.nodes, 'before', NODE_VIEW_KEYS, transientData),
                edges: applySide(state.edges, entry.edges, 'before', EDGE_VIEW_KEYS, []),
            };
            emit();
            return true;
        },
        redo: () => {
            if (dragging() || batchDepth > 0) return false;
            seal();
            const entry = redoStack[redoStack.length - 1];
            if (!entry) return false;
            redoStack = redoStack.slice(0, -1);
            undoStack = [...undoStack, entry].slice(-limit);
            state = {
                nodes: applySide(state.nodes, entry.nodes, 'after', NODE_VIEW_KEYS, transientData),
                edges: applySide(state.edges, entry.edges, 'after', EDGE_VIEW_KEYS, []),
            };
            emit();
            return true;
        },
        isDragging: dragging,
        endDrag: () => {
            if (!dragging()) return;
            draggingNodes.clear();
            draggingEdges.clear();
            seal();
            emit();
        },
        canUndo: () => undoStack.length > 0 && !dragging() && batchDepth === 0,
        canRedo: () => redoStack.length > 0 && !dragging() && batchDepth === 0,
        peekUndo: () => undoStack[undoStack.length - 1],
        peekRedo: () => redoStack[redoStack.length - 1],
        flush: () => seal(),
        clear: () => {
            open = null;
            undoStack = [];
            redoStack = [];
            emit();
        },
    };
    return history;
}
