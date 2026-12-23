// @vitest-environment jsdom
// One Tab stop with controls in nodes, keyboard-connect handles, connect keys on
// the node only, KeyC and moving the selection, aria-rowindex.
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { Handle, KGraphCanvas, applyNodeChanges, createGraphHistory, useGraphHistory } from '../src/index';
import type { KGraphConnection, KGraphNode, NodeComponentProps } from '../src/types';
import {
    AlethicNodeProvider, alethicNodeTypes, alethicToKGraph, type AlethicGraph, type AlethicLayout,
} from '../src/ism/index';

afterEach(cleanup);
beforeAll(() => {
    globalThis.ResizeObserver ??= class {
        observe() {}
        unobserve() {}
        disconnect() {}
    } as unknown as typeof ResizeObserver;
});

const wrapper = (id: string) => document.querySelector(`[data-kgraph-node="${id}"]`) as HTMLElement;
const live = () => screen.getByRole('status');
const key = (el: Element, k: string, mods: Record<string, unknown> = {}) => act(() => {
    fireEvent.keyDown(el, { key: k, ...mods });
});
/** Let the MutationObserver run. */
const settle = () => act(async () => {});

/** The sequential focus order a browser would use (no positive tabindex here): DOM order of tabbable elements. */
function tabOrder(): string[] {
    const all = document.body.querySelectorAll<HTMLElement>('a[href],button,input,select,textarea,[tabindex],[contenteditable]');
    return [...all].filter((el) => el.tabIndex >= 0 && !(el as HTMLButtonElement).disabled)
        .map((el) => el.getAttribute('data-kgraph-node') ?? el.getAttribute('aria-label') ?? el.textContent ?? el.tagName);
}

const graph: AlethicGraph = {
    states: [{ id: 's1', name: 'rows' }],
    processors: [
        { id: 'n1', name: 'one', kind: 'expression', settings: {} },
        { id: 'n2', name: 'two', kind: 'expression', settings: {} },
        { id: 'n3', name: 'three', kind: 'expression', settings: {} },
    ],
    routes: [],
    prompts: [],
};
const layout: AlethicLayout = { positions: [{ node_id: 's1', x: 0, y: 0 }, { node_id: 'n1', x: 0, y: 200 }, { node_id: 'n2', x: 300, y: 200 }, { node_id: 'n3', x: 600, y: 200 }] };

function Editor() {
    const h = useGraphHistory(alethicToKGraph(graph, layout));
    return (
        <>
            <button type="button">before</button>
            <AlethicNodeProvider value={{ onRename: () => {} }}>
                <KGraphCanvas nodes={h.nodes} edges={h.edges} nodeTypes={alethicNodeTypes} onNodesChange={h.onNodesChange} showMiniMap={false} />
            </AlethicNodeProvider>
            <button type="button">after</button>
        </>
    );
}

describe('the canvas is one Tab stop, also with controls in the nodes', () => {
    it('keeps the Rename buttons out of the tab order', async () => {
        render(<Editor />);
        await settle();
        expect(tabOrder()).toEqual(['before', 's1', 'after']);
    });

    it('goes into the active node with F2 and Enter, and back with Escape', async () => {
        render(<Editor />);
        await settle();
        act(() => wrapper('n1').focus());
        key(wrapper('n1'), 'F2');
        const rename = screen.getByRole('button', { name: 'Rename one' });
        expect(document.activeElement).toBe(rename);
        await settle();
        expect(tabOrder()).toEqual(['before', 'n1', 'Rename one', 'after']);
        expect(rename.hasAttribute('tabindex')).toBe(false); // released: as the component made it
        key(rename, 'Escape');
        expect(document.activeElement).toBe(wrapper('n1'));
        await settle();
        expect(tabOrder()).toEqual(['before', 'n1', 'after']);
        expect(rename.getAttribute('tabindex')).toBe('-1'); // held again; it had no tabindex of its own
        expect(rename.getAttribute('data-kgraph-tabindex')).toBe('');

        key(wrapper('n1'), 'Enter');
        expect(document.activeElement).toBe(rename);
        // Enter on the button is the button's: it opens the name editor, it does not select.
        key(rename, 'Enter');
        expect(wrapper('n1').getAttribute('aria-selected')).toBe('false');
    });

    it('opens a node whose control gets the focus by other means (a click), and closes it when the focus leaves', async () => {
        render(<Editor />);
        await settle();
        const rename = screen.getByRole('button', { name: 'Rename three' });
        act(() => rename.focus());
        await settle();
        expect(tabOrder()).toEqual(['before', 'n3', 'Rename three', 'after']);
        act(() => screen.getByText('after').focus());
        await settle();
        expect(tabOrder()).toEqual(['before', 'n3', 'after']);
    });

    it('holds a control that appears later, and gives back its own tabindex', async () => {
        function Late({ data }: NodeComponentProps) {
            const [more, setMore] = useState(false);
            return (
                <div>
                    <button type="button" onClick={() => setMore(true)}>{data.label}</button>
                    {more && <span tabIndex={0}>extra</span>}
                    <span tabIndex={-1}>own</span>
                </div>
            );
        }
        const nodes: KGraphNode[] = [{ id: 'a', type: 'late', position: { x: 0, y: 0 }, data: { label: 'A' } }, { id: 'b', type: 'late', position: { x: 300, y: 0 }, data: { label: 'B' } }];
        render(<KGraphCanvas nodes={nodes} edges={[]} nodeTypes={{ late: Late }} showMiniMap={false} />);
        await settle();
        expect(tabOrder()).toEqual(['a']);
        act(() => screen.getByText('B').click());
        await settle();
        expect(screen.getByText('extra').tabIndex).toBe(-1);
        key(wrapper('b'), 'F2');
        await settle();
        expect(tabOrder()).toEqual(['b', 'B', 'extra']);
        expect(screen.getAllByText('own')[1].tabIndex).toBe(-1); // a control that is out of the tab order by itself stays out
    });

    it('says when a node has no controls', () => {
        render(<KGraphCanvas nodes={[{ id: 'a', type: 'default', position: { x: 0, y: 0 }, data: { label: 'A' } }]} edges={[]} showMiniMap={false} />);
        act(() => wrapper('a').focus());
        key(wrapper('a'), 'F2');
        expect(live().textContent).toBe('A has no controls.');
        expect(document.activeElement).toBe(wrapper('a'));
    });

    it('gives the controls back with keyboardNavigation={false}', async () => {
        render(<KGraphCanvas nodes={alethicToKGraph(graph, layout).nodes} edges={[]} nodeTypes={alethicNodeTypes} keyboardNavigation={false} showMiniMap={false} />);
        await settle();
        expect(document.querySelector('[data-kgraph-tabindex]')).toBeNull();
    });
});

/** Two outputs (top and bottom right), two inputs (top and bottom left), with names. */
function Ports({ data }: NodeComponentProps) {
    return (
        <div style={{ width: 100, height: 60 }}>
            <Handle id="in-a" type="target" position="left" label="first input" />
            <Handle id="in-b" type="target" position="top" label="second input" />
            <span>{data.label}</span>
            {data.outputs !== false && <Handle id="out-a" type="source" position="right" label="first output" />}
            {data.outputs !== false && <Handle id="out-b" type="source" position="bottom" />}
        </div>
    );
}

describe('keyboard connect and handles', () => {
    it('refuses a source with no output, also one with no handles at all, as the pointer does', () => {
        const onConnect = vi.fn();
        const nodes: KGraphNode[] = [
            { id: 'bare', type: 'default', position: { x: 0, y: 0 }, data: { label: 'Bare' } },
            { id: 'sink', type: 'ports', position: { x: 300, y: 0 }, data: { label: 'Sink', outputs: false } },
        ];
        render(<KGraphCanvas nodes={nodes} edges={[]} nodeTypes={{ ports: Ports }} onConnect={onConnect} showMiniMap={false} />);
        act(() => wrapper('bare').focus());
        key(wrapper('bare'), 'c');
        expect(live().textContent).toBe('Bare has no output.');
        key(wrapper('bare'), 'ArrowRight');
        expect(document.activeElement).toBe(wrapper('sink')); // not connecting: arrows move the focus
        key(wrapper('sink'), 'c');
        expect(live().textContent).toBe('Sink has no output.');
        key(wrapper('sink'), 'Enter');
        expect(onConnect).not.toHaveBeenCalled();
    });

    it('cycles the outputs with O and the inputs with I, says their names, and connects the chosen pair', () => {
        const onConnect = vi.fn<(c: KGraphConnection) => void>();
        const nodes: KGraphNode[] = [
            { id: 'a', type: 'ports', position: { x: 0, y: 0 }, data: { label: 'A' } },
            { id: 'b', type: 'ports', position: { x: 300, y: 0 }, data: { label: 'B' } },
        ];
        render(<KGraphCanvas nodes={nodes} edges={[]} nodeTypes={{ ports: Ports }} onConnect={onConnect} showMiniMap={false} />);
        act(() => wrapper('a').focus());
        key(wrapper('a'), 'c');
        expect(live().textContent).toBe('Connecting from A, output first output (1 of 2; O for the next). Arrow keys choose the target, Enter connects, Escape stops.');
        key(wrapper('a'), 'i');
        expect(live().textContent).toBe('Choose a target with the arrow keys first.');
        key(wrapper('a'), 'o');
        expect(live().textContent).toBe('Output out-b (2 of 2).'); // no label: the id
        key(wrapper('a'), 'ArrowRight');
        expect(live().textContent).toMatch(/^Target B, input (first|second) input \([12] of 2; I for the next\)\. Press Enter to connect\.$/);
        const first = live().textContent!;
        key(wrapper('a'), 'i');
        expect(live().textContent).not.toBe(first);
        key(wrapper('a'), 'i', { shiftKey: true });
        expect(live().textContent).toBe(first);
        key(wrapper('a'), 'i');
        const chosen = live().textContent!.includes('first input') ? 'in-a' : 'in-b';
        key(wrapper('a'), 'o');
        expect(live().textContent).toMatch(/^Output first output \(1 of 2\)\. Target B, input/);
        expect(live().textContent).toContain(chosen === 'in-a' ? 'first input' : 'second input'); // the chosen input stays
        key(wrapper('a'), 'Enter');
        expect(onConnect).toHaveBeenCalledWith({ source: 'a', sourceHandle: 'out-a', target: 'b', targetHandle: chosen });
    });

    it('gives a handle its label as a tooltip, and nothing when it has none', () => {
        render(<KGraphCanvas nodes={[{ id: 'a', type: 'ports', position: { x: 0, y: 0 }, data: { label: 'A' } }]} edges={[]} nodeTypes={{ ports: Ports }} showMiniMap={false} />);
        const handles = [...document.querySelectorAll<HTMLElement>('[data-handleid]')];
        expect(handles.map((h) => [h.dataset.handleid, h.getAttribute('title')])).toEqual([
            ['in-a', 'first input'], ['in-b', 'second input'], ['out-a', 'first output'], ['out-b', null],
        ]);
    });
});

describe('connect keys only on the node', () => {
    it('lets Enter on a control inside a node press the control while connecting', async () => {
        const pressed = vi.fn();
        const onConnect = vi.fn();
        function WithButton({ data }: NodeComponentProps) {
            return (
                <div>
                    <Handle id="in" type="target" position="left" />
                    <button type="button" onKeyDown={(e) => e.key === 'Enter' && pressed(data.label)}>{data.label}</button>
                    <Handle id="out" type="source" position="right" />
                </div>
            );
        }
        const nodes: KGraphNode[] = [{ id: 'a', type: 'w', position: { x: 0, y: 0 }, data: { label: 'A' } }, { id: 'b', type: 'w', position: { x: 300, y: 0 }, data: { label: 'B' } }];
        render(<KGraphCanvas nodes={nodes} edges={[]} nodeTypes={{ w: WithButton }} onConnect={onConnect} showMiniMap={false} />);
        act(() => wrapper('a').focus());
        key(wrapper('a'), 'c');
        key(wrapper('a'), 'ArrowRight');
        const inner = screen.getByText('A');
        key(inner, 'Enter');
        expect(pressed).toHaveBeenCalledWith('A');
        expect(onConnect).not.toHaveBeenCalled();
        key(inner, 'ArrowRight');
        expect(live().textContent).toBe('Target B. Press Enter to connect.'); // unchanged
    });
});

describe('other layouts and moving the selection', () => {
    it('starts a connection with the C key of a non-Latin layout', () => {
        const nodes: KGraphNode[] = [{ id: 'a', type: 'ports', position: { x: 0, y: 0 }, data: { label: 'A' } }];
        render(<KGraphCanvas nodes={nodes} edges={[]} nodeTypes={{ ports: Ports }} onConnect={vi.fn()} showMiniMap={false} />);
        act(() => wrapper('a').focus());
        key(wrapper('a'), 'с', { code: 'KeyC' }); // Cyrillic es
        expect(live().textContent).toMatch(/^Connecting from A/);
        key(wrapper('a'), 'Escape');
        // On a Latin layout the character decides, not the place of the key.
        key(wrapper('a'), 'j', { code: 'KeyC' });
        expect(live().textContent).toBe('Connecting stopped.');
    });

    it('moves the whole selection when the focused node is in it, one history entry per press', async () => {
        const start: KGraphNode[] = [
            { id: 'a', type: 'default', position: { x: 0, y: 0 }, data: { label: 'A' }, selected: true },
            { id: 'b', type: 'default', position: { x: 300, y: 0 }, data: { label: 'B' }, selected: true },
            { id: 'c', type: 'default', position: { x: 600, y: 0 }, data: { label: 'C' } },
        ];
        const store = createGraphHistory({ nodes: start, edges: [] });
        function App() {
            const g = useGraphHistory(store);
            return <KGraphCanvas nodes={g.nodes} edges={g.edges} onNodesChange={g.onNodesChange} showMiniMap={false} />;
        }
        render(<App />);
        act(() => wrapper('a').focus());
        key(wrapper('a'), 'ArrowDown', { shiftKey: true });
        await act(async () => {});
        key(wrapper('a'), 'ArrowDown', { shiftKey: true });
        await act(async () => {});
        const at = (id: string) => store.getState().nodes.find((n) => n.id === id)!.position;
        expect([at('a'), at('b'), at('c')]).toEqual([{ x: 0, y: 32 }, { x: 300, y: 32 }, { x: 600, y: 0 }]);
        // A node that is not selected moves alone.
        act(() => wrapper('c').focus());
        key(wrapper('c'), 'ArrowRight', { shiftKey: true });
        await act(async () => {});
        expect([at('a'), at('c')]).toEqual([{ x: 0, y: 32 }, { x: 616, y: 0 }]);
        let undone = 0;
        act(() => {
            while (store.undo()) undone++;
        });
        expect(undone).toBe(3);
    });
});

describe('rows in reading order', () => {
    it('puts aria-rowindex on the rows and aria-rowcount on the grid', () => {
        function G() {
            const [nodes, setNodes] = useState<KGraphNode[]>([
                { id: 'low', type: 'default', position: { x: 0, y: 300 }, data: { label: 'Low' } },
                { id: 'top', type: 'default', position: { x: 0, y: 0 }, data: { label: 'Top' } },
                { id: 'gone', type: 'default', position: { x: 0, y: 100 }, data: { label: 'Gone' }, hidden: true },
            ]);
            return <KGraphCanvas nodes={nodes} edges={[]} onNodesChange={(c) => setNodes((ns) => applyNodeChanges(c, ns))} showMiniMap={false} />;
        }
        render(<G />);
        expect(screen.getByRole('grid').getAttribute('aria-rowcount')).toBe('2');
        expect(wrapper('top').getAttribute('aria-rowindex')).toBe('1');
        expect(wrapper('low').getAttribute('aria-rowindex')).toBe('2');
        act(() => wrapper('low').focus());
        key(wrapper('low'), 'ArrowUp', { shiftKey: true });
        for (let i = 0; i < 20; i++) key(wrapper('low'), 'ArrowUp', { shiftKey: true });
        expect(wrapper('low').getAttribute('aria-rowindex')).toBe('1');
        expect(wrapper('top').getAttribute('aria-rowindex')).toBe('2');
    });
});
