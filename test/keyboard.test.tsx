// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { Handle, KGraphCanvas, applyNodeChanges, createGraphHistory, useGraphHistory } from '../src/index';
import type { KGraphCanvasProps, KGraphConnection, KGraphEdge, KGraphNode, NodeComponentProps } from '../src/types';
import { alethicNodeTypes, alethicToKGraph, checkAlethicConnection, describeAlethicConnection, type AlethicGraph } from '../src/ism/index';

afterEach(cleanup);
beforeAll(() => {
    globalThis.ResizeObserver ??= class {
        observe() {}
        unobserve() {}
        disconnect() {}
    } as unknown as typeof ResizeObserver;
});

/** A node with an input on the left and an output on the right (or only one, by data). */
function Box({ data }: NodeComponentProps) {
    return (
        <div>
            {data.input !== false && <Handle id="in" type="target" position="left" />}
            <span>{data.label}</span>
            {data.output !== false && <Handle id="out" type="source" position="right" />}
        </div>
    );
}
const nodeTypes = { box: Box };

const n = (id: string, x: number, y: number, data: Record<string, unknown> = {}): KGraphNode => ({ id, type: 'box', position: { x, y }, data: { label: `Node ${id}`, ...data } });

// Array order differs from reading order on purpose: c is top-left.
const start = [n('a', 300, 0), n('b', 0, 200), n('c', 0, 0), n('d', 300, 200)];

function Graph(props: Partial<KGraphCanvasProps> & { initial?: KGraphNode[]; edges?: KGraphEdge[] }) {
    const { initial = start, edges = [], ...rest } = props;
    const [nodes, setNodes] = useState(initial);
    return (
        <div>
            <button type="button" onClick={() => setNodes((ns) => [...ns, n(`x${ns.length}`, 900, 900)])}>add</button>
            <button type="button" onClick={() => setNodes((ns) => ns.filter((x) => x.id !== 'a'))}>remove a</button>
            <button type="button" onClick={() => setNodes((ns) => ns.map((x) => (x.id === 'b' ? { ...x, position: { x: 5, y: 210 } } : x)))}>move b</button>
            <KGraphCanvas
                nodes={nodes}
                edges={edges}
                nodeTypes={nodeTypes}
                onNodesChange={(c) => setNodes((ns) => applyNodeChanges(c, ns))}
                showMiniMap={false}
                {...rest}
            />
        </div>
    );
}

const wrapper = (id: string) => document.querySelector(`[data-kgraph-node="${id}"]`) as HTMLElement;
const canvas = () => document.querySelector('.kgraph-canvas') as HTMLElement;
const live = () => screen.getByRole('status');
const key = (el: Element, k: string, mods: Record<string, boolean> = {}) => act(() => {
    fireEvent.keyDown(el, { key: k, ...mods });
});

describe('keyboard: focus', () => {
    it('has one Tab stop: the first node in reading order; the canvas is out of the tab order', () => {
        render(<Graph />);
        const stops = [...document.querySelectorAll('[data-kgraph-node]')].filter((el) => (el as HTMLElement).tabIndex === 0);
        expect(stops).toEqual([wrapper('c')]);
        expect(canvas().tabIndex).toBe(-1);
        expect(screen.getByRole('grid', { name: 'Graph: nodes' })).toBeTruthy();
        expect(screen.getAllByRole('row')).toHaveLength(4);
        expect(wrapper('c').getAttribute('aria-selected')).toBe('false');
    });

    it('moves with the arrow keys in reading order (top to bottom, then left to right), Home and End, without wrapping', () => {
        render(<Graph />);
        act(() => wrapper('c').focus());
        key(wrapper('c'), 'ArrowRight');
        expect(document.activeElement).toBe(wrapper('a'));
        key(wrapper('a'), 'ArrowDown');
        expect(document.activeElement).toBe(wrapper('b'));
        key(wrapper('b'), 'End');
        expect(document.activeElement).toBe(wrapper('d'));
        key(wrapper('d'), 'ArrowRight');
        expect(document.activeElement).toBe(wrapper('d'));
        key(wrapper('d'), 'Home');
        expect(document.activeElement).toBe(wrapper('c'));
        key(wrapper('c'), 'ArrowUp');
        expect(document.activeElement).toBe(wrapper('c'));
        // The roving tab stop follows the focus.
        key(wrapper('c'), 'ArrowRight');
        expect(wrapper('a').tabIndex).toBe(0);
        expect(wrapper('c').tabIndex).toBe(-1);
    });

    it('goes column by column for a left–right layout', () => {
        render(<Graph layoutOptions={{ direction: 'LR' }} />);
        act(() => wrapper('c').focus());
        key(wrapper('c'), 'ArrowRight');
        expect(document.activeElement).toBe(wrapper('b'));
    });

    it('draws a focus ring on the focused node only', () => {
        render(<Graph />);
        act(() => wrapper('c').focus());
        expect(wrapper('c').style.outline).toContain('solid');
        expect(wrapper('a').style.outline).toBe('none');
        act(() => wrapper('c').blur());
        expect(wrapper('c').style.outline).toBe('none');
    });

    it('draws no ring for a focus that a pointer press gave, and makes the pressed node the tab stop', async () => {
        render(<Graph nodesDraggable={false} />);
        act(() => {
            fireEvent.mouseDown(screen.getByText('Node d'));
            wrapper('d').focus(); // what the browser does for a press on a focusable element
        });
        expect(document.activeElement).toBe(wrapper('d'));
        expect(wrapper('d').style.outline).toBe('none');
        expect(wrapper('d').tabIndex).toBe(0);
        await act(() => new Promise((r) => setTimeout(r, 0)));
        key(wrapper('d'), 'Home');
        expect(wrapper('c').style.outline).toContain('solid');
    });

    it('sends an arrow key on the canvas itself to the tab stop', () => {
        render(<Graph />);
        act(() => canvas().focus());
        key(canvas(), 'ArrowDown');
        expect(document.activeElement).toBe(wrapper('c'));
    });

    it('does not move the focus when the graph changes', () => {
        render(<Graph />);
        act(() => wrapper('b').focus());
        fireEvent.click(screen.getByText('add'));
        fireEvent.click(screen.getByText('move b'));
        fireEvent.click(screen.getByText('remove a'));
        expect(document.activeElement).toBe(wrapper('b'));
        expect(wrapper('b').tabIndex).toBe(0);
    });

    it('moves the focus to the canvas when the focused node is removed', async () => {
        const onRemove = vi.fn();
        render(<Graph onEdgesChange={onRemove} />);
        act(() => wrapper('a').focus());
        // Delete removes the selection: select a, then delete it from the keyboard.
        key(wrapper('a'), 'Enter');
        key(wrapper('a'), 'Delete');
        expect(wrapper('a')).toBeNull();
        expect(document.activeElement).toBe(canvas());
        // The tab stop goes back to the first node in reading order.
        expect(wrapper('c').tabIndex).toBe(0);
    });

    it('is off with keyboardNavigation={false}: no roles, nodes not focusable, the canvas in the tab order', () => {
        render(<Graph keyboardNavigation={false} />);
        expect(screen.queryByRole('grid')).toBeNull();
        expect(screen.queryByRole('status')).toBeNull();
        expect(wrapper('c').hasAttribute('tabindex')).toBe(false);
        expect(canvas().tabIndex).toBe(0);
    });
});

describe('keyboard: select', () => {
    it('selects with Enter and Space through onNodesChange, and toggles with Shift', () => {
        const spy = vi.fn();
        function Spy() {
            const [nodes, setNodes] = useState(start);
            return (
                <KGraphCanvas nodes={nodes} edges={[]} nodeTypes={nodeTypes} showMiniMap={false}
                    onNodesChange={(c) => {
                        spy(c);
                        setNodes((ns) => applyNodeChanges(c, ns));
                    }} />
            );
        }
        render(<Spy />);
        act(() => wrapper('a').focus());
        key(wrapper('a'), 'Enter');
        expect(spy).toHaveBeenLastCalledWith([{ type: 'select', id: 'a', selected: true }]);
        expect(wrapper('a').getAttribute('aria-selected')).toBe('true');
        key(wrapper('a'), 'ArrowDown');
        key(wrapper('b'), ' ', { shiftKey: true });
        expect(wrapper('a').getAttribute('aria-selected')).toBe('true');
        expect(wrapper('b').getAttribute('aria-selected')).toBe('true');
        key(wrapper('b'), ' ');
        expect(wrapper('a').getAttribute('aria-selected')).toBe('false');
        expect(wrapper('b').getAttribute('aria-selected')).toBe('true');
    });

    it('leaves keys inside a node (a button in it) alone', () => {
        function WithButton() {
            return <button type="button">inner</button>;
        }
        const onNodesChange = vi.fn();
        render(<KGraphCanvas nodes={[{ id: 'a', type: 'w', position: { x: 0, y: 0 }, data: {} }]} edges={[]} nodeTypes={{ w: WithButton }} onNodesChange={onNodesChange} showMiniMap={false} />);
        key(screen.getByText('inner'), 'Enter');
        expect(onNodesChange.mock.calls.flat(2).filter((c: { type: string }) => c.type === 'select')).toEqual([]);
    });
});

describe('keyboard: move', () => {
    it('moves the focused node by one grid step per Shift + arrow, one undo entry each', async () => {
        const store = createGraphHistory({ nodes: start, edges: [] });
        function App() {
            const g = useGraphHistory(store);
            return <KGraphCanvas nodes={g.nodes} edges={g.edges} nodeTypes={nodeTypes} onNodesChange={g.onNodesChange} snapGrid={[20, 10]} showMiniMap={false} />;
        }
        render(<App />);
        act(() => wrapper('c').focus());
        for (const k of ['ArrowRight', 'ArrowRight', 'ArrowDown']) {
            key(wrapper('c'), k, { shiftKey: true });
            await act(async () => {});
        }
        expect(store.getState().nodes.find((x) => x.id === 'c')!.position).toEqual({ x: 40, y: 10 });
        expect(store.isDragging()).toBe(false);
        expect(document.activeElement).toBe(wrapper('c'));
        let undone = 0;
        act(() => {
            while (store.undo()) undone++;
        });
        expect(undone).toBe(3);
        expect(store.getState().nodes.find((x) => x.id === 'c')!.position).toEqual({ x: 0, y: 0 });
    });

    it('does not move a node that cannot be dragged', () => {
        const onNodesChange = vi.fn();
        render(<KGraphCanvas nodes={start} edges={[]} nodeTypes={nodeTypes} onNodesChange={onNodesChange} nodesDraggable={false} showMiniMap={false} />);
        key(wrapper('c'), 'ArrowRight', { shiftKey: true });
        expect(onNodesChange.mock.calls.flat(2).filter((c: { type: string }) => c.type === 'position')).toEqual([]);
    });
});

describe('keyboard: connect', () => {
    it('connects with C, arrows and Enter, with the payload of a pointer connect, and says so', () => {
        const onConnect = vi.fn<(c: KGraphConnection) => void>();
        render(<Graph onConnect={onConnect} />);
        expect(live().getAttribute('aria-live')).toBe('polite');
        act(() => wrapper('c').focus());
        key(wrapper('c'), 'c');
        expect(live().textContent).toBe('Connecting from Node c. Arrow keys choose the target, Enter connects, Escape stops.');
        key(wrapper('c'), 'ArrowRight');
        expect(live().textContent).toBe('Target Node a. Press Enter to connect.');
        expect(wrapper('a').style.outline).toContain('dashed');
        expect(document.activeElement).toBe(wrapper('c'));
        key(wrapper('c'), 'Enter');
        expect(onConnect).toHaveBeenCalledTimes(1);
        expect(onConnect.mock.calls[0][0]).toEqual({ source: 'c', sourceHandle: 'out', target: 'a', targetHandle: 'in' });
        expect(Object.keys(onConnect.mock.calls[0][0])).toEqual(['source', 'sourceHandle', 'target', 'targetHandle']);
        expect(live().textContent).toBe('Connected Node c to Node a.');
        expect(wrapper('a').style.outline).toBe('none');
    });

    it('stops on Escape without connecting, and keeps the selection', () => {
        const onConnect = vi.fn();
        render(<Graph onConnect={onConnect} initial={start.map((x) => ({ ...x, selected: x.id === 'd' }))} />);
        act(() => wrapper('c').focus());
        key(wrapper('c'), 'c');
        key(wrapper('c'), 'ArrowRight');
        key(wrapper('c'), 'Escape');
        expect(live().textContent).toBe('Connecting stopped.');
        key(wrapper('c'), 'Enter'); // now a plain select
        expect(onConnect).not.toHaveBeenCalled();
        expect(wrapper('d').getAttribute('aria-selected')).toBe('false');
        expect(wrapper('c').getAttribute('aria-selected')).toBe('true');
    });

    it('refuses a target that isValidConnection refuses, and says why', () => {
        const onConnect = vi.fn();
        render(<Graph onConnect={onConnect}
            isValidConnection={(c) => c.target !== 'a'}
            connectionRefusalReason={(c) => (c.target === 'a' ? 'Node a is full.' : null)} />);
        act(() => wrapper('c').focus());
        key(wrapper('c'), 'c');
        key(wrapper('c'), 'ArrowRight');
        expect(live().textContent).toBe('Target Node a. Cannot connect: Node a is full.');
        expect(wrapper('a').style.outline).toContain('dashed');
        key(wrapper('c'), 'Enter');
        expect(onConnect).not.toHaveBeenCalled();
        expect(live().textContent).toBe('Cannot connect: Node a is full.');
    });

    it('says the general refusal when there is no reason, and refuses a target with no input and a source with no output', () => {
        const onConnect = vi.fn();
        const nodes = [n('c', 0, 0), n('sink', 300, 0, { input: false }), n('nout', 0, 300, { output: false })];
        render(<Graph onConnect={onConnect} initial={nodes} isValidConnection={() => false} />);
        act(() => wrapper('c').focus());
        key(wrapper('c'), 'c');
        key(wrapper('c'), 'ArrowRight');
        expect(live().textContent).toBe('Target Node sink. Cannot connect: Node sink has no input.');
        key(wrapper('c'), 'ArrowRight');
        expect(live().textContent).toBe('Target Node nout. Cannot connect: The graph does not allow this connection.');
        key(wrapper('c'), 'Escape');
        act(() => wrapper('nout').focus());
        key(wrapper('nout'), 'c');
        expect(live().textContent).toBe('Node nout has no output.');
        key(wrapper('nout'), 'ArrowLeft');
        expect(document.activeElement).toBe(wrapper('sink')); // not in connect mode: arrows move the focus
        expect(onConnect).not.toHaveBeenCalled();
    });

    it('needs onConnect and nodesConnectable, and leaves Mod+C alone', () => {
        const onConnect = vi.fn();
        const { unmount } = render(<Graph />);
        act(() => wrapper('c').focus());
        key(wrapper('c'), 'c');
        expect(live().textContent).toBe('');
        unmount();
        render(<Graph onConnect={onConnect} nodesConnectable={false} />);
        act(() => wrapper('c').focus());
        key(wrapper('c'), 'c');
        expect(live().textContent).toBe('');
        cleanup();
        render(<Graph onConnect={onConnect} />);
        act(() => wrapper('c').focus());
        key(wrapper('c'), 'c', { metaKey: true });
        key(wrapper('c'), 'c', { ctrlKey: true });
        expect(live().textContent).toBe('');
    });

    it('says why the Alethic graph refuses a route', () => {
        const graph: AlethicGraph = {
            states: [{ id: 's1', name: 'rows' }],
            processors: [
                { id: 'p1', name: 'files', kind: 'file_source', settings: { read_as: 'rows' } },
                { id: 'p2', name: 'step', kind: 'expression', settings: {} },
            ],
            routes: [],
            prompts: [],
        };
        const k = alethicToKGraph(graph, { positions: [{ node_id: 's1', x: 0, y: 0 }, { node_id: 'p1', x: 300, y: 0 }, { node_id: 'p2', x: 600, y: 0 }] });
        const onConnect = vi.fn();
        render(<KGraphCanvas nodes={k.nodes} edges={k.edges} nodeTypes={alethicNodeTypes} showMiniMap={false} onConnect={onConnect}
            isValidConnection={(c) => !checkAlethicConnection(c, k.nodes, k.edges)}
            connectionRefusalReason={(c) => describeAlethicConnection(c, k.nodes, k.edges)} />);
        act(() => wrapper('s1').focus());
        key(wrapper('s1'), 'c');
        key(wrapper('s1'), 'ArrowRight');
        expect(live().textContent).toBe('Target File source files, idle. Cannot connect: File source files, idle has no input.');
        key(wrapper('s1'), 'ArrowRight');
        expect(live().textContent).toBe('Target Expression step, idle. Press Enter to connect.');
        key(wrapper('s1'), 'Enter');
        expect(onConnect).toHaveBeenCalledWith({ source: 's1', sourceHandle: 'out', target: 'p2', targetHandle: 'in' });
        // A processor to a processor: the API's reason.
        act(() => wrapper('p1').focus());
        key(wrapper('p1'), 'c');
        key(wrapper('p1'), 'End');
        expect(live().textContent).toContain('Cannot connect: A route joins one state and one processor');
    });

    it('stops when the source node is removed', () => {
        render(<Graph onConnect={vi.fn()} />);
        act(() => wrapper('a').focus());
        key(wrapper('a'), 'c');
        fireEvent.click(screen.getByText('remove a'));
        expect(live().textContent).toBe('Connecting stopped: the node is gone.');
    });
});
