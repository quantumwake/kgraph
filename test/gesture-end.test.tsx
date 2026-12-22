// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { KGraphCanvas, useKGraph } from '../src/index';
import type { EdgeChange, KGraphEdge, KGraphNode, NodeChange } from '../src/types';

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

describe('gesture ends (for a history)', () => {
    it('ends a pivot drag with an update that has dragging: false', () => {
        const edges: KGraphEdge[] = [{ id: 'ab', source: 'a', target: 'b', selected: true, waypoints: [{ x: 150, y: 50 }] }];
        const onEdgesChange = vi.fn<(c: EdgeChange[]) => void>();
        const { container } = render(<KGraphCanvas nodes={nodes} edges={edges} onEdgesChange={onEdgesChange} snapToGrid={false} showMiniMap={false} />);
        const pivot = container.querySelector('.kgraph-waypoints circle')!;
        fireEvent.mouseDown(pivot, { button: 0, clientX: 150, clientY: 50 });
        fireEvent.mouseMove(window, { clientX: 160, clientY: 60 });
        fireEvent.mouseMove(window, { clientX: 170, clientY: 70 });
        fireEvent.mouseUp(window, { clientX: 170, clientY: 70 });
        const calls = onEdgesChange.mock.calls.map((c) => c[0][0]) as Extract<EdgeChange, { type: 'update' }>[];
        expect(calls.map((c) => c.dragging)).toEqual([true, true, false]);
        expect(calls[2].patch.waypoints).toEqual(calls[1].patch.waypoints);
    });

    it('sends no end update for a press on a pivot with no move', () => {
        const edges: KGraphEdge[] = [{ id: 'ab', source: 'a', target: 'b', selected: true, waypoints: [{ x: 150, y: 50 }] }];
        const onEdgesChange = vi.fn();
        const { container } = render(<KGraphCanvas nodes={nodes} edges={edges} onEdgesChange={onEdgesChange} showMiniMap={false} />);
        fireEvent.mouseDown(container.querySelector('.kgraph-waypoints circle')!, { button: 0 });
        fireEvent.mouseUp(window);
        expect(onEdgesChange).not.toHaveBeenCalled();
    });

    it('ends an instant moveNodes with dragging: false on nodes and pivots', () => {
        const edges: KGraphEdge[] = [{ id: 'ab', source: 'a', target: 'b', waypoints: [{ x: 1, y: 1 }] }];
        const onNodesChange = vi.fn<(c: NodeChange[]) => void>();
        const onEdgesChange = vi.fn<(c: EdgeChange[]) => void>();
        let move: ReturnType<typeof useKGraph>['moveNodes'] = () => {};
        function Grab() {
            move = useKGraph().moveNodes;
            return null;
        }
        render(<KGraphCanvas nodes={nodes} edges={edges} onNodesChange={onNodesChange} onEdgesChange={onEdgesChange} showMiniMap={false}><Grab /></KGraphCanvas>);
        act(() => move({ a: { x: 10, y: 10 } }, { waypoints: { ab: [{ x: 5, y: 5 }] } }));
        expect(onNodesChange.mock.calls.at(-1)![0]).toEqual([{ type: 'position', id: 'a', position: { x: 10, y: 10 }, dragging: false }]);
        expect(onEdgesChange.mock.calls.at(-1)![0]).toEqual([{ type: 'update', id: 'ab', patch: { waypoints: [{ x: 5, y: 5 }] }, dragging: false }]);
    });

    it('ends an animated move that a new move stops part way', async () => {
        const onNodesChange = vi.fn<(c: NodeChange[]) => void>();
        let move: ReturnType<typeof useKGraph>['moveNodes'] = () => {};
        function Grab() {
            move = useKGraph().moveNodes;
            return null;
        }
        // Frames on demand.
        const frames: FrameRequestCallback[] = [];
        const raf = vi.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((cb) => frames.push(cb));
        const caf = vi.spyOn(globalThis, 'cancelAnimationFrame').mockImplementation(() => {});
        render(<KGraphCanvas nodes={nodes} edges={[]} onNodesChange={onNodesChange} showMiniMap={false}><Grab /></KGraphCanvas>);
        act(() => move({ a: { x: 100, y: 0 } }, { duration: 100 }));
        act(() => frames.shift()!(0));
        act(() => frames.shift()!(50));
        expect(onNodesChange.mock.calls.at(-1)![0][0]).toMatchObject({ id: 'a', dragging: true });
        onNodesChange.mockClear();
        act(() => move({ b: { x: 0, y: 100 } }, { duration: 100 }));
        // The stopped move ends where it was, with dragging: false.
        expect(onNodesChange.mock.calls[0][0][0]).toMatchObject({ id: 'a', dragging: false });
        raf.mockRestore();
        caf.mockRestore();
    });
});
