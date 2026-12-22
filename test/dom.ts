/** Test helpers for the DOM tests: jsdom has no DataTransfer. */
export class FakeDataTransfer {
    private store = new Map<string, string>();
    dropEffect = 'none';
    effectAllowed = 'uninitialized';
    get types(): string[] {
        return [...this.store.keys()];
    }
    setData(format: string, data: string) {
        this.store.set(format, data);
    }
    getData(format: string): string {
        return this.store.get(format) ?? '';
    }
    clearData() {
        this.store.clear();
    }
}

export const asDataTransfer = (dt: FakeDataTransfer) => dt as unknown as DataTransfer;
