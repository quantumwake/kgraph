import { useCallback, useMemo, useState, useSyncExternalStore } from 'react';
import type React from 'react';
import type { EdgeChange, KGraphEdge, KGraphNode, NodeChange } from '../types';
import { isEditable } from '../core/interactions';
import { createGraphHistory, type GraphHistory, type GraphHistoryOptions, type HistoryEntry } from './history';

export type HistoryAction = 'undo' | 'redo';

export interface HistoryShortcutOptions {
    /** Also Mod+Y for redo, as on Windows (default true). */
    modY?: boolean;
    /**
     * Keys inside a text field keep the field's own undo (default true).
     * Set false only when the host handles fields itself.
     */
    ignoreEditable?: boolean;
}

/**
 * The history action of a key press: Mod+Z undo, Mod+Shift+Z redo, and
 * Mod+Y redo (`modY`). Mod is ⌘ or Ctrl. Null for any other key, with Alt,
 * and inside a text field (`ignoreEditable`).
 */
export function historyShortcut(
    event: Pick<KeyboardEvent, 'key' | 'metaKey' | 'ctrlKey' | 'shiftKey' | 'altKey' | 'target'>,
    options: HistoryShortcutOptions = {},
): HistoryAction | null {
    const { modY = true, ignoreEditable = true } = options;
    if (!(event.metaKey || event.ctrlKey) || event.altKey) return null;
    if (ignoreEditable && isEditable(event.target)) return null;
    const key = event.key.toLowerCase();
    if (key === 'z') return event.shiftKey ? 'redo' : 'undo';
    if (key === 'y' && modY && !event.shiftKey) return 'redo';
    return null;
}

export interface UseGraphHistoryResult {
    nodes: KGraphNode[];
    edges: KGraphEdge[];
    /** Pass to `KGraphCanvas`. */
    onNodesChange: (changes: NodeChange[]) => void;
    /** Pass to `KGraphCanvas`. */
    onEdgesChange: (changes: EdgeChange[]) => void;
    undo: () => boolean;
    redo: () => boolean;
    /** False while a drag is in progress. */
    canUndo: boolean;
    canRedo: boolean;
    /** The entry `undo` / `redo` would apply (for "Undo move"). */
    nextUndo: HistoryEntry | undefined;
    nextRedo: HistoryEntry | undefined;
    /**
     * A key handler for Mod+Z / Mod+Shift+Z / Mod+Y. Nothing listens by
     * itself: put it on an element that holds the canvas, e.g.
     * `<div onKeyDown={onKeyDown}><KGraphCanvas …/></div>`.
     */
    onKeyDown: (event: React.KeyboardEvent) => void;
    /** The store, for data edits, batches and loading a new graph. */
    history: GraphHistory;
}

export interface UseGraphHistoryOptions extends GraphHistoryOptions {
    /** Options for `onKeyDown`. */
    shortcuts?: HistoryShortcutOptions;
}

/**
 * The graph state and its undo history, for a canvas. Pass the initial graph
 * (used once), or a store from `createGraphHistory` that the host owns.
 *
 * ```tsx
 * const h = useGraphHistory({ nodes: initialNodes, edges: initialEdges });
 * <div onKeyDown={h.onKeyDown}>
 *   <KGraphCanvas nodes={h.nodes} edges={h.edges} onNodesChange={h.onNodesChange} onEdgesChange={h.onEdgesChange} />
 * </div>
 * ```
 */
export function useGraphHistory(
    source: GraphHistory | { nodes: KGraphNode[]; edges: KGraphEdge[] },
    options: UseGraphHistoryOptions = {},
): UseGraphHistoryResult {
    const [owned] = useState(() => ('getState' in source ? null : createGraphHistory(source, options)));
    const history = owned ?? (source as GraphHistory);
    // Bumps on every change of the graph or the stacks.
    const version = useSyncExternalStore(history.subscribe, history.getVersion, history.getVersion);

    const shortcuts = options.shortcuts;
    const onKeyDown = useCallback((event: React.KeyboardEvent) => {
        const action = historyShortcut(event, shortcuts);
        if (!action) return;
        event.preventDefault();
        if (action === 'undo') history.undo();
        else history.redo();
    }, [history, shortcuts]);

    return useMemo(() => {
        const state = history.getState();
        const nextUndo = history.peekUndo();
        const nextRedo = history.peekRedo();
        return {
            nodes: state.nodes,
            edges: state.edges,
            onNodesChange: history.applyNodeChanges,
            onEdgesChange: history.applyEdgeChanges,
            undo: history.undo,
            redo: history.redo,
            canUndo: history.canUndo(),
            canRedo: history.canRedo(),
            nextUndo,
            nextRedo,
            onKeyDown,
            history,
        };
    }, [version, history, onKeyDown]); // eslint-disable-line react-hooks/exhaustive-deps -- `version` stands for the store's state
}
