import type {
    AnchorMode, ContextMenuItem, ContextMenuTarget, DefaultEdgeOptions, EdgePathType,
    FitViewOptions, KGraphEdge, LayoutDirection, OrganizeOptions, XY,
} from '../types';

/** What the default menu can do — implemented by the canvas. */
export interface MenuCommands {
    fitView: (options?: FitViewOptions) => void;
    zoomIn: () => void;
    zoomOut: () => void;
    organize: (options?: OrganizeOptions) => void;
    selectAll: () => void;
    remove: (nodeIds: string[], edgeIds: string[]) => void;
    updateEdge: (id: string, patch: Partial<Omit<KGraphEdge, 'id'>>) => void;
    addWaypoint: (edge: KGraphEdge, point: XY) => void;
    /** The host handles node / edge changes. */
    canEditNodes: boolean;
    canEditEdges: boolean;
    defaultEdgeOptions?: DefaultEdgeOptions;
}

const PATHS: Array<[EdgePathType, string]> = [
    ['bezier', 'Curve'],
    ['straight', 'Straight'],
    ['step', 'Step'],
    ['smoothstep', 'Smooth step'],
];

const ANCHORS: Array<[AnchorMode, string]> = [
    ['fixed', 'Fixed handles'],
    ['auto', 'Best-facing handles'],
    ['floating', 'Floating'],
];

const DIRECTIONS: Array<[LayoutDirection, string]> = [
    ['TB', 'Top to bottom'],
    ['LR', 'Left to right'],
];

const MOD = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.userAgent) ? '⌘' : 'Ctrl+';

function edgeItems(edge: KGraphEdge, position: XY, c: MenuCommands): ContextMenuItem[] {
    if (!c.canEditEdges) return [];
    const path = edge.path ?? c.defaultEdgeOptions?.path ?? 'bezier';
    const anchor = edge.anchor ?? c.defaultEdgeOptions?.anchor ?? 'fixed';
    const pivots = edge.waypoints?.length ?? 0;
    return [
        { type: 'label', label: 'Path' },
        ...PATHS.map(([value, label]): ContextMenuItem => ({
            label, checked: path === value, onSelect: () => c.updateEdge(edge.id, { path: value }),
        })),
        { type: 'label', label: 'Anchors' },
        ...ANCHORS.map(([value, label]): ContextMenuItem => ({
            label, checked: anchor === value, onSelect: () => c.updateEdge(edge.id, { anchor: value }),
        })),
        { type: 'separator' },
        { label: 'Add pivot here', icon: '+', onSelect: () => c.addWaypoint(edge, position) },
        {
            label: pivots ? `Clear pivots (${pivots})` : 'Clear pivots',
            disabled: !pivots,
            onSelect: () => c.updateEdge(edge.id, { waypoints: undefined }),
        },
        { type: 'separator' },
        { label: 'Delete edge', danger: true, shortcut: '⌫', onSelect: () => c.remove([], [edge.id]) },
    ];
}

/** The canvas's built-in items for a right-clicked target. */
export function defaultMenuItems(target: ContextMenuTarget, c: MenuCommands): ContextMenuItem[] {
    switch (target.kind) {
        case 'edge':
            return edgeItems(target.edge, target.position, c);
        case 'node':
            return [
                { label: 'Focus', icon: '◎', onSelect: () => c.fitView({ nodes: [target.node.id], maxZoom: 1.5, padding: 0.3 }) },
                ...(c.canEditNodes
                    ? [
                        { type: 'separator' } as const,
                        { label: 'Delete node', danger: true, shortcut: '⌫', onSelect: () => c.remove([target.node.id], []) },
                    ]
                    : []),
            ];
        case 'pane':
            return [
                { label: 'Fit view', icon: '⤢', onSelect: () => c.fitView() },
                { label: 'Zoom in', icon: '+', onSelect: c.zoomIn },
                { label: 'Zoom out', icon: '−', onSelect: c.zoomOut },
                ...(c.canEditNodes
                    ? [
                        { type: 'separator' } as const,
                        { type: 'label', label: 'Organize' } as const,
                        ...DIRECTIONS.map(([direction, label]): ContextMenuItem => ({
                            label, icon: direction === 'TB' ? '↓' : '→', onSelect: () => c.organize({ direction }),
                        })),
                    ]
                    : []),
                { type: 'separator' },
                { label: 'Select all', shortcut: `${MOD}A`, onSelect: c.selectAll },
            ];
    }
}
