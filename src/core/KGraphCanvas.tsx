import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { ContextMenuItem, ContextMenuTarget, KGraphCanvasProps, KGraphEdge, LayoutDirection } from '../types';
import { resolveEdgeEnds } from '../geometry/anchors';
import { nodeBox } from '../geometry/node';
import { insertWaypoint, removeWaypoint, snapPoint } from '../geometry/waypoints';
import { useKGraphTheme } from '../theme';
import NodeRenderer, { type NodeEvents } from '../nodes/NodeRenderer';
import { InteractionContext } from '../nodes/NodeContext';
import EdgeRenderer, { type EdgeEvents } from '../edges/EdgeRenderer';
import ConnectionLine from '../edges/ConnectionLine';
import DotGrid from '../ui/DotGrid';
import MiniMap from '../ui/MiniMap';
import ContextMenu from '../ui/ContextMenu';
import { defaultMenuItems, type MenuCommands } from '../ui/menuItems';
import { KGraphProvider, useCanvasInternals, useKGraphContext } from './KGraphProvider';
import { useIsomorphicLayoutEffect, useLatest } from './hooks';
import { readingOrder, useKeyboard } from './keyboard';
import { useSelection } from './selection';
import {
    type CanvasState, isEditable, isPane, useConnection, useNodeGestures, usePaneGestures, useWaypointDrag,
} from './interactions';

const NO_TYPES = {};

/** Read by screen readers, not shown. */
const VISUALLY_HIDDEN: React.CSSProperties = {
    position: 'absolute', width: 1, height: 1, padding: 0, margin: -1, overflow: 'hidden',
    clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap', border: 0,
};
const noSubscribe = () => () => {};

interface MenuState {
    x: number;
    y: number;
    items: ContextMenuItem[];
}

// ============================================================================
// Inner canvas (inside the provider)
// ============================================================================

const InnerCanvas: React.FC<KGraphCanvasProps> = ({
    nodes,
    edges,
    onNodesChange,
    onEdgesChange,
    onConnect,
    isValidConnection,
    onNodeClick,
    onEdgeClick,
    onPaneClick,
    onNodeMouseEnter,
    onNodeMouseLeave,
    onEdgeMouseEnter,
    onEdgeMouseLeave,
    onNodeContextMenu,
    onEdgeContextMenu,
    onPaneContextMenu,
    onDrop,
    onDragOver,
    nodeTypes = NO_TYPES,
    edgeTypes = NO_TYPES,
    defaultEdgeOptions,
    contextMenu = false,
    waypointsEditable = true,
    snapToGrid = true,
    snapGrid = [16, 16],
    panOnDrag = true,
    zoomOnScroll = true,
    nodesDraggable = true,
    nodesConnectable = true,
    elementsSelectable = true,
    keyboardShortcuts = true,
    keyboardNavigation = true,
    ariaLabel = 'Graph',
    connectionRefusalReason,
    nodeLabel,
    layoutOptions,
    fitView: fitViewOnMount = false,
    showMiniMap = true,
    miniMap,
    showBackground = true,
    backgroundGap = 32,
    dotColor,
    minZoom = 0.1,
    maxZoom = 4,
    className = '',
    style,
    children,
}) => {
    const ctx = useKGraphContext();
    const internals = useCanvasInternals();
    const theme = useKGraphTheme();
    const { viewport, setViewport, containerRef } = ctx;

    const [containerSize, setContainerSize] = useState({ width: 0, height: 0 });
    const [menu, setMenu] = useState<MenuState | null>(null);
    const gestureRef = useRef(false);

    const latestRef = useLatest<CanvasState & {
        ctx: typeof ctx;
        onEdgeClick: typeof onEdgeClick;
        onNodeMouseEnter: typeof onNodeMouseEnter;
        onNodeMouseLeave: typeof onNodeMouseLeave;
        onEdgeMouseEnter: typeof onEdgeMouseEnter;
        onEdgeMouseLeave: typeof onEdgeMouseLeave;
        onNodeContextMenu: typeof onNodeContextMenu;
        onEdgeContextMenu: typeof onEdgeContextMenu;
        onPaneContextMenu: typeof onPaneContextMenu;
        contextMenu: typeof contextMenu;
        defaultEdgeOptions: typeof defaultEdgeOptions;
        waypointsEditable: boolean;
        keyboardShortcuts: boolean;
        keyboardNavigation: boolean;
        gridStep: [number, number];
        direction: LayoutDirection | undefined;
        connectionRefusalReason: typeof connectionRefusalReason;
        nodeLabel: typeof nodeLabel;
        zoomOnScroll: boolean;
        minZoom: number;
        maxZoom: number;
    }>({
        nodes, edges, onNodesChange, onEdgesChange, onConnect, isValidConnection, onNodeClick, onPaneClick,
        onEdgeClick, onNodeMouseEnter, onNodeMouseLeave, onEdgeMouseEnter, onEdgeMouseLeave, onNodeContextMenu, onEdgeContextMenu, onPaneContextMenu, contextMenu, defaultEdgeOptions,
        selectable: elementsSelectable,
        draggable: nodesDraggable,
        connectable: nodesConnectable,
        panOnDrag,
        grid: snapToGrid ? snapGrid : null,
        waypointsEditable: waypointsEditable && !!onEdgesChange,
        keyboardShortcuts, zoomOnScroll, minZoom, maxZoom, ctx,
        keyboardNavigation, gridStep: snapGrid, direction: layoutOptions?.direction, connectionRefusalReason, nodeLabel,
    });

    const selection = useSelection(latestRef);
    const nodeGestures = useNodeGestures(latestRef, internals, selection, gestureRef);
    const paneGestures = usePaneGestures(latestRef, internals, selection, gestureRef, setViewport);
    const { drag: connection, startConnection } = useConnection(latestRef, internals, gestureRef);
    const onWaypointMouseDown = useWaypointDrag(latestRef, internals, gestureRef);
    const keyboard = useKeyboard(latestRef, internals, selection, containerRef, keyboardNavigation);
    const keyboardRef = useLatest(keyboard);

    // The focused node went away: focus goes to the canvas (and nowhere else, ever, on its own).
    const { afterGraphChange } = keyboard;
    useIsomorphicLayoutEffect(() => {
        afterGraphChange(nodes);
    }, [nodes, afterGraphChange]);

    // ── container size (for the minimap) ───────────────────────────────────
    useEffect(() => {
        const el = containerRef.current;
        if (!el) return;
        const ro = new ResizeObserver(([entry]) => {
            setContainerSize({ width: entry.contentRect.width, height: entry.contentRect.height });
        });
        ro.observe(el);
        return () => ro.disconnect();
    }, [containerRef]);

    // ── fit on mount: once every visible node has been measured ────────────
    const [fitted, setFitted] = useState(!fitViewOnMount);
    const fitOptions = useLatest(typeof fitViewOnMount === 'object' ? fitViewOnMount : undefined);
    const geometryVersion = useSyncExternalStore(fitted ? noSubscribe : internals.store.subscribe, internals.store.version, internals.store.version);
    useEffect(() => {
        if (fitted || containerSize.width === 0) return;
        const visible = nodes.filter((n) => !n.hidden);
        if (visible.length === 0 || !visible.every((n) => internals.store.get(n.id))) return;
        ctx.fitView({ padding: 0.2, ...fitOptions.current });
        setFitted(true); // eslint-disable-line react-hooks/set-state-in-effect -- one-shot, after measurement
    }, [fitted, containerSize.width, nodes, geometryVersion, internals.store, ctx, fitOptions]);

    // ── wheel / pinch zoom (native: React's wheel listener is passive) ─────
    useEffect(() => {
        const el = containerRef.current;
        if (!el) return;
        const onWheel = (e: WheelEvent) => {
            const s = latestRef.current;
            if (!s.zoomOnScroll) return;
            e.preventDefault();
            const rect = el.getBoundingClientRect();
            const mx = e.clientX - rect.left;
            const my = e.clientY - rect.top;
            // ctrlKey: a trackpad pinch, which reports much smaller deltas.
            const factor = 1 - e.deltaY * (e.ctrlKey ? 0.01 : 0.001);
            setViewport((v) => {
                const zoom = Math.min(Math.max(v.zoom * factor, s.minZoom), s.maxZoom);
                return { x: mx - (mx - v.x) * (zoom / v.zoom), y: my - (my - v.y) * (zoom / v.zoom), zoom };
            });
        };
        el.addEventListener('wheel', onWheel, { passive: false });
        return () => el.removeEventListener('wheel', onWheel);
    }, [containerRef, setViewport, latestRef]);

    // ── edges: where an edge's ends are right now (for pivot insertion) ────
    const endsOf = useCallback((edge: KGraphEdge) => {
        const { nodes: ns, defaultEdgeOptions: defaults } = latestRef.current;
        const s = ns.find((n) => n.id === edge.source);
        const t = ns.find((n) => n.id === edge.target);
        if (!s || !t) return null;
        return resolveEdgeEnds({
            source: nodeBox(s, internals.store.get(s.id)),
            target: nodeBox(t, internals.store.get(t.id)),
            sourceHandle: edge.sourceHandle,
            targetHandle: edge.targetHandle,
            anchor: edge.anchor ?? defaults?.anchor,
            waypoints: edge.waypoints,
        });
    }, [latestRef, internals.store]);

    const updateEdge = useCallback((id: string, patch: Partial<Omit<KGraphEdge, 'id'>>) => {
        latestRef.current.onEdgesChange?.([{ type: 'update', id, patch }]);
    }, [latestRef]);

    const addWaypoint = useCallback((edge: KGraphEdge, point: { x: number; y: number }) => {
        const ends = endsOf(edge);
        if (!ends) return;
        const p = snapPoint(point, latestRef.current.grid);
        updateEdge(edge.id, {
            waypoints: insertWaypoint(edge.waypoints ?? [], { x: ends.sourceX, y: ends.sourceY }, { x: ends.targetX, y: ends.targetY }, p),
        });
    }, [endsOf, updateEdge, latestRef]);

    const edgeEvents = useMemo<EdgeEvents>(() => ({
        onClick: (e, edge) => {
            e.stopPropagation();
            const s = latestRef.current;
            if (gestureRef.current) return;
            if (s.selectable) selection.selectEdge(edge.id, e.shiftKey || e.metaKey || e.ctrlKey);
            s.onEdgeClick?.(e, edge);
        },
        onDoubleClick: (e, edge) => {
            if (!latestRef.current.waypointsEditable) return;
            e.stopPropagation();
            addWaypoint(edge, internals.screenToCanvas(e.clientX, e.clientY));
        },
        onMouseEnter: (e, edge) => latestRef.current.onEdgeMouseEnter?.(e, edge),
        onMouseLeave: (e, edge) => latestRef.current.onEdgeMouseLeave?.(e, edge),
        onWaypointMouseDown,
        onWaypointDoubleClick: (e, edge, index) => {
            e.stopPropagation();
            if (edge.waypoints) updateEdge(edge.id, { waypoints: removeWaypoint(edge.waypoints, index) });
        },
    }), [latestRef, selection, addWaypoint, updateEdge, onWaypointMouseDown, internals]);

    const nodeEvents = useMemo<NodeEvents>(() => ({
        onMouseDown: nodeGestures.onMouseDown,
        onClick: nodeGestures.onClick,
        onMouseEnter: (e, node) => latestRef.current.onNodeMouseEnter?.(e, node),
        onMouseLeave: (e, node) => latestRef.current.onNodeMouseLeave?.(e, node),
        onDimensions: (node, width, height) => {
            latestRef.current.onNodesChange?.([{ type: 'dimensions', id: node.id, dimensions: { width, height } }]);
        },
        onFocus: (node) => keyboardRef.current.onNodeFocus(node.id),
        onBlur: (node) => keyboardRef.current.onNodeBlur(node.id),
    }), [nodeGestures, latestRef, keyboardRef]);

    const interaction = useMemo(() => ({ connectable: nodesConnectable, startConnection }), [nodesConnectable, startConnection]);

    // ── context menu ───────────────────────────────────────────────────────
    const closeMenu = useCallback(() => setMenu(null), []);

    const onContextMenu = useCallback((e: React.MouseEvent) => {
        const s = latestRef.current;
        const t = e.target as HTMLElement;
        const position = internals.screenToCanvas(e.clientX, e.clientY);
        const nodeId = t.closest('[data-kgraph-node]')?.getAttribute('data-kgraph-node');
        const edgeId = !nodeId && t.closest('[data-kgraph-edge]')?.getAttribute('data-kgraph-edge');
        const node = nodeId ? s.nodes.find((n) => n.id === nodeId) : undefined;
        const edge = edgeId ? s.edges.find((x) => x.id === edgeId) : undefined;

        let target: ContextMenuTarget;
        if (node) {
            target = { kind: 'node', node, position };
            s.onNodeContextMenu?.(e, node);
        } else if (edge) {
            target = { kind: 'edge', edge, position };
            if (s.selectable && !edge.selected) selection.selectEdge(edge.id, false);
            s.onEdgeContextMenu?.(e, edge);
        } else if (isPane(e, true)) {
            target = { kind: 'pane', position };
            s.onPaneContextMenu?.(e);
        } else {
            return; // a host overlay: not ours
        }
        // A host handler that prevented the default owns this menu.
        if (e.defaultPrevented || !s.contextMenu) return;

        const commands: MenuCommands = {
            fitView: s.ctx.fitView,
            zoomIn: s.ctx.zoomIn,
            zoomOut: s.ctx.zoomOut,
            organize: s.ctx.organize,
            selectAll: selection.selectAll,
            remove: selection.remove,
            updateEdge,
            addWaypoint,
            canEditNodes: !!s.onNodesChange,
            canEditEdges: !!s.onEdgesChange,
            defaultEdgeOptions: s.defaultEdgeOptions,
        };
        const defaults = defaultMenuItems(target, commands);
        const items = typeof s.contextMenu === 'function' ? s.contextMenu(target, defaults) : defaults;
        if (!items?.length) return;

        e.preventDefault();
        const rect = e.currentTarget.getBoundingClientRect();
        setMenu({ x: e.clientX - rect.left, y: e.clientY - rect.top, items });
    }, [latestRef, internals, selection, updateEdge, addWaypoint]);

    // ── keyboard (scoped to the focused canvas) ────────────────────────────
    const onKeyDown = useCallback((e: React.KeyboardEvent) => {
        // First: Escape in a control inside a node goes back to the node, also from a text field.
        if (keyboard.onKeyDown(e)) return;
        if (isEditable(e.target)) return;
        if (!latestRef.current.keyboardShortcuts) return;
        if (e.key === 'Delete' || e.key === 'Backspace') {
            e.preventDefault();
            selection.removeSelected();
        } else if (e.key === 'Escape') {
            selection.clear();
        } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'a') {
            e.preventDefault();
            selection.selectAll();
        }
    }, [latestRef, selection, keyboard]);

    // Every press starts a new gesture and focuses the canvas (keys go to it),
    // unless it lands in a field inside a node.
    const onMouseDownCapture = useCallback((e: React.MouseEvent) => {
        gestureRef.current = false;
        if (!isEditable(e.target)) containerRef.current?.focus({ preventScroll: true });
        // A pressed node becomes the keyboard's tab stop.
        const id = (e.target as HTMLElement).closest?.('[data-kgraph-node]')?.getAttribute('data-kgraph-node') ?? null;
        keyboardRef.current.onPointerDown(id);
    }, [containerRef, keyboardRef]);

    // ── drag & drop from outside ───────────────────────────────────────────
    const handleDragOver = useCallback((e: React.DragEvent) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        onDragOver?.(e);
    }, [onDragOver]);

    const handleDrop = useCallback((e: React.DragEvent) => {
        e.preventDefault();
        onDrop?.(e, internals.screenToCanvas(e.clientX, e.clientY));
    }, [internals, onDrop]);

    const transform = `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`;

    // ── keyboard navigation state for the render ───────────────────────────
    const navOn = keyboardNavigation;
    const direction = layoutOptions?.direction;
    const order = useMemo(() => (navOn ? readingOrder(nodes, direction) : []), [navOn, nodes, direction]);
    const rowIndex = useMemo(() => new Map(order.map((n, i) => [n.id, i + 1])), [order]);
    const tabStop = navOn ? keyboard.tabStop(order) : null;
    const keyConnect = navOn ? keyboard.connect : null;
    const nav = useMemo(() => (navOn ? {
        tabStop,
        rowIndex,
        focused: keyboard.focusedId,
        target: keyConnect?.target ?? null,
        targetValid: !keyConnect?.refusal,
    } : undefined), [navOn, tabStop, rowIndex, keyboard.focusedId, keyConnect]);

    return (
        <div
            ref={containerRef}
            className={`kgraph-canvas ${className}`}
            // With keyboard navigation and nodes, the tab stop is a node; the canvas is still focusable.
            tabIndex={navOn && tabStop ? -1 : 0}
            role={navOn ? 'group' : undefined}
            aria-label={navOn ? ariaLabel : undefined}
            style={{
                width: '100%',
                height: '100%',
                position: 'relative',
                overflow: 'hidden',
                outline: 'none',
                backgroundColor: theme.background,
                ...style,
            }}
            onMouseDownCapture={onMouseDownCapture}
            onMouseDown={paneGestures.onMouseDown}
            onClick={paneGestures.onClick}
            onContextMenu={onContextMenu}
            onKeyDown={onKeyDown}
            onFocus={navOn ? keyboard.onFocusIn : undefined}
            onBlur={navOn ? keyboard.onFocusOut : undefined}
            onDragOver={handleDragOver}
            onDrop={handleDrop}
        >
            {showBackground && <DotGrid viewport={viewport} gap={backgroundGap} color={dotColor} />}

            {/* Edges */}
            <svg
                className="kgraph-svg-layer"
                style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', overflow: 'visible' }}
            >
                <defs>
                    <marker id="kgraph-arrow" viewBox="0 0 12 12" refX="12" refY="6" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                        <path d="M 0 1 L 12 6 L 0 11 z" fill={theme.accent} />
                    </marker>
                    <marker id="kgraph-arrow-selected" viewBox="0 0 12 12" refX="12" refY="6" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                        <path d="M 0 1 L 12 6 L 0 11 z" fill={theme.accentStrong} />
                    </marker>
                </defs>
                <g transform={`translate(${viewport.x}, ${viewport.y}) scale(${viewport.zoom})`} style={{ pointerEvents: 'all' }}>
                    <EdgeRenderer
                        edges={edges}
                        nodes={nodes}
                        edgeTypes={edgeTypes}
                        defaultEdgeOptions={defaultEdgeOptions}
                        events={edgeEvents}
                        waypointsEditable={waypointsEditable && !!onEdgesChange}
                    />
                    {keyConnect?.from && keyConnect.to && (
                        <ConnectionLine
                            sourceX={keyConnect.from.x}
                            sourceY={keyConnect.from.y}
                            sourcePosition={keyConnect.from.position}
                            targetX={keyConnect.to.x}
                            targetY={keyConnect.to.y}
                        />
                    )}
                    {connection && (
                        <ConnectionLine
                            sourceX={connection.from.x}
                            sourceY={connection.from.y}
                            sourcePosition={connection.from.position}
                            targetX={connection.to.x}
                            targetY={connection.to.y}
                        />
                    )}
                </g>
            </svg>

            {/* Nodes */}
            <div
                className="kgraph-node-layer"
                style={{ position: 'absolute', inset: 0, transformOrigin: '0 0', transform, pointerEvents: 'none' }}
            >
                <div
                    style={{ pointerEvents: 'all' }}
                    role={navOn ? 'grid' : undefined}
                    aria-label={navOn ? `${ariaLabel}: nodes` : undefined}
                    aria-multiselectable={navOn && elementsSelectable ? true : undefined}
                    aria-rowcount={navOn ? order.length : undefined}
                >
                    <InteractionContext.Provider value={interaction}>
                        <NodeRenderer nodes={nodes} nodeTypes={nodeTypes} draggable={nodesDraggable} events={nodeEvents} nav={nav} />
                    </InteractionContext.Provider>
                </div>
            </div>

            {showMiniMap && containerSize.width > 0 && (
                <MiniMap
                    nodes={nodes}
                    viewport={viewport}
                    onViewportChange={setViewport}
                    containerWidth={containerSize.width}
                    containerHeight={containerSize.height}
                    {...miniMap}
                />
            )}

            {menu && <ContextMenu x={menu.x} y={menu.y} items={menu.items} onClose={closeMenu} />}

            {navOn && (
                <div role="status" aria-live="polite" className="kgraph-announcer" style={VISUALLY_HIDDEN}>
                    {keyboard.announcement}
                </div>
            )}

            {children}
        </div>
    );
};

// ============================================================================
// KGraphCanvas — the public component (provider built in)
// ============================================================================

const KGraphCanvas: React.FC<KGraphCanvasProps> = (props) => (
    <KGraphProvider
        nodes={props.nodes}
        edges={props.edges}
        onNodesChange={props.onNodesChange}
        onEdgesChange={props.onEdgesChange}
        minZoom={props.minZoom}
        maxZoom={props.maxZoom}
        theme={props.theme}
        layoutOptions={props.layoutOptions}
    >
        <InnerCanvas {...props} />
    </KGraphProvider>
);

export default KGraphCanvas;
