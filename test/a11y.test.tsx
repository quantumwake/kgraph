// @vitest-environment jsdom
// axe on every example and on an Alethic editor. Colour contrast needs a layout
// engine (jsdom has none) and the page-level rules need a whole page, so they
// are checked in a browser, not here.
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { act, cleanup, render } from '@testing-library/react';
import axe from 'axe-core';
import type React from 'react';
import App from '../examples/src/App';
import BasicGraph from '../examples/BasicGraph';
import CustomNodes from '../examples/CustomNodes';
import CustomEdges from '../examples/CustomEdges';
import DragAndDrop from '../examples/DragAndDrop';
import ViewportControls from '../examples/ViewportControls';
import InteractiveCallbacks from '../examples/InteractiveCallbacks';
import CanvasOptions from '../examples/CanvasOptions';
import LargeGraph from '../examples/LargeGraph';
import MiniMapOptions from '../examples/MiniMapOptions';
import AnchorsAndPaths from '../examples/AnchorsAndPaths';
import AutoLayout from '../examples/AutoLayout';
import DiagramStudio from '../examples/diagram/DiagramStudio';
import { KGraphCanvas, NodePalette, useGraphHistory } from '../src/index';
import { AlethicNodeProvider, alethicNodeTypes, alethicPaletteItems, alethicToKGraph, type AlethicGraph } from '../src/ism/index';

afterEach(cleanup);
beforeAll(() => {
    globalThis.ResizeObserver ??= class {
        observe() {}
        unobserve() {}
        disconnect() {}
    } as unknown as typeof ResizeObserver;
});

const OFF = { 'color-contrast': { enabled: false }, region: { enabled: false }, 'page-has-heading-one': { enabled: false }, 'landmark-one-main': { enabled: false } };

async function violations(node: React.ReactElement) {
    const { container } = render(<div style={{ width: 1000, height: 700 }}>{node}</div>);
    await act(async () => {});
    const result = await axe.run(container, { rules: OFF });
    return result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(' | ')}`);
}

const examples: [string, React.ComponentType][] = [
    ['App (examples shell)', App],
    ['Basic Graph', BasicGraph],
    ['Custom Nodes', CustomNodes],
    ['Custom Edges', CustomEdges],
    ['Drag & Drop', DragAndDrop],
    ['Viewport Controls', ViewportControls],
    ['Interactive Callbacks', InteractiveCallbacks],
    ['Canvas Options', CanvasOptions],
    ['Large Graph', LargeGraph],
    ['MiniMap & Background', MiniMapOptions],
    ['Anchors & Paths', AnchorsAndPaths],
    ['Auto Layout', AutoLayout],
    ['Diagram Studio', DiagramStudio],
];

describe('axe', () => {
    for (const [name, Example] of examples) {
        it(`finds nothing in the example "${name}"`, async () => {
            expect(await violations(<Example />)).toEqual([]);
        });
    }

    it('finds nothing in an Alethic editor (palette, nodes, rename)', async () => {
        const graph: AlethicGraph = {
            states: [{ id: 's', name: 'rows' }],
            processors: [{ id: 'p', name: 'step', kind: 'expression', settings: {} }, { id: 'u', name: 'later', kind: 'vector_search' as never, settings: {} }],
            routes: [{ id: 'r', direction: 'input', state_id: 's', processor_id: 'p' }],
            prompts: [],
        };
        function Editor() {
            const h = useGraphHistory(alethicToKGraph(graph));
            return (
                <AlethicNodeProvider value={{ onRename: () => {} }}>
                    <KGraphCanvas nodes={h.nodes} edges={h.edges} nodeTypes={alethicNodeTypes} onNodesChange={h.onNodesChange} ariaLabel="Project graph">
                        <NodePalette items={alethicPaletteItems()} onActivate={() => {}} />
                    </KGraphCanvas>
                </AlethicNodeProvider>
            );
        }
        expect(await violations(<Editor />)).toEqual([]);
    });
});
