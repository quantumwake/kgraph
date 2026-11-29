import { createContext, useContext } from 'react';
import type React from 'react';

/** Canvas-wide, stable: how handles start a connection. */
export interface InteractionContextValue {
    connectable: boolean;
    startConnection: (nodeId: string, handleId: string, event: React.MouseEvent) => void;
}

export const InteractionContext = createContext<InteractionContextValue>({
    connectable: false,
    startConnection: () => {},
});

/** The id of the node being rendered. */
export const NodeIdContext = createContext<string | null>(null);

/** Inside a custom node: its own id (e.g. for handles or node-local stores). */
export function useNodeId(): string | null {
    return useContext(NodeIdContext);
}
