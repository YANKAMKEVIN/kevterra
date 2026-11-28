/** Fil de maillage : reçoit une région de blocs, renvoie la géométrie du tronçon. */
import { MeshRequest, responseTransfer, runMeshJob } from './meshJob';

interface WorkerScope {
  onmessage: ((e: MessageEvent<MeshRequest>) => void) | null;
  postMessage(message: unknown, transfer: Transferable[]): void;
}
const scope = self as unknown as WorkerScope;
scope.onmessage = (e) => {
  const res = runMeshJob(e.data);
  scope.postMessage(res, responseTransfer(res));
};
