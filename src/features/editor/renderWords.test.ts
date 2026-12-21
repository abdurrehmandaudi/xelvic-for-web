import { expect, it, vi } from 'vitest';
import { layoutTimedWords, renderWords } from './renderWords';
it('renders timed multiline text only inside its interval and restores canvas state', () => {
  const context = { save: vi.fn(), restore: vi.fn(), fillText: vi.fn() };
  const words = [{id:'w',text:'First\nSecond',x:0.5,y:0.5,size:40,color:'#fff',start:1,end:3}];
  renderWords(context as unknown as CanvasRenderingContext2D, words, 0, 1080, 600);
  renderWords(context as unknown as CanvasRenderingContext2D, words, 3, 1080, 600);
  expect(context.fillText).not.toHaveBeenCalled();
  renderWords(context as unknown as CanvasRenderingContext2D, words, 2, 1080, 600);
  expect(context.fillText.mock.calls).toEqual([['First',540,276,972],['Second',540,324,972]]);
  expect(context.restore).toHaveBeenCalledOnce();
});

it('assigns deterministic vertical lanes to overlapping timed captions', () => {
  const words = [
    { id: 'a', text: 'A', x: 0.5, y: 0.8, size: 40, color: '#fff', start: 0, end: 3 },
    { id: 'b', text: 'B', x: 0.5, y: 0.8, size: 40, color: '#fff', start: 1, end: 2 },
    { id: 'c', text: 'C', x: 0.5, y: 0.8, size: 40, color: '#fff', start: 3, end: 4 },
  ];
  const placed = layoutTimedWords(words, 1.5);
  expect(placed[0].y).toBeCloseTo(0.8);
  expect(placed[1].y).toBeCloseTo(0.725);
  expect(placed[2].y).toBe(0.8);
});

it('keeps persistent captions from colliding with active timed cues', () => {
  const placed = layoutTimedWords([
    { id: 'title', text: 'Title', x: 0.5, y: 0.8, size: 40, color: '#fff' },
    { id: 'cue', text: 'Cue', x: 0.5, y: 0.8, size: 40, color: '#fff', start: 1, end: 2 },
  ], 1.5);
  expect(placed[0].y).toBeCloseTo(0.8);
  expect(placed[1].y).toBeCloseTo(0.725);
});

it('applies persisted text animation modes in the shared renderer', () => {
  const context = { save: vi.fn(), restore: vi.fn(), fillText: vi.fn(), measureText: vi.fn(() => ({ width: 10 })), translate: vi.fn(), scale: vi.fn() } as unknown as CanvasRenderingContext2D;
  renderWords(context, [{ id: 'fade', text: 'Hello', x: 0.5, y: 0.5, size: 40, color: '#fff', start: 0, end: 2, animation: 'fade' }], 0.175, 1080, 600);
  expect(context.globalAlpha).toBeCloseTo(0.5);
  renderWords(context, [{ id: 'type', text: 'Hello', x: 0.5, y: 0.5, size: 40, color: '#fff', start: 0, end: 2, animation: 'typewriter' }], 0.175, 1080, 600);
  expect(context.fillText).toHaveBeenCalledWith('Hel', 540, 300, 972);
});

it('keeps typewriter reveals intact for astral Unicode characters', () => {
  const context = { save: vi.fn(), restore: vi.fn(), fillText: vi.fn(), measureText: vi.fn(() => ({ width: 10 })) } as unknown as CanvasRenderingContext2D;
  renderWords(context, [{ id: 'emoji', text: '😀A', x: 0.5, y: 0.5, size: 40, color: '#fff', start: 0, end: 2, animation: 'typewriter' }], 0.1, 1080, 600);
  expect(context.fillText).toHaveBeenCalledWith('😀', 540, 300, 972);
});

it('supports bounce and reveal animation modes', () => {
  const context = { save: vi.fn(), restore: vi.fn(), fillText: vi.fn(), measureText: vi.fn(() => ({ width: 10 })), translate: vi.fn(), beginPath: vi.fn(), rect: vi.fn(), clip: vi.fn() } as unknown as CanvasRenderingContext2D;
  renderWords(context, [{ id: 'bounce', text: 'B', x: 0.5, y: 0.5, size: 40, color: '#fff', start: 0, end: 2, animation: 'bounce' }], 0.1, 100, 100);
  renderWords(context, [{ id: 'reveal', text: 'R', x: 0.5, y: 0.5, size: 40, color: '#fff', start: 0, end: 2, animation: 'reveal' }], 0.1, 100, 100);
  expect(context.translate).toHaveBeenCalled();
  expect(context.clip).toHaveBeenCalled();
});

it('keeps underlines aligned with left and right text anchors', () => {
  const fillRect = vi.fn();
  const context = {
    save: vi.fn(), restore: vi.fn(), fillText: vi.fn(), fillRect,
    measureText: vi.fn(() => ({ width: 100 })),
  } as unknown as CanvasRenderingContext2D;
  renderWords(context, [{ id: 'left', text: 'Left', x: 0.2, y: 0.5, size: 40, color: '#fff', align: 'left', underline: true }], 0, 1000, 600);
  renderWords(context, [{ id: 'right', text: 'Right', x: 0.8, y: 0.5, size: 40, color: '#fff', align: 'right', underline: true }], 0, 1000, 600);
  expect(fillRect).toHaveBeenCalledTimes(2);
  expect(fillRect.mock.calls[0][0]).toBeCloseTo(200);
  expect(fillRect.mock.calls[1][0]).toBeCloseTo(700);
});

it('sizes underline and background to include letter spacing', () => {
  const fillRect = vi.fn();
  const context = {
    save: vi.fn(), restore: vi.fn(), fillText: vi.fn(), fillRect,
    measureText: vi.fn(() => ({ width: 100 })),
  } as unknown as CanvasRenderingContext2D;
  renderWords(context, [{ id: 'spaced', text: 'Four', x: 0.5, y: 0.5, size: 40, color: '#fff', letterSpacing: 10, underline: true, background: '#000' }], 0, 1000, 600);
  expect(fillRect.mock.calls[0][2]).toBeCloseTo(130 + (40 * 1000 / 1080 * 1.2 * 0.36));
  expect(fillRect.mock.calls[1][2]).toBeCloseTo(130);
});
