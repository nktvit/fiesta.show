import type Hls from 'hls.js';

// Exposes our own hls.js instance's quality levels as `video.videoRenditions`,
// the list Video.js v10's quality menu reads (VideoRenditionListLike in
// @videojs/media). Video.js only fills this list itself when its own
// <hlsjs-video> owns hls.js; we keep ours (tuned ABR config, error recovery,
// server escalation), so we provide the list.

export interface HlsRendition {
  id: string;
  width: number | undefined;
  height: number | undefined;
  bitrate: number | undefined;
  frameRate: number | undefined;
  codec: string | undefined;
  selected: boolean;
  active: boolean;
}

type LevelSource = Pick<Hls, 'levels' | 'autoLevelEnabled' | 'manualLevel' | 'nextLevel' | 'currentLevel'>;

function renditionEvent(type: string, rendition?: HlsRendition): Event {
  return Object.assign(new Event(type), rendition ? { rendition } : {});
}

// Snap a level's real pixel size to the nearest standard tier so the quality
// menu reads "2160p / 1080p / 720p..." and not the raw encoded height. Scope /
// 'Scope (2.40:1)' masters are stored at odd heights (e.g. 3840x1896), which the
// menu would otherwise show verbatim as "1896p". We classify by width (stable
// across aspect ratios) and fall back to height. Returns the tier's canonical
// width/height; undefined stays undefined (menu shows no size for that level).
const QUALITY_TIERS: ReadonlyArray<{ w: number; h: number }> = [
  { w: 3840, h: 2160 },
  { w: 2560, h: 1440 },
  { w: 1920, h: 1080 },
  { w: 1280, h: 720 },
  { w: 854, h: 480 },
  { w: 640, h: 360 },
  { w: 426, h: 240 },
];
function snapTier(width: number | undefined, height: number | undefined): { width: number | undefined; height: number | undefined } {
  const w = width || 0;
  const h = height || 0;
  if (!w && !h) return { width, height };
  // Prefer width when we have it (unaffected by letterboxing); else use height.
  const metric = w ? 'w' : 'h';
  const value = w || h;
  let best = QUALITY_TIERS[0];
  let bestDist = Infinity;
  for (const t of QUALITY_TIERS) {
    const d = Math.abs(t[metric] - value);
    if (d < bestDist) {
      bestDist = d;
      best = t;
    }
  }
  return { width: best.w, height: best.h };
}

export class HlsRenditionList extends EventTarget {
  [index: number]: HlsRendition;
  private items: HlsRendition[] = [];

  constructor(private readonly hls: LevelSource) {
    super();
  }

  get length(): number {
    return this.items.length;
  }

  [Symbol.iterator](): Iterator<HlsRendition> {
    return this.items[Symbol.iterator]();
  }

  getRenditionById(id: string): HlsRendition | null {
    return this.items.find((r) => r.id === id) ?? null;
  }

  // -1 = Auto (hls.js ABR). Anything else pins that level. manualLevel is the
  // viewer's pin; nextLevel would be the level of the next buffered fragment.
  get selectedIndex(): number {
    return this.hls.autoLevelEnabled ? -1 : this.hls.manualLevel;
  }

  set selectedIndex(index: number) {
    // nextLevel switches at the next fragment without flushing the buffer, so a
    // pick never stalls playback; -1 hands control back to ABR.
    this.hls.nextLevel = index >= 0 && index < this.items.length ? index : -1;
    this.items.forEach((r, i) => (r.selected = i === index));
    this.dispatchEvent(renditionEvent('change'));
  }

  // Rebuild from hls.levels (MANIFEST_PARSED / LEVELS_UPDATED).
  sync(): void {
    for (let i = 0; i < this.items.length; i++) delete this[i];
    this.items = this.hls.levels.map((l, i) => {
      const tier = snapTier(l.width || undefined, l.height || undefined);
      return {
      id: String(i),
      width: tier.width,
      height: tier.height,
      bitrate: l.bitrate || undefined,
      frameRate: l.frameRate || undefined,
      codec: l.videoCodec || undefined,
      selected: !this.hls.autoLevelEnabled && i === this.hls.manualLevel,
      active: i === this.hls.currentLevel,
      };
    });
    this.items.forEach((r, i) => (this[i] = r));
    for (const r of this.items) this.dispatchEvent(renditionEvent('addrendition', r));
  }

  // LEVEL_SWITCHED: which level is actually playing now.
  setActive(level: number): void {
    this.items.forEach((r, i) => (r.active = i === level));
    this.dispatchEvent(renditionEvent('activechange'));
  }
}

// Install on the <video> BEFORE hls.attachMedia(): Video.js re-reads
// `videoRenditions` on `loadstart`. Returns the list; call remove() on teardown.
export function installRenditions(video: HTMLVideoElement, hls: LevelSource): {
  list: HlsRenditionList;
  remove: () => void;
} {
  const list = new HlsRenditionList(hls);
  Object.defineProperty(video, 'videoRenditions', { configurable: true, get: () => list });
  return {
    list,
    remove: () => {
      delete (video as unknown as { videoRenditions?: unknown }).videoRenditions;
    },
  };
}
