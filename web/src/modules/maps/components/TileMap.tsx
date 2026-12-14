import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';
import { formatNumber } from '@/core/i18n/format';
import { Icon, IconButton, type IconName } from '@/ui';
import {
  clampZoom,
  pinSpots,
  fromScreen,
  panBy,
  tileUrl,
  toScreen,
  visibleTiles,
  zoomAt,
  type View,
} from '../logic';
import { loadTile, type TileResult } from '../tiles';
import styles from './TileMap.module.css';

/**
 * Gives the image of tile `z/x/y` (`url` = the online address from the template). The page decides
 * where it comes from: the own map first, the online tiles after, or nothing (`{}`) in offline-only mode.
 */
export type TileResolver = (z: number, x: number, y: number, url: string) => Promise<TileResult>;
const onlineOnly: TileResolver = (_z, _x, _y, url) => loadTile(url);

export interface MapMarker {
  id: string;
  lat: number;
  lon: number;
  label: string;
  kind: 'place' | 'selected';
  /** The category's icon and hue (K1b): the pin wears them; without, a plain pin. */
  icon?: IconName;
  hue?: string;
}

export interface TileMapLabels {
  map: string;
  zoomIn: string;
  zoomOut: string;
  locate?: string;
  /** A group of pins that would cover each other: its name for screen readers. */
  cluster?: (count: number, names: string) => string;
  blocked: string;
  failed: string;
}

const NO_INSET = { top: 0, bottom: 0 };
/** A group's names, the first few (a label of thirty names helps nobody). */
const names = (labels: readonly string[]) =>
  labels.length > 5 ? `${labels.slice(0, 5).join(', ')} …` : labels.join(', ');
const NO_COVERS: readonly { left: number; top: number; right: number; bottom: number }[] = [];
/** The pin box (the touch size, 44 px) and the zoom buttons' corner (margin, padding, buttons and gaps). */
const PIN = 44;
const CONTROLS_W = 12 + 8 + PIN;
const controlsHeight = (buttons: number) => 12 + 8 + buttons * PIN + (buttons - 1) * 4;

/** A pin's name beside it is cut after this many characters (the full name is the pin's label and the card's title). */
const TAG_CHARS = 24;
const tagText = (text: string) =>
  text.length > TAG_CHARS ? `${text.slice(0, TAG_CHARS - 1).trimEnd()}…` : text;
/** About how wide a pin's name is drawn (px): enough to choose its side. */
const tagWidth = (text: string) => tagText(text).length * 8 + 16;

/** Pointer travel (px) below which a press counts as a click, not a drag. */
const CLICK_PX = 5;

function Tile({
  url,
  z,
  x,
  y,
  left,
  top,
  size,
  resolve,
  resolveKey,
  retry,
  onError,
  onLoad,
}: {
  url: string;
  z: number;
  x: number;
  y: number;
  left: number;
  top: number;
  size: number;
  resolve: TileResolver;
  /** Changes when the source changed (theme, own map, setting): the tile asks again. */
  resolveKey: string;
  /** Bumped when the device is back online: only a tile that failed asks again. */
  retry: number;
  onError: (why: 'blocked' | 'failed', status?: number) => void;
  onLoad: () => void;
}) {
  const [src, setSrc] = useState<string>();
  // The callbacks change identity on every render of the map; the tile only re-asks for a new address or key.
  const latest = useRef({ resolve, onError, onLoad });
  useEffect(() => {
    latest.current = { resolve, onError, onLoad };
  });
  const asked = useRef<{ key: string; failed: boolean }>(undefined);
  useEffect(() => {
    const key = `${url}|${resolveKey}`;
    // Back online: a tile that already has its image (or still waits for it) does not ask again.
    if (asked.current?.key === key && !asked.current.failed) return;
    const mine = { key, failed: false };
    asked.current = mine;
    let alive = true;
    let answered = false;
    void latest.current.resolve(z, x, y, url).then((r) => {
      if (!alive) return;
      answered = true;
      if (r.src) {
        setSrc(r.src);
        latest.current.onLoad();
      } else if (r.error) {
        mine.failed = true;
        latest.current.onError(r.error, r.status);
      }
    });
    return () => {
      alive = false;
      // Cut off before its answer: the next run asks again.
      if (!answered) mine.failed = true;
    };
  }, [url, z, x, y, resolveKey, retry]);
  return src ? (
    <img
      className={styles.tile}
      src={src}
      alt=""
      decoding="async"
      draggable={false}
      style={{ left, top, width: size + 0.5, height: size + 0.5 }}
    />
  ) : null;
}

/**
 * A slippy map without a map library: Web Mercator tiles as `<img>`, drag / pinch / wheel / keys to move,
 * markers on top. The tiles come from `loadTile` (platform fetch → `blob:`), so nothing here talks to the
 * network by itself. Pure maths in `../logic`.
 */
export function TileMap({
  view,
  onView,
  template,
  markers,
  selected,
  line,
  onPick,
  onMarker,
  onLocate,
  labels,
  attribution,
  resolve = onlineOnly,
  resolveKey = '',
  onSize,
  fill = false,
  inset = NO_INSET,
  covers = NO_COVERS,
  onCluster,
  chosen,
  free,
}: {
  /** The marker of the place the page shows (its card is open): the pin stands out and carries its name (K1b). */
  chosen?: string;
  /**
   * The part of the map the page centres into (the search above, the phone sheet and the place card below): the zoom
   * buttons and keys zoom about its middle, so what the page centred stays put (K1b, S14). Default: the inset.
   */
  free?: { top: number; bottom: number };
  view: View;
  /** The map fills its parent's height (the page's stage) instead of its own fixed height. */
  fill?: boolean;
  /** Bands the page lays over the map (the search on top, the phone sheet below): no pin is drawn under them. */
  inset?: { top: number; bottom: number };
  /** Further things the page lays over the map (map px), e.g. the "Karte zeigen" button: no pin under them. */
  covers?: readonly { left: number; top: number; right: number; bottom: number }[];
  /** A group of pins was clicked: the page shows them (fits the view to them). */
  onCluster?: (ids: string[]) => void;
  onView: (view: View) => void;
  template: string;
  /** Where tiles come from; default: the online template only. */
  resolve?: TileResolver;
  resolveKey?: string;
  /** The map element's size in CSS px, whenever it changes (the page derives the shown area from it). */
  onSize?: (width: number, height: number) => void;
  markers: readonly MapMarker[];
  selected?: { lat: number; lon: number; label?: string };
  /** A route line to draw (already thinned). */
  line?: readonly { lat: number; lon: number }[];
  onPick?: (lat: number, lon: number) => void;
  onMarker?: (id: string) => void;
  onLocate?: () => void;
  labels: TileMapLabels;
  attribution: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 640, h: 420 });
  // The credit in the lower right corner lies over the map: no pin under it.
  const credit = useRef<HTMLParagraphElement>(null);
  const [creditSize, setCreditSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = credit.current;
    if (!el) return;
    const measure = () =>
      setCreditSize((c) =>
        c.w === el.offsetWidth && c.h === el.offsetHeight
          ? c
          : { w: el.offsetWidth, h: el.offsetHeight },
      );
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const [problem, setProblem] = useState<{ why: 'blocked' | 'failed'; status?: number }>();
  // One failed tile is not a lasting state: back online, the failed tiles ask again and the note goes.
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const again = () => {
      setProblem(undefined);
      setRetry((n) => n + 1);
    };
    window.addEventListener('online', again);
    return () => window.removeEventListener('online', again);
  }, []);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef({ moved: 0, startX: 0, startY: 0, pinch: 0 });
  const latest = useRef({ view, onView, onSize });
  useEffect(() => {
    latest.current = { view, onView, onSize };
  });

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        setSize({ w: Math.round(r.width), h: Math.round(r.height) });
        latest.current.onSize?.(Math.round(r.width), Math.round(r.height));
      }
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    // The wheel zooms the map, not the page: needs a non-passive listener.
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const { view: v, onView: set } = latest.current;
      set(
        zoomAt(
          v,
          v.zoom + (e.deltaY < 0 ? 0.5 : -0.5),
          e.clientX - r.left,
          e.clientY - r.top,
          r.width,
          r.height,
        ),
      );
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      ro.disconnect();
      el.removeEventListener('wheel', onWheel);
    };
  }, []);

  const tiles = visibleTiles(view, size.w, size.h);
  const onTileError = (why: 'blocked' | 'failed', status?: number) =>
    setProblem((p) => (p?.why === 'blocked' ? p : { why, status }));
  // A tile that loads after a failure shows the network is back: the „failed“ note goes (a block stays).
  // Offline a tile from the memory cache proves nothing: the note stays until the device is back.
  const onTileLoad = () => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    setProblem((p) => (p?.why === 'failed' ? undefined : p));
  };

  function down(e: PointerEvent) {
    box.current?.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 1) {
      gesture.current = { moved: 0, startX: e.clientX, startY: e.clientY, pinch: 0 };
    } else if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      gesture.current.pinch = Math.hypot(a!.x - b!.x, a!.y - b!.y);
      gesture.current.moved = CLICK_PX + 1;
    }
  }
  function move(e: PointerEvent) {
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    const next = { x: e.clientX, y: e.clientY };
    pointers.current.set(e.pointerId, next);
    if (pointers.current.size === 1) {
      gesture.current.moved = Math.max(
        gesture.current.moved,
        Math.hypot(next.x - gesture.current.startX, next.y - gesture.current.startY),
      );
      if (gesture.current.moved > CLICK_PX) onView(panBy(view, next.x - prev.x, next.y - prev.y));
    } else if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      const dist = Math.hypot(a!.x - b!.x, a!.y - b!.y);
      if (gesture.current.pinch > 0 && dist > 0) {
        const r = box.current!.getBoundingClientRect();
        const zoom = view.zoom + Math.log2(dist / gesture.current.pinch);
        onView(
          zoomAt(
            view,
            zoom,
            (a!.x + b!.x) / 2 - r.left,
            (a!.y + b!.y) / 2 - r.top,
            r.width,
            r.height,
          ),
        );
      }
      gesture.current.pinch = dist;
    }
  }
  function up(e: PointerEvent) {
    const wasOne = pointers.current.size === 1;
    pointers.current.delete(e.pointerId);
    if (wasOne && gesture.current.moved <= CLICK_PX && onPick) {
      const r = box.current!.getBoundingClientRect();
      const p = fromScreen(view, e.clientX - r.left, e.clientY - r.top, r.width, r.height);
      onPick(p.lat, p.lon);
    }
    if (pointers.current.size === 1) {
      // One finger lifted: carry on dragging with the other, without a jump.
      gesture.current.pinch = 0;
      gesture.current.moved = CLICK_PX + 1;
    }
  }
  function key(e: KeyboardEvent) {
    const step = 80;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [step, 0],
      ArrowRight: [-step, 0],
      ArrowUp: [0, step],
      ArrowDown: [0, -step],
    };
    const m = moves[e.key];
    if (m) {
      e.preventDefault();
      onView(panBy(view, m[0], m[1]));
    } else if (e.key === '+' || e.key === '=') {
      zoomBy(1);
    } else if (e.key === '-') {
      zoomBy(-1);
    }
  }
  // About the middle of the free part, not of the whole map: a place centred above the sheet stays where it is.
  const band = free ?? inset;
  const zoomBy = (d: number) =>
    onView(
      zoomAt(
        view,
        clampZoom(Math.round(view.zoom) + d),
        size.w / 2,
        (band.top + size.h - band.bottom) / 2,
        size.w,
        size.h,
      ),
    );

  const controlsH = controlsHeight(onLocate && labels.locate ? 3 : 2);
  const byId = new Map(markers.map((m) => [m.id, m] as const));
  // The chosen place goes first: a group it falls into stands on it, and its own pin is drawn last (on top).
  const placePins = markers.filter((m) => m.kind === 'place');
  const ordered = chosen
    ? [...placePins.filter((m) => m.id === chosen), ...placePins.filter((m) => m.id !== chosen)]
    : placePins;
  const spots = pinSpots(
    ordered.map((m) => ({
      id: m.id,
      label: m.label,
      ...toScreen(view, m.lat, m.lon, size.w, size.h),
    })),
    (left, top, right, bottom) =>
      left < 0 ||
      right > size.w ||
      top < inset.top ||
      bottom > size.h - inset.bottom ||
      (right > size.w - CONTROLS_W && top < controlsH) ||
      (right > size.w - creditSize.w && bottom > size.h - inset.bottom - creditSize.h) ||
      covers.some((c) => left < c.right && right > c.left && top < c.bottom && bottom > c.top),
    PIN,
  );
  const mark = selected ? toScreen(view, selected.lat, selected.lon, size.w, size.h) : undefined;
  const chosenSpot = chosen
    ? spots.find((s) => s.ids.length === 1 && s.ids[0] === chosen)
    : undefined;
  const markShown =
    mark && mark.x > -24 && mark.y > -48 && mark.x < size.w + 24 && mark.y < size.h + 24;
  // The name beside the chosen pin (or the picked point): right of it, left where the map's edge is near.
  const tag = chosenSpot
    ? { x: chosenSpot.x, y: chosenSpot.y, text: chosenSpot.labels[0]!, big: true }
    : markShown && selected?.label
      ? { x: mark.x, y: mark.y, text: selected.label }
      : undefined;
  return (
    <div className={fill ? `${styles.wrap} ${styles.fill}` : styles.wrap}>
      <div
        ref={box}
        className={styles.map}
        role="application"
        aria-label={labels.map}
        tabIndex={0}
        data-testid="tile-map"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onDoubleClick={(e) => {
          const r = box.current!.getBoundingClientRect();
          onView(
            zoomAt(
              view,
              Math.round(view.zoom) + 1,
              e.clientX - r.left,
              e.clientY - r.top,
              r.width,
              r.height,
            ),
          );
        }}
        onKeyDown={key}
      >
        {tiles.map((t) => (
          <Tile
            key={`${t.z}/${t.x}/${t.y}`}
            url={tileUrl(template, t.z, t.x, t.y)}
            z={t.z}
            x={t.x}
            y={t.y}
            left={t.left}
            top={t.top}
            size={t.size}
            resolve={resolve}
            resolveKey={resolveKey}
            retry={retry}
            onError={onTileError}
            onLoad={onTileLoad}
          />
        ))}
        {line && line.length > 1 ? (
          <svg
            className={styles.line}
            width={size.w}
            height={size.h}
            aria-hidden="true"
            data-testid="map-line"
          >
            <polyline
              fill="none"
              points={line
                .map((pt) => {
                  const p = toScreen(view, pt.lat, pt.lon, size.w, size.h);
                  return `${Math.round(p.x * 10) / 10},${Math.round(p.y * 10) / 10}`;
                })
                .join(' ')}
            />
          </svg>
        ) : null}
        {/* Under the pins: a name never covers another pin's target. */}
        {tag ? (
          <span
            className={styles.tag}
            data-side={tag.x + PIN / 2 + tagWidth(tag.text) > size.w ? 'left' : 'right'}
            style={{ left: tag.x, top: tag.y }}
            aria-hidden="true"
            data-testid="map-pin-label"
          >
            {tagText(tag.text)}
          </span>
        ) : null}
        {spots.map((spot) => {
          if (spot.ids.length === 1) {
            const m = byId.get(spot.ids[0]!);
            const isChosen = spot.ids[0] === chosen;
            return (
              <button
                key={spot.ids[0]}
                type="button"
                className={isChosen ? `${styles.pin} ${styles.chosen}` : styles.pin}
                style={
                  {
                    left: spot.x,
                    top: spot.y,
                    ...(m?.hue ? { '--pin-hue': m.hue } : {}),
                  } as CSSProperties
                }
                aria-label={spot.labels[0]}
                aria-current={isChosen ? 'true' : undefined}
                title={spot.labels[0]}
                data-testid="map-marker"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => onMarker?.(spot.ids[0]!)}
              >
                <span className={styles.pinHead} aria-hidden="true">
                  <Icon name={m?.icon ?? 'mapPin'} size={isChosen ? 18 : 16} />
                </span>
              </button>
            );
          }
          const withChosen = !!chosen && spot.ids.includes(chosen);
          return (
            <button
              key={spot.ids.join(':')}
              type="button"
              className={
                withChosen
                  ? `${styles.pin} ${styles.cluster} ${styles.chosen}`
                  : `${styles.pin} ${styles.cluster}`
              }
              style={{ left: spot.x, top: spot.y }}
              aria-label={
                labels.cluster?.(spot.ids.length, names(spot.labels)) ?? names(spot.labels)
              }
              title={names(spot.labels)}
              data-testid="map-cluster"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => {
                onCluster?.(spot.ids);
                // The group's button goes once the map comes closer: keep the keyboard on the map.
                box.current?.focus();
              }}
            >
              <span>{formatNumber(spot.ids.length)}</span>
            </button>
          );
        })}
        {markShown ? (
          <span
            className={`${styles.pin} ${styles.selected}`}
            style={{ left: mark.x, top: mark.y }}
          >
            <Icon name="mapPin" size={32} />
          </span>
        ) : null}
        {problem ? (
          <p className={styles.problem} role="status">
            {problem.why === 'blocked'
              ? labels.blocked
              : problem.status
                ? `${labels.failed} (HTTP ${problem.status})`
                : labels.failed}
          </p>
        ) : null}
      </div>
      <div className={styles.controls}>
        <IconButton label={labels.zoomIn} onClick={() => zoomBy(1)}>
          <Icon name="plus" />
        </IconButton>
        <IconButton label={labels.zoomOut} onClick={() => zoomBy(-1)}>
          <Icon name="minus" />
        </IconButton>
        {onLocate && labels.locate ? (
          <IconButton label={labels.locate} onClick={onLocate}>
            <Icon name="locate" />
          </IconButton>
        ) : null}
      </div>
      <p ref={credit} className={styles.attribution}>
        {attribution}
      </p>
    </div>
  );
}
