import { useEffect, useId, useState } from 'react';

// Mermaid is large: load it the first time the preview is shown.
const loadMermaid = () => import('mermaid').then(({ default: mermaid }) => {
    mermaid.initialize({ startOnLoad: false, theme: 'dark', securityLevel: 'strict', fontFamily: 'inherit' });
    return mermaid;
});
let mermaidReady: ReturnType<typeof loadMermaid> | null = null;

/**
 * The same text rendered by Mermaid itself — an independent check that what
 * the canvas writes is valid Mermaid and means the same thing.
 */
export function MermaidPreview({ text }: { text: string }) {
    const id = `mmd-${useId().replace(/:/g, '')}`;
    const [svg, setSvg] = useState('');
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        let live = true;
        const t = setTimeout(() => {
            (mermaidReady ??= loadMermaid()).then((mermaid) => mermaid.render(id, text)).then(
                (r) => { if (live) { setSvg(r.svg); setError(null); } },
                (e: unknown) => { if (live) setError(e instanceof Error ? e.message : String(e)); },
            );
        }, 250);
        return () => { live = false; clearTimeout(t); };
    }, [id, text]);

    return (
        <div style={{ height: '100%', overflow: 'auto', padding: 16, background: '#0b0b0d' }}>
            {error && <div style={{ color: '#fb7185', fontSize: 12, fontFamily: 'ui-monospace, monospace', whiteSpace: 'pre-wrap', marginBottom: 12 }}>Mermaid: {error}</div>}
            <div dangerouslySetInnerHTML={{ __html: svg }} style={{ opacity: error ? 0.4 : 1 }} />
        </div>
    );
}
