export const VERSION = process.env.NEXT_PUBLIC_VERSION ?? 'dev';
export const BASE = process.env.NEXT_PUBLIC_BASE ?? '/';
/** The version goes on every picture's address, so an update never mixes new code with old cached art. */
export const file = (name: string) => (BASE === './' ? name : `${name}?v=${VERSION}`);
export const icon = (id: string) => `${BASE}assets/icons/${file(`${id}.webp`)}`;
