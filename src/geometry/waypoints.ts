import type { XY } from '../types';

/** Distance from p to the segment a–b. */
function segmentDistance(p: XY, a: XY, b: XY): number {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
    return Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t));
}

/**
 * The waypoints with `point` inserted on the leg it is closest to, so a
 * pivot added by double-clicking an edge lands between the right neighbours.
 */
export function insertWaypoint(waypoints: XY[], source: XY, target: XY, point: XY): XY[] {
    const line = [source, ...waypoints, target];
    let best = 0;
    let bestDistance = Infinity;
    for (let i = 0; i < line.length - 1; i++) {
        const d = segmentDistance(point, line[i], line[i + 1]);
        if (d < bestDistance) {
            bestDistance = d;
            best = i;
        }
    }
    return [...waypoints.slice(0, best), point, ...waypoints.slice(best)];
}

export function moveWaypoint(waypoints: XY[], index: number, point: XY): XY[] {
    return waypoints.map((w, i) => (i === index ? point : w));
}

export function removeWaypoint(waypoints: XY[], index: number): XY[] {
    return waypoints.filter((_, i) => i !== index);
}

export function snapPoint(p: XY, grid: [number, number] | null): XY {
    if (!grid) return p;
    return { x: Math.round(p.x / grid[0]) * grid[0], y: Math.round(p.y / grid[1]) * grid[1] };
}
