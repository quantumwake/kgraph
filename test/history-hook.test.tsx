// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { KGraphCanvas } from '../src/index';
import { createGraphHistory } from '../src/history/history';
import { historyShortcut, useGraphHistory } from '../src/history/useGraphHistory';
import type { KGraphNode } from '../src/types';

afterEach(cleanup);
beforeAll(() => {
    // jsdom has no ResizeObserver; the canvas only needs it to exist.
    globalThis.ResizeObserver ??= class {
        observe() {}
        unobserve() {}
        disconnect() {}
    } as unknown as typeof ResizeObserver;
});

const node = (id: string, x = 0): KGraphNode => ({ id, type: 'default', position: { x, y: 0 }, data: { label: id } });
const key = (k: string, mods: Partial<Record<'metaKey' | 'ctrlKey' | 'shiftKey' | 'altKey', boolean>> = {}, target: EventTarget | null = null) =>
    ({ key: k, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, target, ...mods });

describe('historyShortcut', () => {
    it('maps Mod+Z, Mod+Shift+Z and Mod+Y, with ⌘ or Ctrl', () => {
        expect(historyShortcut(key('z', { metaKey: true }))).toBe('undo');
        expect(historyShortcut(key('z', { ctrlKey: true }))).toBe('undo');
        expect(historyShortcut(key('Z', { metaKey: true, shiftKey: true }))).toBe('redo');
        expect(historyShortcut(key('y', { ctrlKey: true }))).toBe('redo');
    });

    it('refuses other keys, no modifier, Alt, and Mod+Y when turned off', () => {
        expect(historyShortcut(key('z'))).toBeNull();
        expect(historyShortcut(key('a', { metaKey: true }))).toBeNull();
        expect(historyShortcut(key('z', { metaKey: true, altKey: true }))).toBeNull();
        expect(historyShortcut(key('y', { ctrlKey: true, shiftKey: true }))).toBeNull();
        expect(historyShortcut(key('y', { ctrlKey: true }), { modY: false })).toBeNull();
    });

    it('leaves a text field its own undo, unless told not to', () => {
        const input = document.createElement('input');
        expect(historyShortcut(key('z', { metaKey: true }, input))).toBeNull();
        expect(historyShortcut(key('z', { metaKey: true }, input), { ignoreEditable: false })).toBe('undo');
        // (jsdom has no isContentEditable, so a textarea stands for the other fields.)
        expect(historyShortcut(key('z', { metaKey: true }, document.createElement('textarea')))).toBeNull();
    });
});

describe('useGraphHistory', () => {
    it('owns the graph, and updates canUndo / canRedo after a change', async () => {
        const { result } = renderHook(() => useGraphHistory({ nodes: [node('a')], edges: [] }));
        expect(result.current.canUndo).toBe(false);
        await act(async () => {
            result.current.onNodesChange([{ type: 'add', item: node('b') }]);
        });
        expect(result.current.nodes.map((n) => n.id)).toEqual(['a', 'b']);
        expect(result.current.canUndo).toBe(true);
        expect(result.current.nextUndo?.kind).toBe('add');
        act(() => {
            result.current.undo();
        });
        expect(result.current.nodes.map((n) => n.id)).toEqual(['a']);
        expect(result.current.canRedo).toBe(true);
    });

    it('uses a store the host made', async () => {
        const store = createGraphHistory({ nodes: [node('a')], edges: [] });
        const { result } = renderHook(() => useGraphHistory(store));
        expect(result.current.history).toBe(store);
        await act(async () => {
            store.updateNodeData('a', { label: 'A2' });
        });
        expect(result.current.nodes[0].data.label).toBe('A2');
        expect(result.current.canUndo).toBe(true);
    });

    it('undoes and redoes from the keyboard around a canvas, and not inside a text field', async () => {
        function App() {
            const h = useGraphHistory({ nodes: [node('a'), node('b', 100)], edges: [] });
            return (
                <div data-testid="wrap" onKeyDown={h.onKeyDown}>
                    <input aria-label="field" />
                    <button type="button" onClick={() => h.history.updateNodeData('a', { label: 'changed' })}>edit</button>
                    <span data-testid="label">{h.nodes[0].data.label}</span>
                    <div style={{ width: 400, height: 300 }}>
                        <KGraphCanvas nodes={h.nodes} edges={h.edges} onNodesChange={h.onNodesChange} onEdgesChange={h.onEdgesChange} showMiniMap={false} />
                    </div>
                </div>
            );
        }
        const { container } = render(<App />);
        const canvas = container.querySelector('.kgraph-canvas') as HTMLElement;
        await act(async () => {
            fireEvent.click(screen.getByText('edit'));
        });
        expect(screen.getByTestId('label').textContent).toBe('changed');

        // In a text field, Mod+Z is the field's own.
        fireEvent.keyDown(screen.getByLabelText('field'), { key: 'z', metaKey: true });
        expect(screen.getByTestId('label').textContent).toBe('changed');

        // On the canvas, it undoes; Mod+Shift+Z redoes.
        act(() => {
            fireEvent.keyDown(canvas, { key: 'z', metaKey: true });
        });
        expect(screen.getByTestId('label').textContent).toBe('a');
        act(() => {
            fireEvent.keyDown(canvas, { key: 'z', ctrlKey: true, shiftKey: true });
        });
        expect(screen.getByTestId('label').textContent).toBe('changed');

        // Delete on the canvas removes the selection; undo brings it back.
        await act(async () => {
            fireEvent.mouseDown(container.querySelector('[data-kgraph-node="b"]')!, { button: 0 });
            fireEvent.mouseUp(window);
        });
        await act(async () => {
            fireEvent.keyDown(canvas, { key: 'Delete' });
        });
        expect(container.querySelector('[data-kgraph-node="b"]')).toBeNull();
        act(() => {
            fireEvent.keyDown(canvas, { key: 'z', metaKey: true });
        });
        expect(container.querySelector('[data-kgraph-node="b"]')).not.toBeNull();
    });
});
