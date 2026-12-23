import { describe, expect, it, vi } from 'vitest';
import { createGraphHistory } from '../src/history/history';
import type { KGraphEdge, KGraphNode } from '../src/types';

const node = (id: string, x = 0, y = 0, data: Record<string, any> = {}): KGraphNode => ({ id, type: 'default', position: { x, y }, data });
const edge = (id: string, source: string, target: string): KGraphEdge => ({ id, source, target });
const tick = () => Promise.resolve();

function setup() {
    const nodes = [node('a', 0, 0, { label: 'A' }), node('b', 100, 0, { label: 'B' }), node('c', 200, 0, { label: 'C' })];
    const edges = [edge('ab', 'a', 'b'), edge('bc', 'b', 'c')];
    return { h: createGraphHistory({ nodes, edges }), nodes, edges };
}

describe('createGraphHistory', () => {
    it('refuses a limit that is not an integer of 1 or more', () => {
        for (const limit of [0, -1, 1.5, Number.NaN]) {
            expect(() => createGraphHistory({ nodes: [], edges: [] }, { limit })).toThrow(RangeError);
        }
    });

    it('starts with nothing to undo or redo', () => {
        const { h } = setup();
        expect(h.canUndo()).toBe(false);
        expect(h.canRedo()).toBe(false);
        expect(h.undo()).toBe(false);
        expect(h.redo()).toBe(false);
    });

    it('adds a node, undoes and redoes it', async () => {
        const { h, nodes } = setup();
        h.applyNodeChanges([{ type: 'add', item: node('d', 300, 0) }]);
        await tick();
        expect(h.getState().nodes.map((n) => n.id)).toEqual(['a', 'b', 'c', 'd']);
        expect(h.peekUndo()?.kind).toBe('add');
        expect(h.undo()).toBe(true);
        expect(h.getState().nodes).toEqual(nodes);
        expect(h.canRedo()).toBe(true);
        expect(h.redo()).toBe(true);
        expect(h.getState().nodes.map((n) => n.id)).toEqual(['a', 'b', 'c', 'd']);
    });

    it('groups a node delete and its edges (two batches, one task) into one entry, and puts them back in place', async () => {
        const { h, nodes, edges } = setup();
        h.applyNodeChanges([{ type: 'remove', id: 'b' }]);
        h.applyEdgeChanges([{ type: 'remove', id: 'ab' }, { type: 'remove', id: 'bc' }]);
        await tick();
        expect(h.getState().nodes.map((n) => n.id)).toEqual(['a', 'c']);
        expect(h.getState().edges).toEqual([]);
        expect(h.peekUndo()?.kind).toBe('remove');
        h.undo();
        expect(h.getState().nodes).toEqual(nodes);
        expect(h.getState().edges).toEqual(edges);
        expect(h.canUndo()).toBe(false);
    });

    it('records a whole drag as one move, not one entry per frame', async () => {
        const { h } = setup();
        for (let i = 1; i <= 10; i++) {
            h.applyNodeChanges([{ type: 'position', id: 'a', position: { x: i * 10, y: 0 }, dragging: true }, { type: 'position', id: 'b', position: { x: 100 + i * 10, y: 0 }, dragging: true }]);
            await tick();
        }
        expect(h.canUndo()).toBe(false);
        h.applyNodeChanges([{ type: 'position', id: 'a', position: { x: 100, y: 0 }, dragging: false }, { type: 'position', id: 'b', position: { x: 200, y: 0 }, dragging: false }]);
        await tick();
        expect(h.peekUndo()?.kind).toBe('move');
        expect(h.peekUndo()?.nodes).toHaveLength(2);
        h.undo();
        expect(h.getState().nodes.find((n) => n.id === 'a')!.position).toEqual({ x: 0, y: 0 });
        expect(h.getState().nodes.find((n) => n.id === 'b')!.position).toEqual({ x: 100, y: 0 });
        expect(h.canUndo()).toBe(false);
    });

    it('refuses undo and redo while a drag is in progress', async () => {
        const { h } = setup();
        h.applyNodeChanges([{ type: 'add', item: node('d') }]);
        await tick();
        h.applyNodeChanges([{ type: 'position', id: 'a', position: { x: 5, y: 5 }, dragging: true }]);
        expect(h.undo()).toBe(false);
        expect(h.redo()).toBe(false);
        h.applyNodeChanges([{ type: 'position', id: 'a', position: { x: 5, y: 5 }, dragging: false }]);
        expect(h.undo()).toBe(true);
    });

    it('makes a pivot drag (edge updates with dragging) one entry', async () => {
        const { h } = setup();
        h.applyEdgeChanges([{ type: 'update', id: 'ab', patch: { waypoints: [{ x: 1, y: 1 }] }, dragging: true }]);
        await tick();
        h.applyEdgeChanges([{ type: 'update', id: 'ab', patch: { waypoints: [{ x: 2, y: 2 }] }, dragging: true }]);
        await tick();
        h.applyEdgeChanges([{ type: 'update', id: 'ab', patch: { waypoints: [{ x: 3, y: 3 }] }, dragging: false }]);
        await tick();
        expect(h.peekUndo()?.kind).toBe('move');
        h.undo();
        expect(h.getState().edges.find((e) => e.id === 'ab')!.waypoints).toBeUndefined();
        expect(h.canUndo()).toBe(false);
    });

    it('does not record selection, measurement or a click with no move', async () => {
        const { h } = setup();
        h.applyNodeChanges([{ type: 'select', id: 'a', selected: true }, { type: 'dimensions', id: 'a', dimensions: { width: 50, height: 20 } }]);
        h.applyEdgeChanges([{ type: 'select', id: 'ab', selected: true }]);
        await tick();
        expect(h.canUndo()).toBe(false);
        expect(h.getState().nodes[0].selected).toBe(true);
        // A press and release at the same place.
        h.applyNodeChanges([{ type: 'position', id: 'a', position: { x: 0, y: 0 }, dragging: false }]);
        await tick();
        expect(h.canUndo()).toBe(false);
    });

    it('keeps the current selection and size when it undoes', async () => {
        const { h } = setup();
        h.applyNodeChanges([{ type: 'position', id: 'a', position: { x: 50, y: 0 }, dragging: false }]);
        await tick();
        h.applyNodeChanges([{ type: 'select', id: 'a', selected: true }, { type: 'dimensions', id: 'a', dimensions: { width: 80, height: 30 } }]);
        h.undo();
        const a = h.getState().nodes[0];
        expect(a.position).toEqual({ x: 0, y: 0 });
        expect(a.selected).toBe(true);
        expect(a.width).toBe(80);
        expect(a.dragging).toBeUndefined();
    });

    it('connects and disconnects edges', async () => {
        const { h } = setup();
        h.applyEdgeChanges([{ type: 'add', item: edge('ac', 'a', 'c') }]);
        await tick();
        expect(h.peekUndo()?.kind).toBe('connect');
        h.applyEdgeChanges([{ type: 'remove', id: 'ab' }]);
        await tick();
        expect(h.peekUndo()?.kind).toBe('disconnect');
        h.undo();
        h.undo();
        expect(h.getState().edges.map((e) => e.id)).toEqual(['ab', 'bc']);
    });

    it('refuses an add with an id that is already there, and changes to unknown ids', async () => {
        const { h, nodes, edges } = setup();
        h.applyNodeChanges([{ type: 'add', item: node('a', 999, 999) }, { type: 'remove', id: 'nope' }, { type: 'position', id: 'nope', position: { x: 1, y: 1 }, dragging: false }]);
        h.applyEdgeChanges([{ type: 'add', item: edge('ab', 'c', 'a') }, { type: 'update', id: 'nope', patch: { path: 'step' } }]);
        await tick();
        expect(h.getState().nodes).toBe(nodes);
        expect(h.getState().edges).toBe(edges);
        expect(h.canUndo()).toBe(false);
    });

    it('edits node and edge data as one entry each, with a label', async () => {
        const { h } = setup();
        h.updateNodeData('a', { label: 'A2' }, { label: 'rename' });
        await tick();
        expect(h.peekUndo()).toMatchObject({ kind: 'edit', label: 'rename' });
        h.updateEdgeData('ab', (d) => ({ ...d, weight: 2 }));
        await tick();
        expect(h.getState().edges[0].data).toEqual({ weight: 2 });
        h.undo();
        h.undo();
        expect(h.getState().nodes[0].data).toEqual({ label: 'A' });
        expect(h.getState().edges[0].data).toBeUndefined();
    });

    it('ignores a data edit of an unknown id or one that returns the same data', async () => {
        const { h } = setup();
        h.updateNodeData('nope', { x: 1 });
        h.updateNodeData('a', (d) => d);
        await tick();
        expect(h.canUndo()).toBe(false);
    });

    it('makes everything in a batch one entry', () => {
        const { h } = setup();
        h.batch(() => {
            h.applyNodeChanges([{ type: 'add', item: node('d') }]);
            h.applyEdgeChanges([{ type: 'add', item: edge('cd', 'c', 'd') }]);
            h.updateNodeData('a', { label: 'A2' });
        }, 'paste');
        expect(h.peekUndo()).toMatchObject({ kind: 'change', label: 'paste' });
        h.undo();
        expect(h.getState().nodes.map((n) => n.id)).toEqual(['a', 'b', 'c']);
        expect(h.getState().edges.map((e) => e.id)).toEqual(['ab', 'bc']);
        expect(h.getState().nodes[0].data.label).toBe('A');
    });

    it('drops the redo stack on a new change', async () => {
        const { h } = setup();
        h.updateNodeData('a', { label: 'x' });
        await tick();
        h.undo();
        expect(h.canRedo()).toBe(true);
        h.updateNodeData('b', { label: 'y' });
        await tick();
        expect(h.canRedo()).toBe(false);
    });

    it('keeps at most `limit` entries, dropping the oldest', async () => {
        const h = createGraphHistory({ nodes: [node('a')], edges: [] }, { limit: 3 });
        for (let i = 1; i <= 5; i++) {
            h.updateNodeData('a', { n: i });
            await tick();
        }
        let undone = 0;
        while (h.undo()) undone++;
        expect(undone).toBe(3);
        expect(h.getState().nodes[0].data).toEqual({ n: 2 });
    });

    it('keeps transient data keys (a run status) when it undoes an edit', async () => {
        const h = createGraphHistory({ nodes: [node('a', 0, 0, { label: 'A', status: 'idle' })], edges: [] }, { transientDataKeys: ['status'] });
        h.updateNodeData('a', { label: 'A2' });
        await tick();
        h.setUnrecorded((s) => ({ ...s, nodes: s.nodes.map((n) => ({ ...n, data: { ...n.data, status: 'running' } })) }));
        expect(h.canUndo()).toBe(true);
        h.undo();
        expect(h.getState().nodes[0].data).toEqual({ label: 'A', status: 'running' });
    });

    it('leaves a change made around the history in place when it undoes another item', async () => {
        const { h } = setup();
        h.updateNodeData('a', { label: 'A2' });
        await tick();
        h.setUnrecorded((s) => ({ ...s, nodes: s.nodes.map((n) => (n.id === 'c' ? { ...n, data: { label: 'C from server' } } : n)) }));
        h.undo();
        expect(h.getState().nodes.map((n) => n.data.label)).toEqual(['A', 'B', 'C from server']);
    });

    it('forgets the history on reset and on clear', async () => {
        const { h } = setup();
        h.updateNodeData('a', { label: 'x' });
        await tick();
        h.clear();
        expect(h.canUndo()).toBe(false);
        h.updateNodeData('a', { label: 'y' });
        await tick();
        h.reset([node('z')], []);
        expect(h.canUndo()).toBe(false);
        expect(h.getState().nodes.map((n) => n.id)).toEqual(['z']);
    });

    it('closes the open entry on flush and on undo, without waiting for the task', () => {
        const { h } = setup();
        h.updateNodeData('a', { label: 'x' });
        h.flush();
        expect(h.canUndo()).toBe(true);
        h.updateNodeData('a', { label: 'y' });
        expect(h.undo()).toBe(true);
        expect(h.getState().nodes[0].data.label).toBe('x');
    });

    it('tells subscribers and onChange, and bumps the version', async () => {
        const onChange = vi.fn();
        const h = createGraphHistory({ nodes: [node('a')], edges: [] }, { onChange });
        const listener = vi.fn();
        const off = h.subscribe(listener);
        const v = h.getVersion();
        h.updateNodeData('a', { n: 1 });
        await tick();
        expect(listener).toHaveBeenCalled();
        expect(onChange).toHaveBeenCalled();
        expect(h.getVersion()).toBeGreaterThan(v);
        off();
        listener.mockClear();
        h.undo();
        expect(listener).not.toHaveBeenCalled();
    });
});
