import type { AnchorMode, EdgeAnchor, HandlePosition, HandleType, Rect, XY } from '../types';
import {
    type HandleGeometry, type NodeBox,
    SIDE_NORMAL, center, handleIdToPosition, sideMidpoint,
} from './node';

/**
 * anchors — where each end of an edge attaches.
 *
 *   fixed     the named handle (legacy default ids: source-4 / target-1)
 *   auto      the node's handle that best faces the other end
 *   floating  the point on the node's outline on the line toward the other end
 *
 * "The other end" is the first/last waypoint when the edge has any, else the
 * other end's resolved anchor, else the other node's centre. When both ends
 * are `auto` the pair is chosen together, so the two handles face each other.
 */
export interface Anchor extends XY {
    position: HandlePosition;
}

export interface EdgeEnds {
    sourceX: number;
    sourceY: number;
    sourcePosition: HandlePosition;
    targetX: number;
    targetY: number;
    targetPosition: HandlePosition;
}

export interface ResolveEndsInput {
    source: NodeBox;
    target: NodeBox;
    sourceHandle?: string;
    targetHandle?: string;
    anchor?: EdgeAnchor;
    waypoints?: XY[];
}

const LEGACY_HANDLE: Record<HandleType, string> = { source: 'source-4', target: 'target-1' };
const LEGACY_SIDE: Record<HandleType, HandlePosition> = { source: 'bottom', target: 'top' };

/** Per-end modes from an edge's `anchor` (missing ends are `fixed`). */
export function anchorModes(anchor: EdgeAnchor | undefined): { source: AnchorMode; target: AnchorMode } {
    if (!anchor) return { source: 'fixed', target: 'fixed' };
    if (typeof anchor === 'string') return { source: anchor, target: anchor };
    return { source: anchor.source ?? 'fixed', target: anchor.target ?? 'fixed' };
}

/** cos of the angle between a side's outward normal and the direction from → to. */
function facing(side: HandlePosition, from: XY, to: XY): number {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const len = Math.hypot(dx, dy);
    if (len === 0) return 1;
    const n = SIDE_NORMAL[side];
    return (n.x * dx + n.y * dy) / len;
}

// Distance, stretched up to 3× as the handle turns away from where it points.
function handleCost(h: HandleGeometry, toward: XY): number {
    return Math.hypot(toward.x - h.x, toward.y - h.y) * (2 - facing(h.position, h, toward));
}

function pairCost(a: HandleGeometry, b: HandleGeometry): number {
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    return d * ((2 - facing(a.position, a, b)) + (2 - facing(b.position, b, a))) / 2;
}

const toAnchor = (h: HandleGeometry): Anchor => ({ x: h.x, y: h.y, position: h.position });

function candidates(box: NodeBox, type: HandleType): HandleGeometry[] {
    return box.handles.filter((h) => h.type === type);
}

export function fixedAnchor(box: NodeBox, handleId: string | undefined, type: HandleType): Anchor {
    const id = handleId ?? LEGACY_HANDLE[type];
    const h = box.handles.find((x) => x.id === id);
    if (h) return toAnchor(h);
    // Not measured (yet): the side the id names, at its midpoint.
    const side = handleIdToPosition(handleId, LEGACY_SIDE[type]);
    return { ...sideMidpoint(box, side), position: side };
}

/** The handle of `type` that best faces `toward`; undefined when the node has none. */
export function autoAnchor(box: NodeBox, type: HandleType, toward: XY): Anchor | undefined {
    let best: HandleGeometry | undefined;
    let bestCost = Infinity;
    for (const h of candidates(box, type)) {
        const c = handleCost(h, toward);
        if (c < bestCost) {
            bestCost = c;
            best = h;
        }
    }
    return best && toAnchor(best);
}

/** The point on `box`'s outline where the ray from its centre toward `toward` leaves it. */
export function floatingAnchor(box: Rect, toward: XY): Anchor {
    const c = center(box);
    const dx = toward.x - c.x;
    const dy = toward.y - c.y;
    if (dx === 0 && dy === 0) return { ...sideMidpoint(box, 'bottom'), position: 'bottom' };

    const sx = dx === 0 ? Infinity : box.width / 2 / Math.abs(dx);
    const sy = dy === 0 ? Infinity : box.height / 2 / Math.abs(dy);
    const s = Math.min(sx, sy);
    const position: HandlePosition = sx < sy ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'bottom' : 'top');
    return { x: c.x + dx * s, y: c.y + dy * s, position };
}

export function resolveEdgeEnds(input: ResolveEndsInput): EdgeEnds {
    const { source, target, waypoints } = input;
    const modes = anchorModes(input.anchor);
    const firstPivot = waypoints?.[0];
    const lastPivot = waypoints?.[waypoints.length - 1];

    let s: Anchor | undefined = modes.source === 'fixed' ? fixedAnchor(source, input.sourceHandle, 'source') : undefined;
    let t: Anchor | undefined = modes.target === 'fixed' ? fixedAnchor(target, input.targetHandle, 'target') : undefined;

    // auto ↔ auto with nothing in between: choose the pair together.
    if (modes.source === 'auto' && modes.target === 'auto' && !firstPivot) {
        let bestCost = Infinity;
        for (const a of candidates(source, 'source')) {
            for (const b of candidates(target, 'target')) {
                const c = pairCost(a, b);
                if (c < bestCost) {
                    bestCost = c;
                    s = toAnchor(a);
                    t = toAnchor(b);
                }
            }
        }
    }
    if (!s && modes.source === 'auto') s = autoAnchor(source, 'source', firstPivot ?? t ?? center(target));
    if (!t && modes.target === 'auto') t = autoAnchor(target, 'target', lastPivot ?? s ?? center(source));

    // floating — and `auto` on a node without handles of that type.
    if (!s) s = floatingAnchor(source, firstPivot ?? t ?? center(target));
    if (!t) t = floatingAnchor(target, lastPivot ?? s);

    return {
        sourceX: s.x, sourceY: s.y, sourcePosition: s.position,
        targetX: t.x, targetY: t.y, targetPosition: t.position,
    };
}
