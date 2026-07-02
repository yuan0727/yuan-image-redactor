<script lang="ts">
  import {
    CheckCircle2,
    CircleAlert,
    Download,
    ImagePlus,
    Images,
    RotateCcw,
    Save,
    Trash2,
    X
  } from 'lucide-svelte';
  import { onDestroy, onMount, tick } from 'svelte';
  import {
    clampRect,
    getSaveState,
    isDirty,
    isMeaningfulRect,
    makeOperation,
    mosaicBlockSize,
    normalizeRect,
    type RedactionOperation,
    type RedactionRect,
    type SaveState
  } from './lib/core/redaction';

  type ImageItem = {
    id: string;
    file: File;
    name: string;
    sizeLabel: string;
    objectUrl: string;
    image: HTMLImageElement;
    naturalWidth: number;
    naturalHeight: number;
    operations: RedactionOperation[];
    savedOperationCount: number | null;
    savedAt: string | null;
    previewUrl: string;
  };

  let images: ImageItem[] = [];
  let selectedId: string | null = null;
  let fileInput: HTMLInputElement;
  let canvas: HTMLCanvasElement;
  let dragStart: { x: number; y: number } | null = null;
  let dragCurrent: { x: number; y: number } | null = null;
  let isSaving = false;
  let message = '';

  $: selected = images.find((image) => image.id === selectedId) ?? null;
  $: totalRedactions = images.reduce((count, image) => count + image.operations.length, 0);
  $: pendingSaves = images.filter((image) => isDirty(image.operations.length, image.savedOperationCount)).length;

  onMount(() => {
    window.addEventListener('keydown', handleShortcut);
  });

  onDestroy(() => {
    window.removeEventListener('keydown', handleShortcut);
    for (const image of images) {
      URL.revokeObjectURL(image.objectUrl);
      if (image.previewUrl) URL.revokeObjectURL(image.previewUrl);
    }
  });

  async function handleFiles(event: Event) {
    const input = event.target as HTMLInputElement;
    const files = [...(input.files ?? [])].filter((file) => file.type.startsWith('image/'));
    if (!files.length) return;

    message = `正在载入 ${files.length} 张图片...`;
    const loaded: ImageItem[] = [];

    for (const file of files) {
      try {
        loaded.push(await loadImageItem(file));
      } catch {
        message = `无法载入 ${file.name}`;
      }
    }

    images = [...images, ...loaded];
    selectedId = selectedId ?? loaded[0]?.id ?? null;
    input.value = '';
    message = loaded.length ? `已加入 ${loaded.length} 张图片` : '';
    await tick();
    renderSelected();
  }

  function loadImageItem(file: File): Promise<ImageItem> {
    return new Promise((resolve, reject) => {
      const objectUrl = URL.createObjectURL(file);
      const image = new Image();
      image.onload = async () => {
        const item: ImageItem = {
          id: crypto.randomUUID(),
          file,
          name: file.name,
          sizeLabel: formatBytes(file.size),
          objectUrl,
          image,
          naturalWidth: image.naturalWidth,
          naturalHeight: image.naturalHeight,
          operations: [],
          savedOperationCount: null,
          savedAt: null,
          previewUrl: ''
        };

        item.previewUrl = await createPreview(item);
        resolve(item);
      };
      image.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        reject(new Error('Image load failed'));
      };
      image.src = objectUrl;
    });
  }

  function selectImage(id: string) {
    selectedId = id;
    dragStart = null;
    dragCurrent = null;
    tick().then(renderSelected);
  }

  function removeImage(id: string, event?: MouseEvent) {
    event?.stopPropagation();
    const target = images.find((image) => image.id === id);
    if (target) {
      URL.revokeObjectURL(target.objectUrl);
      if (target.previewUrl) URL.revokeObjectURL(target.previewUrl);
    }

    images = images.filter((image) => image.id !== id);
    if (selectedId === id) {
      selectedId = images[0]?.id ?? null;
      tick().then(renderSelected);
    }
    message = '已从列表移除，不会删除本地原图';
  }

  function clearAll() {
    for (const image of images) {
      URL.revokeObjectURL(image.objectUrl);
      if (image.previewUrl) URL.revokeObjectURL(image.previewUrl);
    }
    images = [];
    selectedId = null;
    message = '列表已清空，本地原图未受影响';
  }

  function pointerPoint(event: PointerEvent) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height
    };
  }

  function beginRedaction(event: PointerEvent) {
    if (!selected || !canvas) return;
    canvas.setPointerCapture(event.pointerId);
    dragStart = pointerPoint(event);
    dragCurrent = dragStart;
    renderSelected();
  }

  async function moveRedaction(event: PointerEvent) {
    if (!dragStart || !selected) return;
    dragCurrent = pointerPoint(event);
    renderSelected();
  }

  async function endRedaction(event: PointerEvent) {
    if (!selected || !dragStart) return;
    dragCurrent = pointerPoint(event);
    const rawRect = normalizeRect(dragStart.x, dragStart.y, dragCurrent.x, dragCurrent.y);
    const rect = clampRect(rawRect, selected.naturalWidth, selected.naturalHeight);
    dragStart = null;
    dragCurrent = null;

    if (!isMeaningfulRect(rect)) {
      renderSelected();
      return;
    }

    const operation = makeOperation(rect);
    await updateImage(selected.id, (image) => ({
      ...image,
      operations: [...image.operations, operation]
    }));
    message = `${selected.name} 已新增第 ${selected.operations.length + 1} 次打码`;
  }

  async function undoSelected() {
    if (!selected || selected.operations.length === 0) return;
    await updateImage(selected.id, (image) => ({
      ...image,
      operations: image.operations.slice(0, -1)
    }));
    message = `${selected.name} 已撤销 1 次打码`;
  }

  async function updateImage(id: string, updater: (image: ImageItem) => ImageItem) {
    let updated: ImageItem | null = null;
    images = images.map((image) => {
      if (image.id !== id) return image;
      updated = updater(image);
      return updated;
    });

    if (updated) {
      const nextPreview = await createPreview(updated);
      images = images.map((image) => {
        if (image.id !== id) return image;
        if (image.previewUrl) URL.revokeObjectURL(image.previewUrl);
        return { ...image, previewUrl: nextPreview };
      });
    }

    await tick();
    renderSelected();
  }

  function renderSelected() {
    if (!selected || !canvas) return;
    canvas.width = selected.naturalWidth;
    canvas.height = selected.naturalHeight;
    drawImageWithOperations(canvas, selected, true);

    if (dragStart && dragCurrent) {
      const rect = normalizeRect(dragStart.x, dragStart.y, dragCurrent.x, dragCurrent.y);
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.save();
      ctx.strokeStyle = '#0071e3';
      ctx.lineWidth = Math.max(2, canvas.width / 600);
      ctx.fillStyle = 'rgba(0, 113, 227, 0.14)';
      ctx.setLineDash([10, 8]);
      ctx.fillRect(rect.x, rect.y, rect.width, rect.height);
      ctx.strokeRect(rect.x, rect.y, rect.width, rect.height);
      ctx.restore();
    }
  }

  function drawImageWithOperations(targetCanvas: HTMLCanvasElement, image: ImageItem, includeSource = false) {
    const ctx = targetCanvas.getContext('2d');
    if (!ctx) return;
    if (includeSource) {
      ctx.clearRect(0, 0, targetCanvas.width, targetCanvas.height);
      ctx.drawImage(image.image, 0, 0, targetCanvas.width, targetCanvas.height);
    }

    for (const operation of image.operations) {
      applyMosaic(ctx, operation);
    }
  }

  function applyMosaic(ctx: CanvasRenderingContext2D, operation: RedactionOperation | RedactionRect) {
    const rect = {
      x: Math.round(operation.x),
      y: Math.round(operation.y),
      width: Math.round(operation.width),
      height: Math.round(operation.height)
    };
    const block = mosaicBlockSize(rect.width, rect.height);
    const smallWidth = Math.max(1, Math.ceil(rect.width / block));
    const smallHeight = Math.max(1, Math.ceil(rect.height / block));
    const temp = document.createElement('canvas');
    temp.width = smallWidth;
    temp.height = smallHeight;
    const tempCtx = temp.getContext('2d');
    if (!tempCtx) return;

    tempCtx.imageSmoothingEnabled = true;
    tempCtx.drawImage(ctx.canvas, rect.x, rect.y, rect.width, rect.height, 0, 0, smallWidth, smallHeight);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(temp, 0, 0, smallWidth, smallHeight, rect.x, rect.y, rect.width, rect.height);
    ctx.restore();
  }

  async function createPreview(image: ImageItem): Promise<string> {
    const preview = document.createElement('canvas');
    const maxWidth = 164;
    const ratio = image.naturalWidth / image.naturalHeight;
    preview.width = maxWidth;
    preview.height = Math.max(96, Math.round(maxWidth / ratio));
    const ctx = preview.getContext('2d');
    if (!ctx) return '';

    ctx.fillStyle = '#f5f5f7';
    ctx.fillRect(0, 0, preview.width, preview.height);
    ctx.drawImage(image.image, 0, 0, preview.width, preview.height);

    const scaleX = preview.width / image.naturalWidth;
    const scaleY = preview.height / image.naturalHeight;
    for (const operation of image.operations) {
      applyMosaic(ctx, {
        x: operation.x * scaleX,
        y: operation.y * scaleY,
        width: operation.width * scaleX,
        height: operation.height * scaleY
      });
    }

    const blob = await canvasToBlob(preview);
    return URL.createObjectURL(blob);
  }

  async function saveSelected() {
    if (!selected || !canvas) return;
    isSaving = true;
    renderSelected();

    try {
      const blob = await canvasToBlob(canvas);
      downloadBlob(blob, outputName(selected.name));
      const savedCount = selected.operations.length;
      images = images.map((image) =>
        image.id === selected.id
          ? { ...image, savedOperationCount: savedCount, savedAt: new Date().toLocaleTimeString() }
          : image
      );
      message = `${selected.name} 已触发下载，文件名为 ${outputName(selected.name)}；实际位置由浏览器或系统下载设置决定，原图未修改`;
    } finally {
      isSaving = false;
    }
  }

  async function saveAllDirty() {
    const dirtyImages = images.filter((image) => isDirty(image.operations.length, image.savedOperationCount));
    if (!dirtyImages.length) return;

    for (const image of dirtyImages) {
      const output = document.createElement('canvas');
      output.width = image.naturalWidth;
      output.height = image.naturalHeight;
      drawImageWithOperations(output, image, true);
      const blob = await canvasToBlob(output);
      downloadBlob(blob, outputName(image.name));
    }

    images = images.map((image) =>
      isDirty(image.operations.length, image.savedOperationCount)
        ? { ...image, savedOperationCount: image.operations.length, savedAt: new Date().toLocaleTimeString() }
        : image
    );
    message = `已触发 ${dirtyImages.length} 张图片下载；实际位置由浏览器或系统下载设置决定，原图未修改`;
  }

  function canvasToBlob(source: HTMLCanvasElement): Promise<Blob> {
    return new Promise((resolve, reject) => {
      source.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Image export failed'));
      }, 'image/png');
    });
  }

  function downloadBlob(blob: Blob, filename: string) {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function outputName(name: string) {
    const dot = name.lastIndexOf('.');
    const base = dot > 0 ? name.slice(0, dot) : name;
    return `${base}-redacted.png`;
  }

  function formatBytes(bytes: number) {
    if (bytes < 1024) return `${bytes} B`;
    const units = ['KB', 'MB', 'GB'];
    let size = bytes / 1024;
    let unit = units.shift() ?? 'KB';
    while (size >= 1024 && units.length) {
      size /= 1024;
      unit = units.shift() ?? unit;
    }
    return `${size.toFixed(size >= 10 ? 0 : 1)} ${unit}`;
  }

  function stateLabel(state: SaveState) {
    return {
      original: '原图',
      unsaved: '未保存',
      saved: '已保存',
      'modified-after-save': '新修改'
    }[state];
  }

  function handleShortcut(event: KeyboardEvent) {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
      event.preventDefault();
      undoSelected();
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
      event.preventDefault();
      saveSelected();
    }
  }
</script>

<main class="shell">
  <section class="sidebar" aria-label="图片列表">
    <div class="brand">
      <div class="brand-mark" aria-hidden="true"><Images size={20} /></div>
      <div>
        <h1>图片打码</h1>
        <p>{images.length} 张图片 · {totalRedactions} 次打码</p>
      </div>
    </div>

    <div class="import-zone">
      <input
        bind:this={fileInput}
        class="sr-only"
        type="file"
        accept="image/*"
        multiple
        on:change={handleFiles}
      />
      <button class="primary-button" type="button" on:click={() => fileInput.click()}>
        <ImagePlus size={18} />
        选择图片
      </button>
      <button class="ghost-button icon-button" type="button" aria-label="清空列表" title="清空列表" disabled={!images.length} on:click={clearAll}>
        <Trash2 size={18} />
      </button>
    </div>

    <div class="thumb-list">
      {#if images.length === 0}
        <div class="empty-list">
          <ImagePlus size={28} />
          <p>选择多张图片后会在这里显示缩略图。</p>
        </div>
      {:else}
        {#each images as image (image.id)}
          {@const state = getSaveState(image.operations.length, image.savedOperationCount)}
          <div
            class:selected={image.id === selectedId}
            class="thumb-item"
            role="button"
            tabindex="0"
            on:click={() => selectImage(image.id)}
            on:keydown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') selectImage(image.id);
            }}
            aria-label={`选择 ${image.name}`}
          >
            <img src={image.previewUrl} alt={image.name} />
            <button class="thumb-remove" type="button" title="从列表移除" aria-label="从列表移除" on:click={(event) => removeImage(image.id, event)}>
              <X size={14} />
            </button>
            <span class:dirty={state !== 'saved' && state !== 'original'} class="state-pill">{stateLabel(state)}</span>
            <span class="thumb-title">{image.name}</span>
            <span class="thumb-meta">{image.naturalWidth}×{image.naturalHeight} · {image.operations.length} 次</span>
          </div>
        {/each}
      {/if}
    </div>
  </section>

  <section class="workspace" aria-label="图片打码工作区">
    <header class="toolbar">
      <div class="selection-info">
        {#if selected}
          {@const state = getSaveState(selected.operations.length, selected.savedOperationCount)}
          <strong>{selected.name}</strong>
          <span>{selected.naturalWidth}×{selected.naturalHeight}</span>
          <span>{selected.sizeLabel}</span>
          <span class:dirty={state !== 'saved' && state !== 'original'} class="toolbar-pill">
            {#if state === 'saved'}<CheckCircle2 size={14} />{:else}<CircleAlert size={14} />{/if}
            {stateLabel(state)}
          </span>
        {:else}
          <strong>等待选择图片</strong>
          <span>支持一次导入多张图片</span>
        {/if}
      </div>

      <div class="toolbar-actions">
        <button class="ghost-button" type="button" disabled={!selected || selected.operations.length === 0} on:click={undoSelected}>
          <RotateCcw size={17} />
          撤销
        </button>
        <button class="ghost-button" type="button" disabled={!pendingSaves} on:click={saveAllDirty}>
          <Download size={17} />
          保存全部
        </button>
        <button class="primary-button" type="button" disabled={!selected || isSaving} on:click={saveSelected}>
          <Save size={17} />
          保存当前
        </button>
      </div>
    </header>

    <div class="stage">
      {#if selected}
        <div class="canvas-frame">
          <canvas
            bind:this={canvas}
            on:pointerdown={beginRedaction}
            on:pointermove={moveRedaction}
            on:pointerup={endRedaction}
            on:pointercancel={() => {
              dragStart = null;
              dragCurrent = null;
              renderSelected();
            }}
            aria-label="拖拽选择区域进行打码"
          ></canvas>
        </div>
        <div class="hint-row">
          <span>拖拽图片区域即可打码</span>
          <span>Ctrl+Z 撤销 · Ctrl+S 保存</span>
          <span>{selected.operations.length} 次打码{selected.savedAt ? ` · 上次保存 ${selected.savedAt}` : ''}</span>
        </div>
      {:else}
        <div class="empty-stage">
          <div class="empty-visual" aria-hidden="true">
            <div></div>
            <div></div>
            <div></div>
          </div>
          <h2>选择图片开始打码</h2>
          <p>支持多图队列、缩略图切换、逐张保存和撤销回滚。</p>
          <button class="primary-button" type="button" on:click={() => fileInput.click()}>
            <ImagePlus size={18} />
            选择图片
          </button>
        </div>
      {/if}
    </div>

    <footer class="statusbar">
      <span>{message || '原始图片只读处理，保存会触发 PNG 副本下载，位置由浏览器或系统设置决定。'}</span>
      <span>{pendingSaves ? `${pendingSaves} 张待保存` : '没有待保存修改'}</span>
    </footer>
  </section>
</main>
