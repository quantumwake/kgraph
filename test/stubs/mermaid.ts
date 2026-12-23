// The examples' Mermaid preview loads `mermaid` on demand; the a11y tests need no real one.
const mermaid = {
    initialize(_config?: unknown) {},
    async render(id: string, _text?: string) {
        return { svg: `<svg id="${id}" role="img" aria-label="Mermaid preview"></svg>` };
    },
};
export default mermaid;
