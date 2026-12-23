// ── Canvas ──────────────────────────────────────────────────────────────────
export { default as KGraphCanvas } from './core/KGraphCanvas';
export { KGraphProvider, useKGraphContext } from './core/KGraphProvider';
export { default as useKGraph } from './core/useKGraph';
export { applyNodeChanges, applyEdgeChanges } from './core/applyChanges';
export { defaultTheme, useKGraphTheme } from './theme';

// ── Nodes ───────────────────────────────────────────────────────────────────
export { default as Handle } from './nodes/Handle';
export { useNodeId } from './nodes/NodeContext';
export { default as CollapsibleGroupNode } from './nodes/GroupNode';
export type { GroupNodeData } from './nodes/GroupNode';

// ── Edges ───────────────────────────────────────────────────────────────────
export { default as EdgeLabel } from './edges/EdgeLabel';
export { default as LabeledEdge } from './edges/LabeledEdge';
export type { LabeledEdgeData, LabelMode } from './edges/LabeledEdge';

// ── Geometry ────────────────────────────────────────────────────────────────
export {
    getEdgePath, getBezierPath, getStraightPath, getStepPath, getSmoothStepPath,
    getPolylinePath, getSplinePath,
} from './geometry/paths';
export type { PathResult, EdgePathParams } from './geometry/paths';
export { resolveEdgeEnds, floatingAnchor } from './geometry/anchors';
export type { EdgeEnds } from './geometry/anchors';
export { insertWaypoint, removeWaypoint, moveWaypoint } from './geometry/waypoints';
export { routeEdge } from './geometry/routing';
export type { Route, RouteOptions } from './geometry/routing';
export { nodeRects } from './geometry/node';

// ── Layout ──────────────────────────────────────────────────────────────────
export { layoutGraph } from './layout/layered';
export { layoutCompound } from './layout/compound';
export type { CompoundOptions } from './layout/compound';
export { tween, easeInOutCubic } from './core/tween';
export { layoutBands } from './layout/bands';
export type { BandItem, BandSpec, BandLayout, BandLayoutOptions, PlacedBand } from './layout/bands';
export { usePersistedPositions, applyPositions, loadPositions, savePositions } from './layout/positions';
export type { Positions, ParentOf, PersistedPositions } from './layout/positions';

// ── History (undo / redo) ───────────────────────────────────────────────────
export { createGraphHistory } from './history/history';
export type {
    GraphHistory, GraphHistoryOptions, GraphState, HistoryEntry, HistoryEntryKind, HistoryOp, UpdateOptions,
} from './history/history';
export { useGraphHistory, historyShortcut } from './history/useGraphHistory';
export type { UseGraphHistoryResult, UseGraphHistoryOptions, HistoryShortcutOptions, HistoryAction } from './history/useGraphHistory';

// ── Palette (drag a node kind onto the canvas) ──────────────────────────────
export { NodePalette } from './palette/NodePalette';
export type { NodePaletteProps, PaletteItem } from './palette/NodePalette';
export { NODE_DRAG_TYPE, NODE_DRAG_MAX_LENGTH, setNodeDrag, hasNodeDrag, readNodeDrag, useNodeDrop } from './palette/drag';
export type { NodeDragPayload, NodeDragRefusal, NodeDragResult, UseNodeDropOptions } from './palette/drag';

// ── UI ──────────────────────────────────────────────────────────────────────
export { default as ContextMenu } from './ui/ContextMenu';
export type { ContextMenuProps } from './ui/ContextMenu';

// ── Types ───────────────────────────────────────────────────────────────────
export type {
    XY,
    Rect,
    KGraphNode,
    KGraphEdge,
    KGraphConnection,
    KGraphViewport,
    KGraphCanvasProps,
    KGraphContextValue,
    KGraphTheme,
    MiniMapTheme,
    DefaultEdgeOptions,
    FitViewOptions,
    NodeChange,
    EdgeChange,
    NodeComponentProps,
    EdgeComponentProps,
    HandleProps,
    HandlePosition,
    HandleType,
    HandleInfo,
    AnchorMode,
    EdgeAnchor,
    EdgePathType,
    LayoutDirection,
    LayoutOptions,
    LayoutNode,
    LayoutEdge,
    LayoutFunction,
    GraphLayout,
    OrganizeOptions,
    MoveNodesOptions,
    ContextMenuItem,
    ContextMenuTarget,
    ContextMenuBuilder,
} from './types';
