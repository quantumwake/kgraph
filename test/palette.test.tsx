// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import type React from 'react';
import { NodePalette, type PaletteItem } from '../src/palette/NodePalette';
import { NODE_DRAG_MAX_LENGTH, NODE_DRAG_TYPE, hasNodeDrag, readNodeDrag, setNodeDrag, useNodeDrop } from '../src/palette/drag';
import { FakeDataTransfer, asDataTransfer } from './dom';

afterEach(cleanup);

const withRaw = (raw: string) => {
    const dt = new FakeDataTransfer();
    dt.setData(NODE_DRAG_TYPE, raw);
    return asDataTransfer(dt);
};

describe('setNodeDrag / readNodeDrag', () => {
    it('round-trips a payload under the drag type', () => {
        const dt = new FakeDataTransfer();
        setNodeDrag(asDataTransfer(dt), { type: 'processor', label: 'LLM', data: { kind: 'llm' } });
        expect(dt.types).toEqual([NODE_DRAG_TYPE]);
        expect(hasNodeDrag(asDataTransfer(dt))).toBe(true);
        expect(readNodeDrag(asDataTransfer(dt))).toEqual({ ok: true, payload: { type: 'processor', label: 'LLM', data: { kind: 'llm' } } });
    });

    it('refuses a drag with no payload (text, a link, a file)', () => {
        const dt = new FakeDataTransfer();
        dt.setData('text/plain', 'hello');
        expect(hasNodeDrag(asDataTransfer(dt))).toBe(false);
        expect(readNodeDrag(asDataTransfer(dt))).toEqual({ ok: false, reason: 'missing' });
        expect(readNodeDrag(null)).toEqual({ ok: false, reason: 'missing' });
    });

    it('refuses a payload that is not JSON or not the payload shape', () => {
        const bad = ['{', '"x"', '[]', 'null', '{}', '{"type":""}', '{"type":"  "}', '{"type":3}', '{"type":"a","label":3}', '{"type":"a","data":[1]}', '{"type":"a","data":"x"}'];
        for (const raw of bad) expect(readNodeDrag(withRaw(raw)), raw).toEqual({ ok: false, reason: 'invalid' });
    });

    it('refuses data with a prototype key at any depth', () => {
        for (const raw of ['{"type":"a","data":{"__proto__":{"x":1}}}', '{"type":"a","data":{"a":{"constructor":{}}}}', '{"type":"a","data":{"a":[{"prototype":1}]}}']) {
            expect(readNodeDrag(withRaw(raw)), raw).toEqual({ ok: false, reason: 'invalid' });
        }
        expect(({} as Record<string, unknown>).x).toBeUndefined();
    });

    it('refuses a payload that is too long', () => {
        const raw = JSON.stringify({ type: 'a', data: { pad: 'x'.repeat(NODE_DRAG_MAX_LENGTH) } });
        expect(readNodeDrag(withRaw(raw))).toEqual({ ok: false, reason: 'too_long' });
    });

    it('drops unknown fields, and refuses what the host does not accept', () => {
        expect(readNodeDrag(withRaw('{"type":"a","extra":1}'))).toEqual({ ok: true, payload: { type: 'a' } });
        expect(readNodeDrag(withRaw('{"type":"a"}'), (p) => p.type === 'b')).toEqual({ ok: false, reason: 'refused' });
    });
});

describe('useNodeDrop', () => {
    const dragEvent = (dt: FakeDataTransfer) => ({ dataTransfer: asDataTransfer(dt), preventDefault() {} }) as unknown as React.DragEvent;

    it('shows "no drop" for other drags and "copy" for a payload', () => {
        const { result } = renderHook(() => useNodeDrop({ onDropNode: vi.fn() }));
        const other = new FakeDataTransfer();
        other.setData('text/plain', 'x');
        result.current.onDragOver(dragEvent(other));
        expect(other.dropEffect).toBe('none');
        const ours = new FakeDataTransfer();
        setNodeDrag(asDataTransfer(ours), { type: 'a' });
        result.current.onDragOver(dragEvent(ours));
        expect(ours.dropEffect).toBe('copy');
    });

    it('passes a checked payload and the canvas position, and reports a refusal', () => {
        const onDropNode = vi.fn();
        const onRefuse = vi.fn();
        const { result } = renderHook(() => useNodeDrop({ onDropNode, onRefuse, accept: (p) => p.type === 'state' }));
        const ok = new FakeDataTransfer();
        setNodeDrag(asDataTransfer(ok), { type: 'state', data: { kind: 'state' } });
        result.current.onDrop(dragEvent(ok), { x: 10, y: 20 });
        expect(onDropNode).toHaveBeenCalledWith({ type: 'state', data: { kind: 'state' } }, { x: 10, y: 20 }, expect.anything());
        const no = new FakeDataTransfer();
        setNodeDrag(asDataTransfer(no), { type: 'other' });
        result.current.onDrop(dragEvent(no), { x: 0, y: 0 });
        expect(onRefuse).toHaveBeenCalledWith('refused', expect.anything());
        expect(onDropNode).toHaveBeenCalledTimes(1);
    });
});

describe('NodePalette', () => {
    const items: PaletteItem[] = [
        { type: 'state', label: 'State', group: 'Data', description: 'Rows' },
        { type: 'processor', label: 'LLM', group: 'Processors', data: { kind: 'llm' } },
        { type: 'processor', label: 'Join', group: 'Processors', data: { kind: 'join' }, disabled: true },
        { type: 'processor', label: 'Script', group: 'Processors', data: { kind: 'wasm' } },
    ];

    it('is a named vertical toolbar with named groups and one item in the tab order', () => {
        render(<NodePalette items={items} label="Add a node" />);
        const bar = screen.getByRole('toolbar', { name: 'Add a node' });
        expect(bar.getAttribute('aria-orientation')).toBe('vertical');
        expect(screen.getByRole('group', { name: 'Data' })).toBeTruthy();
        expect(screen.getByRole('group', { name: 'Processors' })).toBeTruthy();
        const buttons = screen.getAllByRole('button');
        expect(buttons.map((b) => b.textContent)).toEqual(['StateRows', 'LLM', 'Join', 'Script']);
        expect(buttons.map((b) => b.tabIndex)).toEqual([0, -1, -1, -1]);
    });

    it('moves focus with the arrow keys, Home and End, and wraps', () => {
        render(<NodePalette items={items} />);
        const [state, llm, join, script] = screen.getAllByRole('button');
        state.focus();
        fireEvent.keyDown(state, { key: 'ArrowDown' });
        expect(document.activeElement).toBe(llm);
        expect(llm.tabIndex).toBe(0);
        expect(state.tabIndex).toBe(-1);
        fireEvent.keyDown(llm, { key: 'ArrowDown' });
        expect(document.activeElement).toBe(join); // a disabled item stays reachable
        fireEvent.keyDown(join, { key: 'End' });
        expect(document.activeElement).toBe(script);
        fireEvent.keyDown(script, { key: 'ArrowDown' });
        expect(document.activeElement).toBe(state);
        fireEvent.keyDown(state, { key: 'ArrowUp' });
        expect(document.activeElement).toBe(script);
        fireEvent.keyDown(script, { key: 'Home' });
        expect(document.activeElement).toBe(state);
    });

    it('activates an item with Enter, Space and a click', () => {
        const onActivate = vi.fn();
        render(<NodePalette items={items} onActivate={onActivate} />);
        const [state, llm] = screen.getAllByRole('button');
        fireEvent.keyDown(state, { key: 'Enter' });
        fireEvent.keyDown(llm, { key: ' ' });
        fireEvent.click(llm);
        expect(onActivate.mock.calls.map((c) => c[0].label)).toEqual(['State', 'LLM', 'LLM']);
    });

    it('refuses to drag or activate a disabled item, and says it is disabled', () => {
        const onActivate = vi.fn();
        render(<NodePalette items={items} onActivate={onActivate} />);
        const join = screen.getByRole('button', { name: 'Join' });
        expect(join.getAttribute('aria-disabled')).toBe('true');
        expect(join.getAttribute('draggable')).toBe('false');
        fireEvent.keyDown(join, { key: 'Enter' });
        fireEvent.click(join);
        expect(onActivate).not.toHaveBeenCalled();
        const dt = new FakeDataTransfer();
        fireEvent.dragStart(join, { dataTransfer: dt });
        expect(dt.types).toEqual([]);
    });

    it('puts the item payload on a drag', () => {
        render(<NodePalette items={items} />);
        const llm = screen.getByRole('button', { name: 'LLM' });
        expect(llm.getAttribute('draggable')).toBe('true');
        const dt = new FakeDataTransfer();
        fireEvent.dragStart(llm, { dataTransfer: dt });
        expect(readNodeDrag(asDataTransfer(dt))).toEqual({ ok: true, payload: { type: 'processor', label: 'LLM', data: { kind: 'llm' } } });
    });

    it('keeps a focus position that is valid when the items shrink', () => {
        const { rerender } = render(<NodePalette items={items} />);
        const buttons = screen.getAllByRole('button');
        act(() => buttons[3].focus());
        rerender(<NodePalette items={items.slice(0, 2)} />);
        expect(screen.getAllByRole('button').map((b) => b.tabIndex)).toEqual([-1, 0]);
    });
});
