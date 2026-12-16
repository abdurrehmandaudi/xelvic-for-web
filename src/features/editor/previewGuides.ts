export type GuideRect = { x: number; y: number; width: number; height: number };

/** Preview-only title/action safe rectangles expressed in canvas pixels. */
export function safeAreaRects(width: number, height: number): { title: GuideRect; action: GuideRect } {
  const titleInset = 0.1;
  const actionInset = 0.05;
  return {
    title: { x: width * titleInset, y: height * titleInset, width: width * (1 - titleInset * 2), height: height * (1 - titleInset * 2) },
    action: { x: width * actionInset, y: height * actionInset, width: width * (1 - actionInset * 2), height: height * (1 - actionInset * 2) },
  };
}
