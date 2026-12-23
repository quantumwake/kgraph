// @vitest-environment jsdom
// With keyboardNavigation={false} the canvas gives back the 0.6.0 DOM exactly.
// test/fixtures/canvas-0.6.0.html is this render's innerHTML from 0.6.0
// (commit 3f254b8), where the canvas had no keyboardNavigation prop.
import { afterEach, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import want from './fixtures/canvas-0.6.0.html?raw';
import { Handle, KGraphCanvas } from '../src/index';
import type { NodeComponentProps } from '../src/types';

afterEach(cleanup);
globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
} as unknown as typeof ResizeObserver;

function Box({ data }: NodeComponentProps) {
    return (<div><Handle id="in" type="target" position="left" /><span>{data.label}</span><button type="button">Edit</button><Handle id="out" type="source" position="right" /></div>);
}

it('renders the 0.6.0 markup with keyboardNavigation={false}', () => {
    const { container } = render(
        <KGraphCanvas
            nodes={[
                { id: 'a', type: 'box', position: { x: 0, y: 0 }, data: { label: 'A' } },
                { id: 'b', type: 'box', position: { x: 300, y: 0 }, data: { label: 'B' }, selected: true },
                { id: 'c', type: 'default', position: { x: 0, y: 200 }, data: { label: 'C' } },
            ]}
            edges={[{ id: 'ab', source: 'a', target: 'b', sourceHandle: 'out', targetHandle: 'in' }]}
            nodeTypes={{ box: Box }}
            onNodesChange={() => {}}
            onConnect={() => {}}
            keyboardNavigation={false}
        />,
    );
    expect(container.innerHTML + '\n').toBe(want);
});
