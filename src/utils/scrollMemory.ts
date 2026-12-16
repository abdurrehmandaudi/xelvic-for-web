const positions = new Map<string, number>();

export function rememberScroll(key: string, at: number): void {
  positions.set(key, Math.max(0, Math.round(at)));
}

export function recallScroll(key: string): number {
  return positions.get(key) ?? 0;
}
