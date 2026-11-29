import type { HandlePosition, HandleType, KGraphNode, Rect, XY } from '../types';

/**
 * node — what the canvas measures about a rendered node: its size and where
 * its handles sit, RELATIVE to the node's top-left. Positions are relative so
 * a drag moves a node's anchors without re-measuring anything.
 */
export interface HandleGeometry {
    id: string;
    type: HandleType;
    position: HandlePosition;
    /** Handle centre, relative to the node's top-left. */
    x: number;
    y: number;
}

export interface NodeGeometry {
    width: number;
    height: number;
    handles: HandleGeometry[];
}

/** A node placed on the canvas: its rect plus its handles in canvas coordinates. */
export interface NodeBox extends Rect {
    id: string;
    handles: HandleGeometry[];
}

/** Size used before a node has been measured and when the host gave none. */
export const FALLBACK_SIZE = { width: 200, height: 100 } as const;

/** Outward unit normal of each side. */
export const SIDE_NORMAL: Record<HandlePosition, XY> = {
    top: { x: 0, y: -1 },
    right: { x: 1, y: 0 },
    bottom: { x: 0, y: 1 },
    left: { x: -1, y: 0 },
};

export const isHorizontal = (p: HandlePosition): boolean => p === 'left' || p === 'right';

/** The node's rect + absolute handles: measured size first, then the host's, then a fallback. */
export function nodeBox(node: KGraphNode, geometry?: NodeGeometry): NodeBox {
    const width = geometry?.width || node.width || FALLBACK_SIZE.width;
    const height = geometry?.height || node.height || FALLBACK_SIZE.height;
    const handles = (geometry?.handles ?? []).map((h) => ({
        ...h,
        x: node.position.x + h.x,
        y: node.position.y + h.y,
    }));
    return { id: node.id, x: node.position.x, y: node.position.y, width, height, handles };
}

export function center(r: Rect): XY {
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
}

/**
 * Legacy handle-id convention, used only when a fixed handle is not
 * registered: `*-1` top, `*-2` left, `*-3` right, `*-4` bottom.
 */
export function handleIdToPosition(handleId: string | undefined, fallback: HandlePosition): HandlePosition {
    switch (handleId?.split('-')[1]) {
        case '1': return 'top';
        case '2': return 'left';
        case '3': return 'right';
        case '4': return 'bottom';
        default: return fallback;
    }
}

/** The midpoint of one side of a rect. */
export function sideMidpoint(r: Rect, side: HandlePosition): XY {
    switch (side) {
        case 'top': return { x: r.x + r.width / 2, y: r.y };
        case 'bottom': return { x: r.x + r.width / 2, y: r.y + r.height };
        case 'left': return { x: r.x, y: r.y + r.height / 2 };
        case 'right': return { x: r.x + r.width, y: r.y + r.height / 2 };
    }
}

/** Rects for a set of nodes, e.g. as routing obstacles (`skip` ids left out). */
export function nodeRects(
    nodes: Array<Pick<KGraphNode, 'id' | 'position' | 'width' | 'height' | 'hidden'>>,
    skip: string[] = [],
): Rect[] {
    const out: Rect[] = [];
    for (const n of nodes) {
        if (n.hidden || skip.includes(n.id)) continue;
        out.push({ x: n.position.x, y: n.position.y, width: n.width || FALLBACK_SIZE.width, height: n.height || FALLBACK_SIZE.height });
    }
    return out;
}
