import type { EdgePathType, HandlePosition, XY } from '../types';
import { SIDE_NORMAL, isHorizontal } from './node';

/**
 * paths — SVG path strings for edges. Every builder returns the same tuple as
 * ReactFlow's: [path, labelX, labelY, offsetX, offsetY], so custom edges can
 * swap one for another. `getEdgePath` picks the builder from the edge's
 * `path` type and threads its waypoints through.
 */
export type PathResult = [path: string, labelX: number, labelY: number, offsetX: number, offsetY: number];

export interface EndpointParams {
    sourceX: number;
    sourceY: number;
    sourcePosition?: HandlePosition;
    targetX: number;
    targetY: number;
    targetPosition?: HandlePosition;
}

export interface EdgePathParams extends EndpointParams {
    /** Shape (default `'bezier'`). */
    path?: EdgePathType;
    /** Pivots the path passes through, in order. */
    waypoints?: XY[];
    /** Bezier curvature (default 0.25). */
    curvature?: number;
    /** Corner radius for `smoothstep` and rounded polylines (default 8). */
    borderRadius?: number;
    /** How far a step path runs straight out of a handle before turning (default 20). */
    offset?: number;
}

const result = (path: string, label: XY, source: XY): PathResult =>
    [path, label.x, label.y, Math.abs(label.x - source.x), Math.abs(label.y - source.y)];

const fmt = (n: number) => Math.round(n * 100) / 100;
const pt = (p: XY) => `${fmt(p.x)},${fmt(p.y)}`;

// ============================================================================
// Bezier (ReactFlow-compatible)
// ============================================================================

/**
 * ReactFlow-compatible control offset: half the distance when the other end
 * lies in the handle's direction, a gentle loop when it lies behind.
 */
function calculateControlOffset(distance: number, curvature: number): number {
    return distance >= 0 ? 0.5 * distance : curvature * 25 * Math.sqrt(-distance);
}

export function getControlWithCurvature(
    pos: HandlePosition, x1: number, y1: number, x2: number, y2: number, c: number,
): [number, number] {
    switch (pos) {
        case 'left': return [x1 - calculateControlOffset(x1 - x2, c), y1];
        case 'right': return [x1 + calculateControlOffset(x2 - x1, c), y1];
        case 'top': return [x1, y1 - calculateControlOffset(y1 - y2, c)];
        case 'bottom': return [x1, y1 + calculateControlOffset(y2 - y1, c)];
    }
}

/** A cubic bezier with directional control points — curves identical to ReactFlow's. */
export function getBezierPath({
    sourceX, sourceY, sourcePosition = 'bottom',
    targetX, targetY, targetPosition = 'top',
    curvature = 0.25,
}: EndpointParams & { curvature?: number }): PathResult {
    const [c1x, c1y] = getControlWithCurvature(sourcePosition, sourceX, sourceY, targetX, targetY, curvature);
    const [c2x, c2y] = getControlWithCurvature(targetPosition, targetX, targetY, sourceX, sourceY, curvature);
    const path = `M${sourceX},${sourceY} C${c1x},${c1y} ${c2x},${c2y} ${targetX},${targetY}`;
    // The curve at t = 0.5.
    const label = {
        x: sourceX * 0.125 + c1x * 0.375 + c2x * 0.375 + targetX * 0.125,
        y: sourceY * 0.125 + c1y * 0.375 + c2y * 0.375 + targetY * 0.125,
    };
    return result(path, label, { x: sourceX, y: sourceY });
}

// ============================================================================
// Polylines
// ============================================================================

/** Drop repeated points and points in the middle of a straight run. */
export function simplify(points: XY[]): XY[] {
    const out: XY[] = [];
    for (const p of points) {
        const last = out[out.length - 1];
        if (last && Math.abs(last.x - p.x) < 0.5 && Math.abs(last.y - p.y) < 0.5) continue;
        if (out.length >= 2) {
            const a = out[out.length - 2];
            const cross = (last.x - a.x) * (p.y - a.y) - (last.y - a.y) * (p.x - a.x);
            const forward = (last.x - a.x) * (p.x - last.x) + (last.y - a.y) * (p.y - last.y) >= 0;
            if (Math.abs(cross) < 0.5 && forward) out.pop();
        }
        out.push(p);
    }
    return out;
}

/** The point halfway along a polyline. */
export function halfway(points: XY[]): XY {
    if (points.length === 1) return points[0];
    let total = 0;
    for (let i = 1; i < points.length; i++) total += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
    let remaining = total / 2;
    for (let i = 1; i < points.length; i++) {
        const a = points[i - 1];
        const b = points[i];
        const len = Math.hypot(b.x - a.x, b.y - a.y);
        if (len >= remaining && len > 0) {
            const t = remaining / len;
            return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
        }
        remaining -= len;
    }
    return points[points.length - 1];
}

/** A polyline as an SVG path; `radius` > 0 rounds every pivot. */
export function polylinePath(points: XY[], radius = 0): string {
    if (points.length < 2) return '';
    let d = `M${pt(points[0])}`;
    for (let i = 1; i < points.length - 1; i++) {
        const p = points[i - 1];
        const c = points[i];
        const n = points[i + 1];
        const inLen = Math.hypot(c.x - p.x, c.y - p.y);
        const outLen = Math.hypot(n.x - c.x, n.y - c.y);
        const r = Math.min(radius, inLen / 2, outLen / 2);
        if (r <= 0 || inLen === 0 || outLen === 0) {
            d += ` L${pt(c)}`;
            continue;
        }
        const a = { x: c.x - ((c.x - p.x) / inLen) * r, y: c.y - ((c.y - p.y) / inLen) * r };
        const b = { x: c.x + ((n.x - c.x) / outLen) * r, y: c.y + ((n.y - c.y) / outLen) * r };
        d += ` L${pt(a)} Q${pt(c)} ${pt(b)}`;
    }
    d += ` L${pt(points[points.length - 1])}`;
    return d;
}

/** Straight segments through `points` (the ends included). */
export function getPolylinePath(points: XY[], radius = 0): PathResult {
    const line = simplify(points);
    return result(polylinePath(line, radius), halfway(line), points[0]);
}

export function getStraightPath({ sourceX, sourceY, targetX, targetY }: EndpointParams): PathResult {
    return getPolylinePath([{ x: sourceX, y: sourceY }, { x: targetX, y: targetY }]);
}

// ============================================================================
// Orthogonal (step / smoothstep)
// ============================================================================

const transpose = (p: XY): XY => ({ x: p.y, y: p.x });
const TRANSPOSED: Record<HandlePosition, HandlePosition> = { left: 'top', right: 'bottom', top: 'left', bottom: 'right' };

const add = (p: XY, side: HandlePosition, d: number): XY => ({
    x: p.x + SIDE_NORMAL[side].x * d,
    y: p.y + SIDE_NORMAL[side].y * d,
});

/**
 * Orthogonal points from a handle on `sp` to one on `tp`. Written for a
 * horizontal source; a vertical source is solved transposed.
 */
function stepPoints(S: XY, sp: HandlePosition, T: XY, tp: HandlePosition, offset: number): XY[] {
    if (!isHorizontal(sp)) {
        return stepPoints(transpose(S), TRANSPOSED[sp], transpose(T), TRANSPOSED[tp], offset).map(transpose);
    }
    const ns = SIDE_NORMAL[sp];
    const nt = SIDE_NORMAL[tp];
    const s1 = add(S, sp, offset);
    const t1 = add(T, tp, offset);

    if (isHorizontal(tp)) {
        // Facing each other with room between: one vertical channel in the middle.
        if (ns.x === -nt.x && (T.x - S.x) * ns.x > 0) {
            const mx = (S.x + T.x) / 2;
            return [S, { x: mx, y: S.y }, { x: mx, y: T.y }, T];
        }
        // Same side: run out past both, then across.
        if (ns.x === nt.x) {
            const x = ns.x > 0 ? Math.max(s1.x, t1.x) : Math.min(s1.x, t1.x);
            return [S, { x, y: S.y }, { x, y: T.y }, T];
        }
        // Facing each other but overlapping: an S through the middle row.
        const my = (S.y + T.y) / 2;
        return [S, s1, { x: s1.x, y: my }, { x: t1.x, y: my }, t1, T];
    }

    // Horizontal source, vertical target: one elbow when it leaves and arrives cleanly.
    const elbow = { x: T.x, y: S.y };
    if ((elbow.x - S.x) * ns.x > 0 && (elbow.y - T.y) * nt.y > 0) return [S, elbow, T];
    return [S, s1, { x: s1.x, y: t1.y }, t1, T];
}

/** Make consecutive points axis-aligned, leaving the source along its own axis. */
function orthogonalize(points: XY[], sourcePosition: HandlePosition): XY[] {
    const out: XY[] = [points[0]];
    let horizontalFirst = isHorizontal(sourcePosition);
    for (let i = 1; i < points.length; i++) {
        const a = out[out.length - 1];
        const b = points[i];
        if (Math.abs(a.x - b.x) > 0.5 && Math.abs(a.y - b.y) > 0.5) {
            out.push(horizontalFirst ? { x: b.x, y: a.y } : { x: a.x, y: b.y });
        } else {
            // Aligned: the next leg turns off this one.
            horizontalFirst = Math.abs(a.x - b.x) <= 0.5;
        }
        out.push(b);
    }
    return out;
}

export function getSmoothStepPath({
    sourceX, sourceY, sourcePosition = 'bottom',
    targetX, targetY, targetPosition = 'top',
    borderRadius = 8, offset = 20,
}: EndpointParams & { borderRadius?: number; offset?: number }): PathResult {
    const S = { x: sourceX, y: sourceY };
    const T = { x: targetX, y: targetY };
    return getPolylinePath(stepPoints(S, sourcePosition, T, targetPosition, offset), borderRadius);
}

export function getStepPath(params: EndpointParams & { offset?: number }): PathResult {
    return getSmoothStepPath({ ...params, borderRadius: 0 });
}

// ============================================================================
// Spline through waypoints
// ============================================================================

function cubicAt(p0: XY, c1: XY, c2: XY, p1: XY, t: number): XY {
    const mt = 1 - t;
    const a = mt * mt * mt, b = 3 * mt * mt * t, c = 3 * mt * t * t, d = t * t * t;
    return { x: a * p0.x + b * c1.x + c * c2.x + d * p1.x, y: a * p0.y + b * c1.y + c * c2.y + d * p1.y };
}

/**
 * A smooth curve through every point (Catmull-Rom as cubic beziers), leaving
 * the source along its handle's normal and arriving into the target's.
 */
export function getSplinePath(points: XY[], sourcePosition: HandlePosition = 'bottom', targetPosition: HandlePosition = 'top'): PathResult {
    const n = points.length;
    if (n < 2) return result('', points[0] ?? { x: 0, y: 0 }, points[0] ?? { x: 0, y: 0 });

    const tangent = (i: number): XY => {
        if (i === 0) {
            const len = Math.hypot(points[1].x - points[0].x, points[1].y - points[0].y);
            return { x: SIDE_NORMAL[sourcePosition].x * len, y: SIDE_NORMAL[sourcePosition].y * len };
        }
        if (i === n - 1) {
            const len = Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
            return { x: -SIDE_NORMAL[targetPosition].x * len, y: -SIDE_NORMAL[targetPosition].y * len };
        }
        return { x: (points[i + 1].x - points[i - 1].x) / 2, y: (points[i + 1].y - points[i - 1].y) / 2 };
    };

    let d = `M${pt(points[0])}`;
    const samples: XY[] = [points[0]];
    for (let i = 0; i < n - 1; i++) {
        const m0 = tangent(i);
        const m1 = tangent(i + 1);
        const c1 = { x: points[i].x + m0.x / 3, y: points[i].y + m0.y / 3 };
        const c2 = { x: points[i + 1].x - m1.x / 3, y: points[i + 1].y - m1.y / 3 };
        d += ` C${pt(c1)} ${pt(c2)} ${pt(points[i + 1])}`;
        for (let k = 1; k <= 12; k++) samples.push(cubicAt(points[i], c1, c2, points[i + 1], k / 12));
    }
    return result(d, halfway(samples), points[0]);
}

// ============================================================================
// Dispatcher
// ============================================================================

/** The path for an edge: its shape, through its waypoints. Accepts `EdgeComponentProps` as-is. */
export function getEdgePath(p: EdgePathParams): PathResult {
    const sp = p.sourcePosition ?? 'bottom';
    const tp = p.targetPosition ?? 'top';
    const radius = p.borderRadius ?? 8;
    const S = { x: p.sourceX, y: p.sourceY };
    const T = { x: p.targetX, y: p.targetY };
    const pivots = p.waypoints?.length ? p.waypoints : null;

    switch (p.path ?? 'bezier') {
        case 'straight':
            return getPolylinePath(pivots ? [S, ...pivots, T] : [S, T]);
        case 'step':
            return pivots ? getPolylinePath(orthogonalize([S, ...pivots, T], sp)) : getStepPath({ ...p, offset: p.offset });
        case 'smoothstep':
            return pivots
                ? getPolylinePath(orthogonalize([S, ...pivots, T], sp), radius)
                : getSmoothStepPath({ ...p, borderRadius: radius });
        case 'bezier':
        default:
            return pivots ? getSplinePath([S, ...pivots, T], sp, tp) : getBezierPath({ ...p, curvature: p.curvature });
    }
}
