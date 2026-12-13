import { formatBytes } from '@/core/i18n/format';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';
import type { DiskNode } from '@/core/platform/disk';
import { now } from '@/core/time/now';
import { AGE_VAR, ageDays, ageIndex, lastUse } from '../logic/age';
import {
  KIND_PATTERN,
  KIND_VAR,
  drawPattern,
  resolveColors,
  textOn,
  withAlpha,
} from '../logic/colors';

import { groupByParent, toLayoutNodes } from '../logic/tree';
import { DEFAULT_LAYOUT, hitTest, layoutTree, type LaidOut } from '../logic/treemap';
import { useThemeKey } from './useThemeKey';
import styles from './TreemapView.module.css';
import { tDisk } from '@/strings.disk';

export type ColorMode = 'age' | 'type' | 'depth';

interface Props {
  /** The folder shown; its entries (and their children) are `nodes`. */
  root: DiskNode;
  nodes: readonly DiskNode[];
  colorBy: ColorMode;
  /** Age colours count from the last use (opened or changed) instead of the last change. */
  byUse?: boolean;
  selectedId: number | null;
  /** Called with the canvas size whenever it changes (the parent fetches what fits). */
  onSize: (w: number, h: number) => void;
  onZoom: (node: DiskNode) => void;
  onSelect: (node: DiskNode) => void;
  onUp: () => void;
  tooltip: (node: DiskNode) => ReactNode;
  /** Shown over an empty map (default: "nothing uses space here"). */
  emptyText?: string;
  /** Accessible name of the map instead of the default one (the live view has no key actions). */
  ariaLabel?: string;
  testId?: string;
}

interface Palette {
  kinds: Record<string, string>;
  ages: string[];
  surface: string;
  surface2: string;
  text: string;
  /** Muted text: the dashed outline of entries the scan is still counting. */
  muted: string;
  accent: string;
  focus: string;
  /** The lightening and darkening overlays on a tile (`--tile-light`, `--tile-dark`). */
  light: string;
  dark: string;
  font: string;
}

/** Tokens the canvas paints with besides the palette. */
const UI_VARS = [
  '--surface',
  '--surface-2',
  '--text',
  '--text-muted',
  '--accent',
  '--focus',
  '--tile-light',
  '--tile-dark',
] as const;

/** Reads the computed colours once per theme (palette + UI tokens), resolved to `#rrggbb` for the canvas. */
const readPalette = (el: HTMLElement): Palette => {
  const c = resolveColors(el, [...Object.values(KIND_VAR), ...AGE_VAR, ...UI_VARS]);
  const kinds: Record<string, string> = {};
  for (const [k, name] of Object.entries(KIND_VAR)) kinds[k] = c[name]!;
  return {
    kinds,
    ages: AGE_VAR.map((name) => c[name]!),
    surface: c['--surface']!,
    surface2: c['--surface-2']!,
    text: c['--text']!,
    muted: c['--text-muted']!,
    accent: c['--accent']!,
    focus: c['--focus']!,
    light: c['--tile-light']!,
    dark: c['--tile-dark']!,
    font: getComputedStyle(el).fontFamily || 'sans-serif',
  };
};

function fit(ctx: CanvasRenderingContext2D, text: string, max: number): string {
  if (ctx.measureText(text).width <= max) return text;
  let lo = 0;
  let hi = text.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (ctx.measureText(`${text.slice(0, mid)}…`).width <= max) lo = mid;
    else hi = mid - 1;
  }
  return lo > 0 ? `${text.slice(0, lo)}…` : '';
}

export function TreemapView({
  root,
  nodes,
  colorBy,
  byUse = false,
  selectedId,
  onSize,
  onZoom,
  onSelect,
  onUp,
  tooltip,
  emptyText,
  ariaLabel,
  testId = 'treemap',
}: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const palette = useRef<Palette | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [hoverId, setHoverId] = useState<number | null>(null);
  const [tipPos, setTipPos] = useState({ x: 0, y: 0 });
  const themeKey = useThemeKey();

  const byId = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
  const tiles = useMemo<LaidOut[]>(() => {
    if (size.w < 10 || size.h < 10) return [];
    const groups = groupByParent(nodes);
    return layoutTree(root.id, (id) => toLayoutNodes(groups.get(id) ?? []), {
      x: 0,
      y: 0,
      w: size.w,
      h: size.h,
    });
  }, [nodes, root.id, size]);
  const topLevel = useMemo(() => tiles.filter((x) => x.depth === 0), [tiles]);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      const next = { w: Math.floor(r.width), h: Math.floor(r.height) };
      setSize((s) => (s.w === next.w && s.h === next.h ? s : next));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (size.w > 0) onSize(size.w, size.h);
  }, [size, onSize]);

  useEffect(() => {
    if (wrap.current) palette.current = readPalette(wrap.current);
  }, [themeKey]);

  useEffect(() => {
    const c = canvas.current;
    if (!c || size.w < 10) return;
    if (!palette.current && wrap.current) palette.current = readPalette(wrap.current);
    const p = palette.current!;
    const dpr = window.devicePixelRatio || 1;
    c.width = Math.round(size.w * dpr);
    c.height = Math.round(size.h * dpr);
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = p.surface2;
    ctx.fillRect(0, 0, size.w, size.h);
    ctx.textBaseline = 'top';

    const nowMs = now();
    const header = DEFAULT_LAYOUT.header;
    // Live view: an entry the scan still counts gets a dashed outline next to the "…" in its label
    // (shape and text, never colour alone).
    const dashed = (x: number, y: number, w: number, h: number) => {
      ctx.save();
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = p.muted;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
      ctx.restore();
    };
    const colorOf = (n: DiskNode): string =>
      colorBy === 'type'
        ? (p.kinds[n.fileKind] ?? p.kinds.other!)
        : colorBy === 'age'
          ? p.ages[ageIndex(ageDays(lastUse(n, byUse), nowMs))]!
          : p.accent;

    for (const tile of tiles) {
      const n = byId.get(tile.id);
      if (!n) continue;
      const { x, y, w, h } = tile.rect;
      const color = colorOf(n);

      if (tile.open) {
        // An open folder: a quiet tinted body and a stronger header band with its name and size.
        ctx.fillStyle = p.surface;
        ctx.fillRect(x, y, w, h);
        ctx.globalAlpha = colorBy === 'depth' ? 0.1 + 0.08 * tile.depth : 0.14;
        ctx.fillStyle = color;
        ctx.fillRect(x, y, w, h);
        const band = Math.min(header, h);
        ctx.globalAlpha = colorBy === 'depth' ? 0.45 + 0.1 * tile.depth : 0.6;
        ctx.fillRect(x, y, w, band);
        ctx.globalAlpha = 1;
        if (w > 40 && band >= 14) {
          ctx.fillStyle = textOn(color);
          ctx.font = `600 11px ${p.font}`;
          const size = formatBytes(n.bytes);
          const sizeW = ctx.measureText(size).width;
          const room = w - 8 - (w > 120 ? sizeW + 8 : 0);
          const label = fit(ctx, n.pending ? `${n.name} …` : n.name, room);
          if (label) ctx.fillText(label, x + 4, y + 2);
          if (w > 120) {
            ctx.font = `11px ${p.font}`;
            ctx.fillText(size, x + w - 4 - sizeW, y + 2);
          }
        }
        if (n.pending) dashed(x, y, w, h);
        continue;
      }

      // A leaf: a small gap to its neighbours, rounded corners and a soft cushion shading.
      const gap = w > 6 && h > 6 ? 1 : 0;
      const rx = x + gap;
      const ry = y + gap;
      const rw = w - 2 * gap;
      const rh = h - 2 * gap;
      const r = Math.min(3, rw / 4, rh / 4);
      const shape = () => {
        ctx.beginPath();
        if (typeof ctx.roundRect === 'function') ctx.roundRect(rx, ry, rw, rh, r);
        else ctx.rect(rx, ry, rw, rh);
      };
      shape();
      ctx.fillStyle = p.surface;
      ctx.fill();
      ctx.globalAlpha =
        colorBy === 'depth'
          ? n.kind === 'dir'
            ? 0.75
            : 0.5 + 0.1 * tile.depth
          : n.kind === 'small'
            ? 0.65
            : 1;
      ctx.fillStyle = color;
      ctx.fill();
      ctx.globalAlpha = 1;
      if (rw > 8 && rh > 8) {
        const shade = ctx.createLinearGradient(rx, ry, rx + rw, ry + rh);
        shade.addColorStop(0, withAlpha(p.light, 0.18));
        shade.addColorStop(0.6, withAlpha(p.light, 0));
        shade.addColorStop(1, withAlpha(p.dark, 0.12));
        ctx.fillStyle = shade;
        ctx.fill();
      }
      if (colorBy === 'type') {
        drawPattern(ctx, KIND_PATTERN[n.fileKind], rx, ry, rw, rh, withAlpha(p.light, 0.22));
      }
      if (n.id === hoverId) {
        shape();
        ctx.fillStyle = withAlpha(p.light, 0.18);
        ctx.fill();
      }
      if (n.pending) dashed(rx, ry, rw, rh);

      if (rw > 50 && rh > 18) {
        ctx.fillStyle = textOn(color);
        ctx.font = `600 12px ${p.font}`;
        const base = n.kind === 'small' ? tDisk.scan.smallFiles(n.files) : n.name;
        const label = fit(ctx, n.pending ? `${base} …` : base, rw - 10);
        if (label) ctx.fillText(label, rx + 5, ry + 4);
        if (rh > 36) {
          ctx.font = `11px ${p.font}`;
          ctx.globalAlpha = 0.9;
          const info =
            colorBy === 'age'
              ? `${formatBytes(n.bytes)} · ${tDisk.age.short(ageDays(lastUse(n, byUse), nowMs))}`
              : formatBytes(n.bytes);
          const line = fit(ctx, info, rw - 10);
          if (line) ctx.fillText(line, rx + 5, ry + 20);
          ctx.globalAlpha = 1;
        }
      }
    }

    const outline = (id: number | null, color: string, width: number) => {
      if (id === null) return;
      const tile = tiles.find((x) => x.id === id);
      if (!tile) return;
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      const { x, y, w, h } = tile.rect;
      ctx.strokeRect(x + width / 2, y + width / 2, w - width, h - width);
    };
    outline(hoverId, p.text, 2);
    outline(selectedId, p.focus, 3);
  }, [tiles, byId, colorBy, byUse, hoverId, selectedId, size, themeKey]);

  const pointer = (e: PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const onMove = (e: PointerEvent<HTMLCanvasElement>) => {
    const { x, y } = pointer(e);
    const hit = hitTest(tiles, x, y);
    setHoverId(hit?.id ?? null);
    setTipPos({ x, y });
  };

  const onClick = (e: MouseEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const hit = hitTest(tiles, e.clientX - r.left, e.clientY - r.top);
    const n = hit ? byId.get(hit.id) : undefined;
    if (!n) return;
    const modifier = e.shiftKey || e.ctrlKey || e.metaKey;
    if (n.kind === 'dir' && !modifier) onZoom(n);
    else onSelect(n);
  };

  const onKey = (e: KeyboardEvent<HTMLCanvasElement>) => {
    const order = topLevel.map((x) => byId.get(x.id)!).filter(Boolean);
    const idx = order.findIndex((n) => n.id === selectedId);
    const move = (d: number) => {
      if (!order.length) return;
      const next =
        order[(idx < 0 ? (d > 0 ? 0 : order.length - 1) : idx + d + order.length) % order.length]!;
      onSelect(next);
    };
    switch (e.key) {
      case 'ArrowRight':
      case 'ArrowDown':
        move(1);
        break;
      case 'ArrowLeft':
      case 'ArrowUp':
        move(-1);
        break;
      case 'Enter': {
        const n = idx >= 0 ? order[idx] : undefined;
        if (n?.kind === 'dir') onZoom(n);
        break;
      }
      case 'Backspace':
      case 'Escape':
        onUp();
        break;
      default:
        return;
    }
    e.preventDefault();
  };

  const hovered = hoverId !== null ? byId.get(hoverId) : undefined;

  return (
    <div className={styles.wrap} ref={wrap} data-testid={testId}>
      <canvas
        ref={canvas}
        className={styles.canvas}
        tabIndex={0}
        role="img"
        aria-label={ariaLabel ?? tDisk.map.label(root.name, topLevel.length)}
        aria-describedby="disk-map-help"
        onPointerMove={onMove}
        onPointerLeave={() => setHoverId(null)}
        onClick={onClick}
        onKeyDown={onKey}
      />
      {nodes.length === 0 ? (
        <div className={styles.empty}>{emptyText ?? tDisk.map.empty}</div>
      ) : null}
      {hovered ? (
        <div
          className={styles.tip}
          role="presentation"
          style={{
            left: Math.min(tipPos.x + 14, Math.max(0, size.w - 250)),
            top: Math.min(tipPos.y + 14, Math.max(0, size.h - 130)),
          }}
        >
          {tooltip(hovered)}
        </div>
      ) : null}
    </div>
  );
}
