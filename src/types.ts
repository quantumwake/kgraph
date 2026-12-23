import type React from 'react';

// ============================================================================
// Geometry primitives
// ============================================================================

export interface XY {
    x: number;
    y: number;
}

export interface Rect {
    x: number;
    y: number;
    width: number;
    height: number;
}

// ============================================================================
// Handles & anchors
// ============================================================================

export type HandlePosition = 'top' | 'right' | 'bottom' | 'left';
export type HandleType = 'source' | 'target';

/** A handle as the canvas knows it, in canvas coordinates. */
export interface HandleInfo {
    nodeId: string;
    handleId: string;
    type: HandleType;
    position: HandlePosition;
    x: number;
    y: number;
}

/**
 * How one end of an edge attaches to its node.
 *
 * - `fixed`    — the handle named by `sourceHandle` / `targetHandle` (the default).
 * - `auto`     — whichever of the node's handles best faces the other end.
 * - `floating` — anywhere on the node's outline, on the line toward the other end.
 *                Works on nodes with no handles at all.
 */
export type AnchorMode = 'fixed' | 'auto' | 'floating';

/** One mode for both ends, or a mode per end. */
export type EdgeAnchor = AnchorMode | { source?: AnchorMode; target?: AnchorMode };

// ============================================================================
// Edge paths
// ============================================================================

/**
 * The shape of an edge between its anchors (and through its waypoints).
 *
 * - `bezier`     — a smooth curve (the default).
 * - `straight`   — straight segments, sharp pivots.
 * - `step`       — orthogonal segments, square corners.
 * - `smoothstep` — orthogonal segments, rounded corners.
 */
export type EdgePathType = 'bezier' | 'straight' | 'step' | 'smoothstep';

// ============================================================================
// Core data
// ============================================================================

export interface KGraphNode {
    id: string;
    type: string;
    position: XY;
    data: Record<string, any>;
    selected?: boolean;
    dragging?: boolean;
    hidden?: boolean;
    /** Size reported by the canvas (via a `dimensions` change) or set by the host. */
    width?: number;
    height?: number;
    /** @deprecated Unused by the canvas; use `parentId`. */
    group?: string;
    /**
     * The node this one sits inside. A child is dragged along with its
     * parent, drawn above it, and laid out inside it by `organize()`.
     * Positions stay absolute (canvas coordinates), never parent-relative.
     */
    parentId?: string;
    /** Merged into the node's wrapper (e.g. `zIndex`, `pointerEvents: 'none'`). */
    style?: React.CSSProperties;
    /** The node's accessible name (default: from its content). Also used in keyboard-connect messages. */
    ariaLabel?: string;
}

export interface KGraphEdge {
    id: string;
    source: string;
    target: string;
    sourceHandle?: string;
    targetHandle?: string;
    /** Key into `edgeTypes` (default `'default'`). */
    type?: string;
    data?: Record<string, any>;
    selected?: boolean;
    animated?: boolean;
    hidden?: boolean;
    style?: React.CSSProperties;
    /** How the ends attach (default: `defaultEdgeOptions.anchor`, else `'fixed'`). */
    anchor?: EdgeAnchor;
    /** Path shape (default: `defaultEdgeOptions.path`, else `'bezier'`). */
    path?: EdgePathType;
    /** Pivot points, in canvas coordinates, the edge passes through in order. */
    waypoints?: XY[];
}

/** Edge fields a canvas can default for every edge that does not set them. */
export type DefaultEdgeOptions = Pick<KGraphEdge, 'type' | 'anchor' | 'path' | 'animated'>;

export interface KGraphConnection {
    source: string;
    target: string;
    sourceHandle?: string;
    targetHandle?: string;
}

// ============================================================================
// Changes (mirrors ReactFlow's change system for easy migration)
// ============================================================================

export type NodeChange =
    | { type: 'position'; id: string; position?: XY; dragging: boolean }
    | { type: 'select'; id: string; selected: boolean }
    | { type: 'remove'; id: string }
    | { type: 'add'; item: KGraphNode }
    | { type: 'dimensions'; id: string; dimensions: { width: number; height: number } };

export type EdgeChange =
    | { type: 'select'; id: string; selected: boolean }
    | { type: 'remove'; id: string }
    | { type: 'add'; item: KGraphEdge }
    /**
     * Merge `patch` into the edge (path type, anchor, waypoints, …).
     * `dragging` is true for the frames of a pivot drag or an animated move,
     * and false on the last one, so a history can make the gesture one entry.
     */
    | { type: 'update'; id: string; patch: Partial<Omit<KGraphEdge, 'id'>>; dragging?: boolean };

// ============================================================================
// Viewport
// ============================================================================

export interface KGraphViewport {
    x: number;
    y: number;
    zoom: number;
}

export interface FitViewOptions {
    /** Fraction of the container left empty on each side (default 0.2). */
    padding?: number;
    /** Frame only these node ids (default: every visible node). */
    nodes?: string[];
    /** Cap the resulting zoom (default: the canvas maxZoom). */
    maxZoom?: number;
    /** Glide to the new viewport over this many milliseconds (default 0: jump). */
    duration?: number;
}

// ============================================================================
// Layout
// ============================================================================

/** Direction the layers of an auto-layout flow: top→bottom, left→right, … */
export type LayoutDirection = 'TB' | 'BT' | 'LR' | 'RL';

export interface LayoutOptions {
    /** Flow direction (default `'TB'`). */
    direction?: LayoutDirection;
    /** Gap between neighbours within a layer (default 40). */
    nodeGap?: number;
    /** Gap between layers (default 80). */
    layerGap?: number;
    /** Gap between disconnected components (default 80). */
    componentGap?: number;
    /** Top-left of the laid-out graph (default `{ x: 0, y: 0 }`). */
    origin?: XY;
    /** Crossing-reduction sweeps (default 12). */
    iterations?: number;
    /**
     * Give edges that span several layers waypoints through the gaps, so they
     * route between nodes instead of through them (default true).
     */
    routeEdges?: boolean;
}

/** A node as a layout sees it: its id, its measured size, and the node it sits in. */
export interface LayoutNode {
    id: string;
    width: number;
    height: number;
    /** Set for children of a compound node (see `KGraphNode.parentId`). */
    parentId?: string;
}

export interface LayoutEdge {
    id: string;
    source: string;
    target: string;
}

export interface GraphLayout {
    /** Top-left of every node. */
    positions: Record<string, XY>;
    /** Pivots for edges that need them (an edge left out keeps no pivots). */
    waypoints: Record<string, XY[]>;
    /** New sizes, for nodes whose size the layout decides (compound parents). */
    sizes?: Record<string, { width: number; height: number }>;
    width: number;
    height: number;
}

/**
 * Any layout algorithm: sized nodes and edges in, positions out. The
 * built-in is `layoutGraph` (layered, compound-aware via `layoutCompound`);
 * `@quantumwake/kgraph-extended` adds force, radial, tree, circle and grid.
 */
export type LayoutFunction<O extends LayoutOptions = LayoutOptions> =
    (nodes: LayoutNode[], edges: LayoutEdge[], options: O) => GraphLayout;

export interface OrganizeOptions extends LayoutOptions {
    /** Frame the result afterwards (default true). */
    fitView?: boolean;
    /** Leave these nodes out of the layout (e.g. frames whose position is derived). */
    ignore?: (node: KGraphNode) => boolean;
    /** The algorithm (default: layered, compound-aware when any node has a `parentId`). */
    layout?: LayoutFunction<any>;
    /** Glide nodes (and the viewport) to the result: `true` for 400ms, or a duration in ms. */
    animate?: boolean | number;
    /** Extra options for a custom `layout`. */
    [option: string]: unknown;
}

export interface MoveNodesOptions {
    /** Glide over this many milliseconds (default 0: jump). */
    duration?: number;
    /** Edge pivots to set when the move ends (`undefined` clears an edge's). */
    waypoints?: Record<string, XY[] | undefined>;
}

// ============================================================================
// Component props
// ============================================================================

export interface NodeComponentProps {
    id: string;
    data: Record<string, any>;
    selected: boolean;
    type: string;
    /** The node's `width` / `height`, when set — a layout may size compound parents. */
    width?: number;
    height?: number;
}

export interface EdgeComponentProps {
    id: string;
    source: string;
    target: string;
    sourceX: number;
    sourceY: number;
    targetX: number;
    targetY: number;
    sourcePosition: HandlePosition;
    targetPosition: HandlePosition;
    selected: boolean;
    /** Resolved path shape — pass straight to `getEdgePath`. */
    path: EdgePathType;
    waypoints?: XY[];
    data?: Record<string, any>;
    animated?: boolean;
    style?: React.CSSProperties;
}

export interface HandleProps {
    id: string;
    type: HandleType;
    position: HandlePosition;
    /** The handle's name: its tooltip, and what keyboard-connect messages call it (default: its id). */
    label?: string;
    style?: React.CSSProperties;
    className?: string;
}

// ============================================================================
// Context menu
// ============================================================================

export type ContextMenuItem =
    | {
        type?: 'item';
        label: string;
        onSelect: () => void;
        icon?: React.ReactNode;
        /** Hint shown at the right, e.g. "⌫". */
        shortcut?: string;
        /** Renders a check mark (radio-style choices). */
        checked?: boolean;
        disabled?: boolean;
        danger?: boolean;
    }
    | { type: 'separator' }
    | { type: 'label'; label: string };

/** What was right-clicked, and where (canvas coordinates). */
export type ContextMenuTarget =
    | { kind: 'pane'; position: XY }
    | { kind: 'node'; node: KGraphNode; position: XY }
    | { kind: 'edge'; edge: KGraphEdge; position: XY };

/**
 * Builds the menu for a target. `defaults` are the canvas's built-in items —
 * return them, extend them or replace them; return null (or `[]`) to leave the
 * target to the browser's own menu.
 */
export type ContextMenuBuilder = (
    target: ContextMenuTarget,
    defaults: ContextMenuItem[],
) => ContextMenuItem[] | null | undefined;

// ============================================================================
// Canvas props
// ============================================================================

export interface KGraphCanvasProps {
    nodes: KGraphNode[];
    edges: KGraphEdge[];
    onNodesChange?: (changes: NodeChange[]) => void;
    onEdgesChange?: (changes: EdgeChange[]) => void;
    onConnect?: (connection: KGraphConnection) => void;
    /** Veto a connection before `onConnect` fires. */
    isValidConnection?: (connection: KGraphConnection) => boolean;
    /**
     * Why `isValidConnection` refused a connection, in words — read out to a
     * keyboard user who chose that target (default: a general message).
     */
    connectionRefusalReason?: (connection: KGraphConnection) => string | null | undefined;
    onNodeClick?: (event: React.MouseEvent, node: KGraphNode) => void;
    onEdgeClick?: (event: React.MouseEvent, edge: KGraphEdge) => void;
    onPaneClick?: (event: React.MouseEvent) => void;
    /** Pointer enters / leaves a node or an edge — for hover focus, tooltips, highlighting. */
    onNodeMouseEnter?: (event: React.MouseEvent, node: KGraphNode) => void;
    onNodeMouseLeave?: (event: React.MouseEvent, node: KGraphNode) => void;
    onEdgeMouseEnter?: (event: React.MouseEvent, edge: KGraphEdge) => void;
    onEdgeMouseLeave?: (event: React.MouseEvent, edge: KGraphEdge) => void;
    /** Call `event.preventDefault()` to suppress the built-in menu for this target. */
    onNodeContextMenu?: (event: React.MouseEvent, node: KGraphNode) => void;
    onEdgeContextMenu?: (event: React.MouseEvent, edge: KGraphEdge) => void;
    onPaneContextMenu?: (event: React.MouseEvent) => void;
    onDrop?: (event: React.DragEvent, position: XY) => void;
    onDragOver?: (event: React.DragEvent) => void;
    nodeTypes?: Record<string, React.ComponentType<NodeComponentProps>>;
    edgeTypes?: Record<string, React.ComponentType<EdgeComponentProps>>;
    /** Applied to every edge that does not set the field itself. */
    defaultEdgeOptions?: DefaultEdgeOptions;
    /**
     * Built-in right-click menu: `true` for the defaults, a builder to extend
     * or replace them per target (default off).
     */
    contextMenu?: boolean | ContextMenuBuilder;
    /** Options for `organize()` and the built-in "organize" commands. */
    layoutOptions?: OrganizeOptions;
    /** Drag waypoints of a selected edge; double-click an edge to add one (default true). */
    waypointsEditable?: boolean;
    snapToGrid?: boolean;
    snapGrid?: [number, number];
    panOnDrag?: boolean;
    zoomOnScroll?: boolean;
    nodesDraggable?: boolean;
    nodesConnectable?: boolean;
    elementsSelectable?: boolean;
    /** Delete/Backspace removes the selection, Mod+A selects all, Escape clears (default true). */
    keyboardShortcuts?: boolean;
    /**
     * Use the graph without a pointer (default true): nodes are focusable
     * rows of a grid (one Tab stop, arrow keys / Home / End move in reading
     * order), Enter / Space select, Shift + arrow moves by one grid step, C
     * starts a connection (arrows choose the target, Enter connects, Escape
     * stops), with messages in a polite live region.
     */
    keyboardNavigation?: boolean;
    /** The accessible name of the graph (default "Graph"). */
    ariaLabel?: string;
    /** A node's name in keyboard messages (default: `ariaLabel`, `data.label`, then its content). */
    nodeLabel?: (node: KGraphNode) => string;
    /** Frame the graph once its nodes are measured; pass options to tune it. */
    fitView?: boolean | FitViewOptions;
    showMiniMap?: boolean;
    /**
     * Colours for the minimap, for a host whose theme is not the library's
     * default dark. Without this a themed app gets a dark slab in the
     * corner of a light canvas, and its only way out is to hide a feature
     * it wants (statefs.ai's overview, 2026-09-25).
     */
    miniMap?: MiniMapTheme;
    showBackground?: boolean;
    backgroundGap?: number;
    /**
     * Colour of the background dots. The default (white at 15%) suits the
     * library's dark canvas and is invisible on a light one, so a themed
     * host needs to say. NOT the canvas's own background — that is `style`.
     */
    dotColor?: string;
    minZoom?: number;
    maxZoom?: number;
    theme?: Partial<KGraphTheme>;
    className?: string;
    style?: React.CSSProperties;
    children?: React.ReactNode;
}

/** The minimap's colours. Every field falls back to the library default. */
export interface MiniMapTheme {
    backgroundColor?: string;
    borderColor?: string;
    maskColor?: string;
    nodeColor?: string | ((node: KGraphNode) => string);
}

// ============================================================================
// Theme
// ============================================================================

export interface KGraphTheme {
    /** Canvas background. */
    background: string;
    grid: string;
    /** Edges, arrows, the connection line and source handles. */
    accent: string;
    /** Hovered / selected accent. */
    accentStrong: string;
    /** Target handles. */
    accentMuted: string;
    nodeBackground: string;
    nodeText: string;
    /** Menus and the minimap. */
    surface: string;
    surfaceBorder: string;
    surfaceHover: string;
    text: string;
    textMuted: string;
    danger: string;
    /** A good outcome (e.g. a status "succeeded"). Optional: falls back to the default theme. */
    success?: string;
    /** Needs attention (e.g. a status "stopped" or "invalid"). Optional: falls back to the default theme. */
    warning?: string;
    fontFamily: string;
}

// ============================================================================
// Context
// ============================================================================

export interface KGraphContextValue {
    viewport: KGraphViewport;
    setViewport: React.Dispatch<React.SetStateAction<KGraphViewport>>;
    screenToCanvasPosition: (screenX: number, screenY: number) => XY;
    canvasToScreenPosition: (canvasX: number, canvasY: number) => XY;
    fitView: (options?: FitViewOptions) => void;
    zoomIn: () => void;
    zoomOut: () => void;
    zoomTo: (level: number) => void;
    /** Lay the graph out (layered DAG) and apply it through `onNodesChange` / `onEdgesChange`. */
    organize: (options?: OrganizeOptions) => void;
    /**
     * Move nodes to new positions through `onNodesChange` — at once, or
     * gliding over `duration` ms. A new move cancels one in flight.
     */
    moveNodes: (positions: Record<string, XY>, options?: MoveNodesOptions) => void;
    /** A node's rect in canvas coordinates, using its measured size. */
    getNodeRect: (nodeId: string) => Rect | undefined;
    getHandlePosition: (nodeId: string, handleId: string) => HandleInfo | undefined;
    getAllHandles: () => Map<string, HandleInfo>;
    containerRef: React.RefObject<HTMLDivElement | null>;
    nodes: KGraphNode[];
    edges: KGraphEdge[];
}
