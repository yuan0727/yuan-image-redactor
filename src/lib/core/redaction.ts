export type RedactionRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type RedactionOperation = RedactionRect & {
  id: string;
  createdAt: number;
};

export type SaveState = 'original' | 'unsaved' | 'saved' | 'modified-after-save';

export function normalizeRect(startX: number, startY: number, endX: number, endY: number): RedactionRect {
  return {
    x: Math.min(startX, endX),
    y: Math.min(startY, endY),
    width: Math.abs(endX - startX),
    height: Math.abs(endY - startY)
  };
}

export function clampRect(rect: RedactionRect, imageWidth: number, imageHeight: number): RedactionRect {
  const x = clamp(rect.x, 0, imageWidth);
  const y = clamp(rect.y, 0, imageHeight);
  const right = clamp(rect.x + rect.width, 0, imageWidth);
  const bottom = clamp(rect.y + rect.height, 0, imageHeight);

  return {
    x,
    y,
    width: Math.max(0, right - x),
    height: Math.max(0, bottom - y)
  };
}

export function isMeaningfulRect(rect: RedactionRect): boolean {
  return rect.width >= 8 && rect.height >= 8;
}

export function getSaveState(operationCount: number, savedOperationCount: number | null): SaveState {
  if (operationCount === 0 && savedOperationCount === null) return 'original';
  if (savedOperationCount === null) return 'unsaved';
  if (operationCount === savedOperationCount) return 'saved';
  return 'modified-after-save';
}

export function isDirty(operationCount: number, savedOperationCount: number | null): boolean {
  const state = getSaveState(operationCount, savedOperationCount);
  return state === 'unsaved' || state === 'modified-after-save';
}

export function makeOperation(rect: RedactionRect): RedactionOperation {
  return {
    ...rect,
    id: globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`,
    createdAt: Date.now()
  };
}

export function mosaicBlockSize(width: number, height: number): number {
  return clamp(Math.round(Math.min(width, height) / 14), 8, 28);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
