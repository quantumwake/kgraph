// @vitest-environment jsdom
// A type name is a key into nodeTypes / edgeTypes: one that Object.prototype has must not reach it.
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { KGraphCanvas } from '../src/index';
import { readNodeDrag, NODE_DRAG_TYPE } from '../src/palette/drag';
import type { KGraphEdge, KGraphNode } from '../src/types';
import { FakeDataTransfer, asDataTransfer } from './dom';

afterEach(cleanup);
beforeAll(() => {
    globalThis.ResizeObserver ??= class {
        observe() {}
        unobserve() {}
        disconnect() {}
    } as unknown as typeof ResizeObserver;
});

describe('type names that reach a prototype', () => {
    it('refuses a drag payload type that is a prototype key', () => {
        for (const type of ['__proto__', 'constructor', 'prototype', 'toString', 'hasOwnProperty']) {
            const dt = new FakeDataTransfer();
            dt.setData(NODE_DRAG_TYPE, JSON.stringify({ type }));
            expect(readNodeDrag(asDataTransfer(dt)), type).toEqual({ ok: false, reason: 'invalid' });
        }
    });

    it('draws the default node for a node type that is an Object.prototype key', () => {
        const odd: KGraphNode[] = [{ id: 'x', type: 'toString', position: { x: 0, y: 0 }, data: { label: 'still here' } }, { id: 'y', type: 'constructor', position: { x: 0, y: 0 }, data: { label: 'and here' } }];
        const edges: KGraphEdge[] = [{ id: 'xy', source: 'x', target: 'y', type: 'constructor' }];
        render(<KGraphCanvas nodes={odd} edges={edges} showMiniMap={false} />);
        expect(screen.getByText('still here')).toBeTruthy();
        expect(screen.getByText('and here')).toBeTruthy();
    });

});
