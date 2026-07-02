import { describe, expect, it } from 'vitest';
import { clampRect, getSaveState, isDirty, isMeaningfulRect, normalizeRect } from '../src/lib/core/redaction';

describe('redaction core', () => {
  it('normalizes drag direction', () => {
    expect(normalizeRect(80, 70, 20, 10)).toEqual({ x: 20, y: 10, width: 60, height: 60 });
  });

  it('clamps rectangles to the image bounds', () => {
    expect(clampRect({ x: -12, y: 8, width: 140, height: 60 }, 100, 50)).toEqual({
      x: 0,
      y: 8,
      width: 100,
      height: 42
    });
  });

  it('ignores accidental tiny marks', () => {
    expect(isMeaningfulRect({ x: 0, y: 0, width: 7, height: 20 })).toBe(false);
    expect(isMeaningfulRect({ x: 0, y: 0, width: 8, height: 8 })).toBe(true);
  });

  it('tracks save state across edits and undo', () => {
    expect(getSaveState(0, null)).toBe('original');
    expect(getSaveState(1, null)).toBe('unsaved');
    expect(getSaveState(2, 2)).toBe('saved');
    expect(getSaveState(3, 2)).toBe('modified-after-save');
    expect(isDirty(3, 2)).toBe(true);
    expect(isDirty(2, 2)).toBe(false);
  });
});
