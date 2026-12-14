export const round2 = (n: number | null | undefined): number =>
  Math.round((Number(n) || 0) * 100) / 100;

export const nowSeconds = (): number => Math.floor(Date.now() / 1000);
