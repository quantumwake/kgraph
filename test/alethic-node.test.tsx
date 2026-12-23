// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { KGraphCanvas, NodePalette, useGraphHistory, useNodeDrop } from '../src/index';
import {
    AlethicNode, AlethicNodeProvider, ALETHIC_TRANSIENT_DATA_KEYS, alethicNodeTypes, alethicPaletteItems, alethicToKGraph,
    checkAlethicConnection, createAlethicNode, kgraphToAlethic, renameAlethicNode,
    type AlethicGraph, type AlethicNodeKind, type AlethicPaletteData,
} from '../src/ism/index';
import { ALETHIC_PROCESSOR_KINDS, alethicNameKey, alethicObject } from '../src/ism/alethic/model';
import type { NodeComponentProps } from '../src/types';
import { FakeDataTransfer } from './dom';

afterEach(cleanup);
beforeAll(() => {
    globalThis.ResizeObserver ??= class {
        observe() {}
        unobserve() {}
        disconnect() {}
    } as unknown as typeof ResizeObserver;
});

const id = (n: number) => `0193e000-0000-7000-8000-${n.toString(16).padStart(12, '0')}`;

function props(kind: AlethicNodeKind, extra: Record<string, unknown> = {}, name = 'answer'): NodeComponentProps {
    const n = createAlethicNode(kind, { id: id(1), name, position: { x: 0, y: 0 } });
    return { id: n.id, type: n.type, data: { ...n.data, ...extra }, selected: false };
}

const ports = (container: HTMLElement) =>
    [...container.querySelectorAll('[data-handleid]')].map((h) => `${h.getAttribute('data-handleid')}:${h.getAttribute('data-handletype')}:${h.getAttribute('data-handleposition')}`);

describe('AlethicNode', () => {
    it('shows the kind, the name, and a status dot with its word, and names the card', () => {
        render(<AlethicNode {...props('llm')} />);
        const card = screen.getByRole('group', { name: 'LLM answer, idle' });
        expect(card.getAttribute('data-kind')).toBe('llm');
        expect(card.textContent).toContain('LLM');
        expect(card.textContent).toContain('answer');
        expect(card.querySelector('.kgraph-alethic-status')!.textContent).toBe('idle');
    });

    it('has the ports of its kind', () => {
        const cases: [AlethicNodeKind, string[]][] = [
            ['state', ['in:target:left', 'out:source:right']],
            ['llm', ['in:target:left', 'out:source:right']],
            ['join', ['in:target:left', 'out:source:right']],
            ['expression', ['in:target:left', 'out:source:right']],
            ['wasm', ['in:target:left', 'out:source:right']],
            ['file_source', ['out:source:right']],
            ['table_sink', ['in:target:left']],
        ];
        for (const [kind, want] of cases) {
            const { container, unmount } = render(<AlethicNode {...props(kind)} />);
            expect(ports(container), kind).toEqual(want);
            unmount();
        }
    });

    it('shows a runtime status, a status label, and "disabled" for a disabled processor', () => {
        const { rerender } = render(<AlethicNode {...props('wasm', { status: 'running' })} />);
        expect(screen.getByRole('group').getAttribute('data-status')).toBe('running');
        rerender(<AlethicNode {...props('wasm', { status: 'running', statusLabel: 'running 3/10' })} />);
        expect(screen.getByRole('group', { name: 'Script answer, running 3/10' })).toBeTruthy();
        const disabled = props('llm');
        disabled.data.processor.enabled = false;
        rerender(<AlethicNode {...disabled} />);
        expect(screen.getByRole('group', { name: 'LLM answer, disabled' })).toBeTruthy();
        rerender(<AlethicNode {...props('llm', { status: 'bogus' })} />);
        expect(screen.getByRole('group').getAttribute('data-status')).toBe('idle');
    });

    it('draws a read-only fallback card for a kind it does not know', () => {
        const { container } = render(
            <AlethicNodeProvider value={{ onRename: vi.fn() }}>
                <AlethicNode id="x" type="processor" data={{ processor: { id: 'x', name: 'later', kind: 'vector_search', settings: {} } }} selected={false} />
            </AlethicNodeProvider>,
        );
        const card = screen.getByRole('group', { name: 'vector_search later, unknown kind' });
        expect(card.textContent).toContain('vector_search');
        expect(card.textContent).toContain('Unknown kind');
        expect(card.textContent).toContain('later');
        expect(ports(container)).toEqual(['in:target:left', 'out:source:right']);
        expect(screen.queryByRole('button')).toBeNull();
    });

    it('falls back to the node type and id when there is no API object', () => {
        render(<AlethicNode id="n1" type="processor" data={{}} selected={false} />);
        expect(screen.getByRole('group', { name: 'processor n1, unknown kind' })).toBeTruthy();
    });

    it('has no rename control without onRename, or when read only', () => {
        const { rerender } = render(<AlethicNode {...props('llm')} />);
        expect(screen.queryByRole('button')).toBeNull();
        rerender(<AlethicNodeProvider value={{ onRename: vi.fn(), readOnly: true }}><AlethicNode {...props('llm')} /></AlethicNodeProvider>);
        expect(screen.queryByRole('button')).toBeNull();
        fireEvent.doubleClick(screen.getByText('answer'));
        expect(screen.queryByRole('textbox')).toBeNull();
    });

    it('renames from the keyboard: button, type, Enter; focus goes back to the button', async () => {
        const onRename = vi.fn();
        render(<AlethicNodeProvider value={{ onRename }}><AlethicNode {...props('llm')} /></AlethicNodeProvider>);
        const button = screen.getByRole('button', { name: 'Rename answer' });
        fireEvent.click(button);
        const field = screen.getByRole('textbox', { name: 'Name of llm answer' });
        expect(document.activeElement).toBe(field);
        fireEvent.change(field, { target: { value: '  ask  ' } });
        fireEvent.keyDown(field, { key: 'Enter' });
        expect(onRename).toHaveBeenCalledWith(id(1), 'ask');
        expect(screen.queryByRole('textbox')).toBeNull();
        await act(async () => {});
        expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Rename answer' }));
    });

    it('drops an edit on Escape, and does not call onRename for the same name', () => {
        const onRename = vi.fn();
        render(<AlethicNodeProvider value={{ onRename }}><AlethicNode {...props('state')} /></AlethicNodeProvider>);
        fireEvent.doubleClick(screen.getByText('answer'));
        const field = screen.getByRole('textbox');
        fireEvent.change(field, { target: { value: 'other' } });
        fireEvent.keyDown(field, { key: 'Escape' });
        expect(screen.queryByRole('textbox')).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Rename answer' }));
        fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter' });
        expect(onRename).not.toHaveBeenCalled();
    });

    it('refuses a name the API refuses, and says why', () => {
        const onRename = vi.fn();
        render(<AlethicNodeProvider value={{ onRename }}><AlethicNode {...props('llm')} /></AlethicNodeProvider>);
        fireEvent.click(screen.getByRole('button', { name: 'Rename answer' }));
        const field = screen.getByRole('textbox');
        for (const [value, message] of [
            ['   ', 'A name is required.'],
            ['x'.repeat(201), 'A name has at most 200 characters.'],
            ['a\u0007b', 'A name has no control characters and at least one visible character.'],
        ] as const) {
            fireEvent.change(field, { target: { value } });
            fireEvent.keyDown(field, { key: 'Enter' });
            const alert = screen.getByRole('alert');
            expect(alert.textContent).toBe(message);
            expect(field.getAttribute('aria-invalid')).toBe('true');
            expect(field.getAttribute('aria-describedby')).toBe(alert.id);
        }
        expect(onRename).not.toHaveBeenCalled();
        // Leaving the field with a bad name drops it.
        fireEvent.blur(field);
        expect(screen.queryByRole('textbox')).toBeNull();
        expect(onRename).not.toHaveBeenCalled();
    });

    it('refuses a name the host refuses (a duplicate)', () => {
        const onRename = vi.fn();
        const taken = new Set([alethicNameKey('questions')]);
        const checkName = (_id: string, name: string) => (taken.has(alethicNameKey(name)) ? 'Another state or processor has this name.' : null);
        render(<AlethicNodeProvider value={{ onRename, checkName }}><AlethicNode {...props('llm')} /></AlethicNodeProvider>);
        fireEvent.click(screen.getByRole('button', { name: 'Rename answer' }));
        const field = screen.getByRole('textbox');
        fireEvent.change(field, { target: { value: 'QUESTIONS' } });
        fireEvent.keyDown(field, { key: 'Enter' });
        expect(screen.getByRole('alert').textContent).toBe('Another state or processor has this name.');
        expect(onRename).not.toHaveBeenCalled();
    });

    it('keeps a good name when the field loses focus', () => {
        const onRename = vi.fn();
        render(<AlethicNodeProvider value={{ onRename }}><AlethicNode {...props('llm')} /></AlethicNodeProvider>);
        fireEvent.click(screen.getByRole('button', { name: 'Rename answer' }));
        const field = screen.getByRole('textbox');
        fireEvent.change(field, { target: { value: 'kept' } });
        fireEvent.blur(field);
        expect(onRename).toHaveBeenCalledWith(id(1), 'kept');
    });
});

describe('alethicPaletteItems', () => {
    it('has a state and the six kinds, as payloads createAlethicNode takes', () => {
        const items = alethicPaletteItems();
        expect(items.map((i) => i.data!.kind)).toEqual(['state', ...ALETHIC_PROCESSOR_KINDS]);
        expect(items.map((i) => i.type)).toEqual(['state', 'processor', 'processor', 'processor', 'processor', 'processor', 'processor']);
        expect(items.map((i) => i.group)).toEqual(['Data', 'Processors', 'Processors', 'Processors', 'Processors', 'Processors', 'Processors']);
    });
});

describe('an Alethic editor (palette, canvas, history, mapping)', () => {
    const graph: AlethicGraph = {
        states: [{ id: id(1), name: 'in' }],
        processors: [{ id: id(11), name: 'step', kind: 'expression', settings: { filter: 'true' } }],
        routes: [{ id: id(21), direction: 'input', state_id: id(1), processor_id: id(11) }],
        prompts: [],
    };

    it('drops a kind, renames it, undoes both, and saves the same graph', async () => {
        const start = alethicToKGraph(graph, { positions: [{ node_id: id(1), x: 0, y: 0 }, { node_id: id(11), x: 300, y: 0 }] });
        let latest: ReturnType<typeof useGraphHistory> | null = null;
        let next = 100;
        function Editor() {
            const h = useGraphHistory(start, { transientDataKeys: ALETHIC_TRANSIENT_DATA_KEYS });
            latest = h;
            const drop = useNodeDrop<AlethicPaletteData>({
                accept: (p) => typeof p.data?.kind === 'string',
                onDropNode: (p, position) => h.onNodesChange([{ type: 'add', item: createAlethicNode(p.data!.kind, { id: id(next++), name: `new ${next}`, position }) }]),
            });
            return (
                <AlethicNodeProvider value={{ onRename: (nodeId, name) => h.history.updateNodeData(nodeId, () => renameAlethicNode(h.nodes.find((n) => n.id === nodeId)!, name).data, { label: 'rename' }) }}>
                    <div onKeyDown={h.onKeyDown}>
                        <NodePalette items={alethicPaletteItems()} />
                        <div style={{ width: 600, height: 400 }}>
                            <KGraphCanvas
                                nodes={h.nodes} edges={h.edges} onNodesChange={h.onNodesChange} onEdgesChange={h.onEdgesChange}
                                nodeTypes={alethicNodeTypes} isValidConnection={(c) => !checkAlethicConnection(c, h.nodes, h.edges)}
                                onDrop={drop.onDrop} onDragOver={drop.onDragOver} showMiniMap={false}
                            />
                        </div>
                    </div>
                </AlethicNodeProvider>
            );
        }
        const { container } = render(<Editor />);
        const canvas = container.querySelector('.kgraph-canvas') as HTMLElement;
        expect(screen.getByRole('group', { name: 'State in, idle' })).toBeTruthy();
        expect(screen.getByRole('group', { name: 'Expression step, idle' })).toBeTruthy();

        // Drag "Table sink" from the palette onto the canvas.
        const dt = new FakeDataTransfer();
        fireEvent.dragStart(screen.getByRole('button', { name: /Table sink/ }), { dataTransfer: dt });
        await act(async () => {
            fireEvent.drop(canvas, { dataTransfer: dt, clientX: 50, clientY: 60 });
        });
        const sink = latest!.nodes.find((n) => alethicObject(n)?.id === id(100))!;
        expect(sink.data.processor).toMatchObject({ kind: 'table_sink', settings: {} });
        // A drop of plain text makes nothing.
        const text = new FakeDataTransfer();
        text.setData('text/plain', '{"type":"state"}');
        await act(async () => {
            fireEvent.drop(canvas, { dataTransfer: text });
        });
        expect(latest!.nodes).toHaveLength(3);

        // Rename the processor.
        fireEvent.click(screen.getByRole('button', { name: 'Rename step' }));
        const field = screen.getByRole('textbox');
        fireEvent.change(field, { target: { value: 'filter rows' } });
        await act(async () => {
            fireEvent.keyDown(field, { key: 'Enter' });
        });
        expect(screen.getByRole('group', { name: 'Expression filter rows, idle' })).toBeTruthy();
        expect(latest!.nextUndo).toMatchObject({ kind: 'edit', label: 'rename' });

        // A status from the server does not go into the history.
        act(() => latest!.history.setUnrecorded((s) => ({ ...s, nodes: s.nodes.map((n) => (n.id === id(11) ? { ...n, data: { ...n.data, status: 'running' } } : n)) })));

        // Undo the rename, then the drop.
        act(() => {
            fireEvent.keyDown(canvas, { key: 'z', metaKey: true });
        });
        expect(screen.getByRole('group', { name: 'Expression step, running' })).toBeTruthy();
        act(() => {
            fireEvent.keyDown(canvas, { key: 'z', metaKey: true });
        });
        expect(latest!.nodes).toHaveLength(2);

        // Back to the API form: the same graph as at the start.
        const saved = kgraphToAlethic(latest!.nodes.map((n) => ({ ...n, data: { ...n.data, status: undefined } })), latest!.edges, start.prompts);
        expect(saved.graph).toEqual(graph);
        expect(saved.problems).toEqual([]);
    });
});
