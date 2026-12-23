// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import {
    AlethicNode, AlethicNodeProvider, alethicNodeStatus, alethicNameKey, alethicToKGraph, createAlethicNode, kgraphToAlethic,
    type AlethicGraph,
} from '../src/ism/index';

afterEach(cleanup);

const id = (n: number) => `0193e000-0000-7000-8000-${n.toString(16).padStart(12, '0')}`;

describe('kgraphToAlethic with a node id that differs from its API object', () => {
    it('reports id_mismatch and does not throw', () => {
        const s = createAlethicNode('state', { id: id(1), name: 's', position: { x: 0, y: 0 } });
        const moved = { ...s, id: 'other' };
        let result: ReturnType<typeof kgraphToAlethic> | undefined;
        expect(() => {
            result = kgraphToAlethic([moved], []);
        }).not.toThrow();
        expect(result!.problems).toEqual([{ path: 'nodes[0]', code: 'id_mismatch' }]);
        expect(result!.graph.states).toEqual([]);
        expect(result!.layout.positions).toEqual([]);
    });
});

describe('a rename kept on blur does not pull the focus back', () => {
    it('leaves the focus where the user put it', async () => {
        const onRename = vi.fn();
        const n = createAlethicNode('llm', { id: id(1), name: 'answer', position: { x: 0, y: 0 } });
        render(
            <AlethicNodeProvider value={{ onRename }}>
                <AlethicNode id={n.id} type={n.type} data={n.data} selected={false} />
                <button type="button">elsewhere</button>
            </AlethicNodeProvider>,
        );
        fireEvent.click(screen.getByRole('button', { name: 'Rename answer' }));
        fireEvent.change(screen.getByRole('textbox'), { target: { value: 'kept' } });
        const elsewhere = screen.getByRole('button', { name: 'elsewhere' });
        act(() => elsewhere.focus());
        await act(async () => {});
        expect(onRename).toHaveBeenCalledWith(id(1), 'kept');
        expect(document.activeElement).toBe(elsewhere);
    });
});

describe('alethicNameKey matches the engine key', () => {
    it('uses simple lower case per code point and removes Cf, variation selectors and default ignorables', () => {
        expect(alethicNameKey('İstanbul')).toBe('istanbul');
        expect(alethicNameKey('ΟΔΟΣ')).toBe('οδοσ'); // no final-sigma context
        expect(alethicNameKey('a\u{E0100}b')).toBe('ab');
        expect(alethicNameKey('\u0600a')).toBe('a');
        expect(alethicNameKey('a\u115Fb\u3164c')).toBe('abc');
        expect(alethicNameKey('caf\u00e9')).toBe(alethicNameKey('CAFE\u0301'));
    });
});

describe('alethicNodeStatus', () => {
    it('shows "idle" for a status that is an Object.prototype key', () => {
        expect(alethicNodeStatus({ status: 'toString' })).toBe('idle');
        expect(alethicNodeStatus({ status: 'constructor' })).toBe('idle');
    });
});

describe('a route whose direction changes', () => {
    it('drops the fields of the old direction', () => {
        const graph: AlethicGraph = {
            states: [{ id: id(1), name: 's' }],
            processors: [{ id: id(11), name: 'p', kind: 'expression', settings: {} }],
            routes: [{ id: id(21), direction: 'input', state_id: id(1), processor_id: id(11), start: 'manual', condition: 'true', extra: 1 }],
            prompts: [],
        };
        const k = alethicToKGraph(graph);
        const flipped = k.edges.map((e) => ({ ...e, source: e.target, target: e.source }));
        const back = kgraphToAlethic(k.nodes, flipped);
        expect(back.graph.routes).toEqual([{ id: id(21), direction: 'output', state_id: id(1), processor_id: id(11), extra: 1 }]);
    });
});
