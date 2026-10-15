// Module worker: runs the evolution off the main thread.

import { createSimHost, type FromSim, type ToSim } from "./sim/host";

type WorkerScope = {
  postMessage(msg: FromSim, transfer: Transferable[]): void;
  onmessage: ((e: MessageEvent<ToSim>) => void) | null;
};

const scope = self as unknown as WorkerScope;

const host = createSimHost((msg, transfer) => scope.postMessage(msg, transfer ?? []));

scope.onmessage = (e) => host.handle(e.data);
