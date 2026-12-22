import { useCallback, useMemo } from 'react';
import type React from 'react';
import type { XY } from '../types';

/**
 * The drag type of a palette item: the MIME type its payload travels under.
 * The examples have used it since 0.4, so a palette built on them still drops.
 */
export const NODE_DRAG_TYPE = 'application/kgraph-node';

/** The largest payload `readNodeDrag` accepts, in characters. */
export const NODE_DRAG_MAX_LENGTH = 64 * 1024;

/**
 * What a palette item carries to the canvas: the node `type` to make, the
 * text it showed, and any plain-JSON `data` for the new node.
 */
export interface NodeDragPayload<D extends Record<string, unknown> = Record<string, unknown>> {
    type: string;
    label?: string;
    data?: D;
}

/** Why `readNodeDrag` refused a drop. */
export type NodeDragRefusal =
    | 'missing'   // no payload of NODE_DRAG_TYPE (text, a file, a link)
    | 'too_long'  // longer than NODE_DRAG_MAX_LENGTH
    | 'invalid'   // not JSON, or not the shape of a payload
    | 'refused';  // the host's `accept` said no

export type NodeDragResult<D extends Record<string, unknown> = Record<string, unknown>> =
    | { ok: true; payload: NodeDragPayload<D> }
    | { ok: false; reason: NodeDragRefusal };

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
    typeof v === 'object' && v !== null && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype;

/** A key that could reach a prototype when a host merges the data. */
const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function hasUnsafeKey(v: unknown, depth = 0): boolean {
    if (depth > 64) return true;
    if (Array.isArray(v)) return v.some((x) => hasUnsafeKey(x, depth + 1));
    if (typeof v !== 'object' || v === null) return false;
    return Object.keys(v).some((k) => UNSAFE_KEYS.has(k) || hasUnsafeKey((v as Record<string, unknown>)[k], depth + 1));
}

/** Put a payload on a drag (call it from `onDragStart`). */
export function setNodeDrag(dataTransfer: DataTransfer, payload: NodeDragPayload): void {
    dataTransfer.setData(NODE_DRAG_TYPE, JSON.stringify({ type: payload.type, label: payload.label, data: payload.data }));
    dataTransfer.effectAllowed = 'copyMove';
}

/** Whether a drag carries a palette payload — readable during `dragover`, when the data itself is not. */
export function hasNodeDrag(dataTransfer: DataTransfer | null | undefined): boolean {
    return !!dataTransfer && Array.from(dataTransfer.types ?? []).includes(NODE_DRAG_TYPE);
}

/**
 * Read and check the payload of a drop. A drop can come from anywhere — another
 * tab, another site, a file — so it is untrusted: it is refused unless it is
 * JSON of the payload shape, `type` a non-empty string that is not a key of
 * `Object.prototype` (`constructor`, `toString`, `__proto__`, …), `label` a string and
 * `data` a plain object with no `__proto__` / `constructor` / `prototype` key
 * at any depth, within NODE_DRAG_MAX_LENGTH. Unknown fields are dropped.
 */
export function readNodeDrag<D extends Record<string, unknown> = Record<string, unknown>>(
    dataTransfer: DataTransfer | null | undefined,
    accept?: (payload: NodeDragPayload) => boolean,
): NodeDragResult<D> {
    const raw = dataTransfer?.getData(NODE_DRAG_TYPE) ?? '';
    if (!raw) return { ok: false, reason: 'missing' };
    if (raw.length > NODE_DRAG_MAX_LENGTH) return { ok: false, reason: 'too_long' };
    let parsed: unknown;
    try {
        parsed = JSON.parse(raw);
    } catch {
        return { ok: false, reason: 'invalid' };
    }
    if (!isPlainObject(parsed)) return { ok: false, reason: 'invalid' };
    const { type, label, data } = parsed;
    // A type is used as a key into `nodeTypes`: none that a plain object already has.
    if (typeof type !== 'string' || type.trim() === '' || UNSAFE_KEYS.has(type) || type in Object.prototype) return { ok: false, reason: 'invalid' };
    if (label !== undefined && typeof label !== 'string') return { ok: false, reason: 'invalid' };
    if (data !== undefined && (!isPlainObject(data) || hasUnsafeKey(data))) return { ok: false, reason: 'invalid' };
    const payload: NodeDragPayload<D> = { type };
    if (label !== undefined) payload.label = label;
    if (data !== undefined) payload.data = data as D;
    if (accept && !accept(payload)) return { ok: false, reason: 'refused' };
    return { ok: true, payload };
}

export interface UseNodeDropOptions<D extends Record<string, unknown> = Record<string, unknown>> {
    /** A checked payload was dropped at `position` (canvas coordinates). */
    onDropNode: (payload: NodeDragPayload<D>, position: XY, event: React.DragEvent) => void;
    /** Refuse payloads the host does not make (e.g. an unknown `type`). */
    accept?: (payload: NodeDragPayload) => boolean;
    /** A drop that was refused, and why. */
    onRefuse?: (reason: NodeDragRefusal, event: React.DragEvent) => void;
}

/**
 * `onDrop` / `onDragOver` for `KGraphCanvas` that take palette payloads only:
 * other drags show "no drop", and a drop is read with `readNodeDrag`.
 */
export function useNodeDrop<D extends Record<string, unknown> = Record<string, unknown>>(options: UseNodeDropOptions<D>) {
    const { onDropNode, accept, onRefuse } = options;
    const onDragOver = useCallback((event: React.DragEvent) => {
        if (!hasNodeDrag(event.dataTransfer)) event.dataTransfer.dropEffect = 'none';
        else if (event.dataTransfer.effectAllowed === 'move') event.dataTransfer.dropEffect = 'move';
        else event.dataTransfer.dropEffect = 'copy';
    }, []);
    const onDrop = useCallback((event: React.DragEvent, position: XY) => {
        const result = readNodeDrag<D>(event.dataTransfer, accept);
        if (result.ok) onDropNode(result.payload, position, event);
        else onRefuse?.(result.reason, event);
    }, [onDropNode, accept, onRefuse]);
    return useMemo(() => ({ onDrop, onDragOver }), [onDrop, onDragOver]);
}
