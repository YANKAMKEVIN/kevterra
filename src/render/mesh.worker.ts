/** Fil de travail : maille une région de blocs, ou génère les blocs d'un tronçon. */
import { WorkerRequest, responseTransfer, runJob } from './meshJob';

interface WorkerScope {
  onmessage: ((e: MessageEvent<WorkerRequest>) => void) | null;
  postMessage(message: unknown, transfer: Transferable[]): void;
}
const scope = self as unknown as WorkerScope;
scope.onmessage = (e) => {
  const res = runJob(e.data);
  scope.postMessage(res, responseTransfer(res));
};
