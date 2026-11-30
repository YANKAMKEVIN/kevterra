/** Worker simulé pour les tests : les messages passent par structuredClone avec transfert, comme un vrai postMessage. */
import { WorkerRequest, WorkerResponse, responseTransfer, runJob } from '../src/render/meshJob';
import { WorkerLike, WorkerMesher } from '../src/render/meshService';

export class FakeWorker implements WorkerLike {
  onmessage: ((e: MessageEvent<WorkerResponse>) => void) | null = null;
  onerror: ((e: unknown) => void) | null = null;
  queue: WorkerRequest[] = [];
  terminated = false;
  postMessage(msg: WorkerRequest, transfer: Transferable[]): void {
    this.queue.push(structuredClone(msg, { transfer }));
  }
  /** Traite `n` travaux (tous par défaut), dans l'ordre d'arrivée ; seulement ceux d'un type si `kind` est donné. */
  flush(n = Infinity, kind?: WorkerRequest['kind']): number {
    let done = 0;
    while (done < n) {
      const at = kind ? this.queue.findIndex((q) => q.kind === kind) : 0;
      if (at < 0 || at >= this.queue.length) break;
      const res = runJob(this.queue.splice(at, 1)[0]);
      this.onmessage?.({ data: structuredClone(res, { transfer: responseTransfer(res) }) } as MessageEvent<WorkerResponse>);
      done++;
    }
    return done;
  }
  terminate(): void { this.terminated = true; }
}

export const pool = (count = 2) => {
  const workers: FakeWorker[] = [];
  const mesher = new WorkerMesher(() => { const w = new FakeWorker(); workers.push(w); return w; }, count);
  const flushAll = () => { let n = 0; for (const w of workers) n += w.flush(); return n; };
  return { mesher, workers, flushAll };
};
