export const CHUNK = 16;
export const HEIGHT = 96;
export const SEA = 30;
export const CHUNK_VOL = CHUNK * CHUNK * HEIGHT;

export const idx = (x: number, y: number, z: number): number => (y * CHUNK + z) * CHUNK + x;
export const chunkKey = (cx: number, cz: number): string => `${cx},${cz}`;
