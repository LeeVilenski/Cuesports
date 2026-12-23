import { crowdSounds } from './crowd';

/** Makes a crowd's sounds off the main thread: a full house takes long enough to drop frames. */

export interface CrowdJob {
  size: number;
  rate: number;
}

const scope = self as unknown as {
  onmessage: ((e: MessageEvent<CrowdJob>) => void) | null;
  postMessage(message: unknown, transfer: Transferable[]): void;
};

scope.onmessage = (e) => {
  const { size, rate } = e.data;
  const sounds = crowdSounds(size, rate);
  const sides = [...sounds.applause, ...(sounds.cheer ?? []), ...sounds.ooh];
  scope.postMessage(
    { size, sounds },
    sides.map((x) => x.buffer as ArrayBuffer),
  );
};
