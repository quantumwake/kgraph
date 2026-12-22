// @vitest-environment jsdom
// A move that is stopped (by a new move or an unmount) must not leave a history mid-drag.
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render } from '@testing-library/react';
import { KGraphCanvas, useKGraph } from '../src/index';
import { createGraphHistory, type GraphHistory } from '../src/history/history';
import type { KGraphEdge, KGraphNode } from '../src/types';

afterEach(cleanup);
beforeAll(() => {
    globalThis.ResizeObserver ??= class {
        observe() {}
        unobserve() {}
        disconnect() {}
    } as unknown as typeof ResizeObserver;
});

const nodes: KGraphNode[] = [
    { id: 'a', type: 'default', position: { x: 0, y: 0 }, data: { label: 'a' } },
    { id: 'b', type: 'default', position: { x: 300, y: 0 }, data: { label: 'b' } },
];

/** A canvas driven by a history store, with moveNodes exposed and frames on demand. */
function setupMove(edges: KGraphEdge[]) {
    const frames: FrameRequestCallback[] = [];
    const raf = vi.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((cb) => frames.push(cb));
    const caf = vi.spyOn(globalThis, 'cancelAnimationFrame').mockImplementation(() => {});
    const history = createGraphHistory({ nodes, edges });
    let move: ReturnType<typeof useKGraph>['moveNodes'] = () => {};
    function Grab() {
        move = useKGraph().moveNodes;
        return null;
    }
    function App({ h }: { h: GraphHistory }) {
        const s = h.getState();
        return (
            <KGraphCanvas nodes={s.nodes} edges={s.edges} onNodesChange={h.applyNodeChanges} onEdgesChange={h.applyEdgeChanges} showMiniMap={false}>
                <Grab />
            </KGraphCanvas>
        );
    }
    const view = render(<App h={history} />);
    const restore = () => {
        raf.mockRestore();
        caf.mockRestore();
    };
    return { history, frames, view, move: (...a: Parameters<typeof move>) => move(...a), restore };
}

describe('an interrupted animated move does not leave the history dragging', () => {
    it('closes jumping pivots when a new move cancels before the first frame', () => {
        // Two pivots now, one wanted: the pivots jump (cleared at once with dragging: true).
        const edges: KGraphEdge[] = [{ id: 'ab', source: 'a', target: 'b', waypoints: [{ x: 1, y: 1 }, { x: 2, y: 2 }] }];
        const t = setupMove(edges);
        t.history.updateNodeData('a', { label: 'edited' });
        t.history.flush();
        act(() => t.move({ a: { x: 100, y: 0 } }, { duration: 100, waypoints: { ab: [{ x: 9, y: 9 }] } }));
        // A second move before any frame.
        act(() => t.move({ b: { x: 0, y: 0 } }, { duration: 100 }));
        expect(t.history.undo()).toBe(true);
        t.restore();
    });

    it('closes the move when it is cancelled after the first frame (k = 0)', () => {
        const t = setupMove([]);
        act(() => t.move({ a: { x: 100, y: 0 } }, { duration: 100 }));
        act(() => t.frames.shift()!(0));
        act(() => t.move({ b: { x: 0, y: 50 } }, { duration: 0 }));
        expect(t.history.undo()).toBe(true);
        t.restore();
    });

    it('closes the move when the canvas unmounts mid-move', () => {
        const t = setupMove([]);
        t.history.updateNodeData('b', { label: 'edited' });
        t.history.flush();
        act(() => t.move({ a: { x: 100, y: 0 } }, { duration: 100 }));
        act(() => t.frames.shift()!(0));
        act(() => t.frames.shift()!(50));
        t.view.unmount();
        expect(t.history.undo()).toBe(true);
        t.restore();
    });

    it('endDrag clears a drag that never ended', () => {
        const h = createGraphHistory({ nodes, edges: [] });
        h.updateNodeData('b', { label: 'B' });
        h.flush();
        expect(h.canUndo()).toBe(true);
        h.applyNodeChanges([{ type: 'position', id: 'a', position: { x: 5, y: 5 }, dragging: true }]);
        expect(h.isDragging()).toBe(true);
        expect(h.canUndo()).toBe(false);
        expect(h.undo()).toBe(false);
        h.endDrag();
        expect(h.isDragging()).toBe(false);
        expect(h.peekUndo()?.kind).toBe('move');
        expect(h.undo()).toBe(true);
        expect(h.getState().nodes[0].position).toEqual({ x: 0, y: 0 });
        expect(h.undo()).toBe(true);
        expect(h.getState().nodes[1].data.label).toBe('b');
    });
});

