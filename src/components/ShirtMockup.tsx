import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { ShirtColor } from '../data';
import type { PlacementId } from '../data';
import { PRINT_ZONES, PLACEMENT_ORDER } from '../data';
import { useSettings } from '../settings';
import type { ShirtPhoto } from '../settings';

export const VB_W = 400;
export const VB_H = 440;

// Photo-based base shirt for every color (public/mockup/<color>-<side>.webp, drawn to match the print zones).
// Average chest luminance of each image, used to blend the fabric's folds over the print.
const MOCKUP_LUM: Record<string, number> = { 'blanco-frente': 0.9693, 'blanco-hueso-frente': 0.8946, 'beige-arena-frente': 0.8644, 'naranja-frente': 0.4523, 'negro-frente': 0.1224, 'cafe-tostado-frente': 0.3559, 'verde-oliva-frente': 0.4264, 'blanco-espalda': 0.9693, 'blanco-hueso-espalda': 0.8946, 'beige-arena-espalda': 0.8644, 'naranja-espalda': 0.4523, 'negro-espalda': 0.1224, 'cafe-tostado-espalda': 0.3559, 'verde-oliva-espalda': 0.4264 };

function builtinPhoto(colorName: string, view: 'Frente' | 'Espalda'): ShirtPhoto | undefined {
  const slug = colorName.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, '-');
  const key = `${slug}-${view === 'Frente' ? 'frente' : 'espalda'}`;
  const lum = MOCKUP_LUM[key];
  return lum ? { url: `${import.meta.env.BASE_URL}mockup/${key}.webp`, lum, s: 1, x: 0, y: 0 } : undefined;
}

// Torso rectangle in viewBox units (used for the clip path)
const TORSO = { x: 104, y: 60, w: 192, h: 360 };

interface ShirtMockupProps {
  color: ShirtColor;
  view: 'Frente' | 'Espalda';
  placement: PlacementId;
  scale: number; // 15..100
  text: string;
  font: string;
  ink: string;
  image?: string | null;
  showGuides: boolean;
  compact?: boolean;
  dx?: number; // offset inside the zone, fraction of zone width
  dy?: number; // offset inside the zone, fraction of zone height
  /** When given, the design can be dragged inside its print zone. */
  onMove?: (dx: number, dy: number) => void;
  /** Real shirt photo: undefined = use the one saved in Ajustes, null = always the drawing. */
  photo?: ShirtPhoto | null;
  /** Admin alignment mode: outline of the drawn shirt + every print zone of this side. */
  calibrate?: boolean;
}

/** How far the design centre may move from the zone centre (fraction), so it never leaves the zone. */
function maxOffset(scale: number): number {
  return Math.max(0, (1 - scale / 100) / 2);
}

function zoneRect(id: PlacementId) {
  const z = PRINT_ZONES[id];
  return {
    x: z.x * VB_W,
    y: z.y * VB_H,
    w: z.w * VB_W,
    h: z.h * VB_H,
  };
}

/**
 * T-shirt silhouette with the DTF design rendered INSIDE the same SVG so the
 * design and the garment always share one coordinate system.
 */
export default function ShirtMockup({
  color,
  view,
  placement,
  scale,
  text,
  font,
  ink,
  image,
  showGuides,
  compact = false,
  dx = 0,
  dy = 0,
  onMove,
  photo: photoProp,
  calibrate = false,
}: ShirtMockupProps) {
  const savedPhoto = useSettings().shirtPhotos[color.name]?.[view];
  const builtin = photoProp === undefined && !savedPhoto ? builtinPhoto(color.name, view) : undefined;
  const photo = photoProp === undefined ? savedPhoto ?? builtin : photoProp;
  const fill = color.hex;
  const dark = Boolean(color.dark);
  // Fabric lighting: folds darken, ridges catch light (stronger on dark cloth so they stay visible)
  const foldDark = dark ? 'rgba(0,0,0,0.42)' : 'rgba(40,28,18,0.13)';
  const foldLight = dark ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.30)';
  const stitch = dark ? 'rgba(255,255,255,0.20)' : 'rgba(0,0,0,0.20)';
  const edge = dark ? 'rgba(0,0,0,0.45)' : 'rgba(60,45,35,0.22)';

  const bodyPath = [
    'M158 24',
    'C 142 28, 126 32, 112 37',
    'C 90 44, 72 57, 60 76',
    'C 48 101, 37 126, 27 151',
    'C 25 158, 27 164, 33 167',
    'L84 188',
    'C 90 190, 96 188, 99 182',
    'L103 171',
    'C 106 230, 104 330, 103 412',
    'C 103 417, 106 420, 111 420',
    'C 170 423, 230 423, 289 420',
    'C 294 420, 297 417, 297 412',
    'C 296 330, 294 230, 297 171',
    'L301 182',
    'C 304 188, 310 190, 316 188',
    'L367 167',
    'C 373 164, 375 158, 373 151',
    'C 363 126, 352 101, 340 76',
    'C 328 57, 310 44, 288 37',
    'C 274 32, 258 28, 242 24',
    view === 'Frente' ? 'C 232 52, 168 52, 158 24' : 'C 228 34, 172 34, 158 24',
    'Z',
  ].join(' ');
  const neckPath = view === 'Frente' ? 'M158 24 C 168 52, 232 52, 242 24' : 'M158 24 C 172 34, 228 34, 242 24';

  // Soft creases (blurred). Drawn again ABOVE the print so the design follows the fabric.
  const darkFolds = [
    'M106 180 C 124 192, 140 208, 156 236',
    'M294 180 C 276 192, 260 208, 244 236',
    'M108 250 C 120 262, 128 276, 132 292',
    'M292 250 C 280 262, 272 276, 268 292',
    'M118 372 C 160 386, 236 386, 284 370',
    'M136 402 C 170 394, 232 394, 266 402',
    'M72 98 C 80 122, 82 140, 76 162',
    'M328 98 C 320 122, 318 140, 324 162',
    'M150 58 C 172 68, 228 68, 250 58',
  ];
  const lightFolds = [
    'M114 198 C 132 210, 146 226, 160 252',
    'M286 198 C 268 210, 254 226, 240 252',
    'M128 354 C 170 366, 232 366, 274 354',
    'M58 98 C 64 122, 64 140, 56 158',
    'M342 98 C 336 122, 336 140, 344 158',
  ];
  const zone = zoneRect(placement);
  const lim = maxOffset(scale);
  const odx = Math.max(-lim, Math.min(lim, dx));
  const ody = Math.max(-lim, Math.min(lim, dy));
  const cx = zone.x + zone.w / 2 + odx * zone.w;
  const cy = zone.y + zone.h / 2 + ody * zone.h;

  // Drag to reposition (pointer events work for mouse, pen and touch)
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ x: number; y: number; dx: number; dy: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const toSvg = (e: React.PointerEvent) => {
    const svg = svgRef.current;
    const m = svg?.getScreenCTM();
    if (!svg || !m) return null;
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    return { x: pt.x, y: pt.y };
  };
  const onPointerDown = (e: React.PointerEvent) => {
    if (!onMove) return;
    const p = toSvg(e);
    if (!p) return;
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    drag.current = { x: p.x, y: p.y, dx: odx, dy: ody };
    setDragging(true);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!onMove || !drag.current) return;
    const p = toSvg(e);
    if (!p) return;
    const nx = drag.current.dx + (p.x - drag.current.x) / zone.w;
    const ny = drag.current.dy + (p.y - drag.current.y) / zone.h;
    onMove(Math.max(-lim, Math.min(lim, nx)), Math.max(-lim, Math.min(lim, ny)));
  };
  const endDrag = () => {
    drag.current = null;
    setDragging(false);
  };

  // Design box: scale fraction of the zone, capped to the zone itself, centered on (cx, cy)
  const s = scale / 100;
  const boxW = zone.w * s;
  const boxH = zone.h * s;
  const boxX = cx - boxW / 2;
  const boxY = cy - boxH / 2;

  // For image + text together: image ~70% height on top, text ~30% below
  const hasImage = Boolean(image);
  const hasText = text.trim().length > 0;
  const imgH = hasImage && hasText ? boxH * 0.7 : boxH;
  const textH = hasImage && hasText ? boxH * 0.3 : 0;
  const textY = boxY + imgH;

  // Unique ids so several mockups (studio + cart thumbnails) never share defs
  const uid = useId().replace(/:/g, '');
  const shadeId = `shirtShade-${uid}`;
  const clipId = `torso-clip-${uid}`;
  const bodyClipId = `body-clip-${uid}`;
  const blurId = `fold-blur-${uid}`;
  const grainId = `grain-${uid}`;
  const printId = `print-${uid}`;
  const chestId = `chest-${uid}`;
  const frameId = `frame-${uid}`;
  const shadeClipId = `shade-clip-${uid}`;
  const photoShadeId = `photo-shade-${uid}`;

  // Photo placement inside the 400×440 frame (fitted, then zoomed and shifted)
  const pw = VB_W * (photo?.s ?? 1);
  const ph = VB_H * (photo?.s ?? 1);
  const px = (VB_W - pw) / 2 + (photo?.x ?? 0) * VB_W;
  const py = (VB_H - ph) / 2 + (photo?.y ?? 0) * VB_H;
  // Luminance normalised to the shirt's average: folds < 1 (darken the print), flat cloth ≈ 1
  const k = photo ? 1.04 / photo.lum : 1;
  const lumRow = `${(0.2126 * k).toFixed(4)} ${(0.7152 * k).toFixed(4)} ${(0.0722 * k).toFixed(4)} 0 0`;

  const textRef = useRef<SVGTextElement>(null);
  // Text size per 1px of font-size, measured once per text/font. Measuring per unit (instead of
  // at the current, possibly shrunk size) avoids the overflow/flicker of a feedback loop.
  const [unit, setUnit] = useState({ w: 0, h: 0 });

  const maxFontSize = 44;
  const baseFontSize = Math.min(maxFontSize, imgH * 0.4, textH > 0 ? textH * 0.8 : boxH * 0.4);
  const availW = boxW * 0.98;
  const availH = (textH > 0 ? textH : boxH) * 0.98;
  const fontSize =
    unit.w > 0
      ? Math.max(1, Math.min(baseFontSize, availW / unit.w, availH / unit.h))
      : baseFontSize;

  useLayoutEffect(() => {
    const el = textRef.current;
    if (!el) return;
    try {
      const bbox = el.getBBox();
      const fs = parseFloat(el.style.fontSize) || fontSize;
      if (bbox.width > 0 && fs > 0) {
        const next = { w: bbox.width / fs, h: bbox.height / fs };
        setUnit(prev => (Math.abs(prev.w - next.w) > 0.001 || Math.abs(prev.h - next.h) > 0.001 ? next : prev));
      }
    } catch {
      // getBBox can fail if the element is not rendered
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, font]);

  // Web fonts load after first paint: re-measure once they are ready
  useEffect(() => {
    const fonts = (document as Document & { fonts?: FontFaceSet }).fonts;
    fonts?.ready.then(() => {
      const el = textRef.current;
      if (!el) return;
      try {
        const bbox = el.getBBox();
        const fs = parseFloat(el.style.fontSize) || 0;
        if (bbox.width > 0 && fs > 0) setUnit({ w: bbox.width / fs, h: bbox.height / fs });
      } catch {
        /* ignore */
      }
    });
  }, [font]);

  return (
    <div className={compact ? 'relative w-full' : 'relative mx-auto w-full max-w-sm'} style={{ aspectRatio: `${VB_W} / ${VB_H}`, containerType: 'inline-size' }}>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${VB_W} ${VB_H}`}
        className="absolute inset-0 w-full h-full transition-colors duration-300"
        role="img"
        aria-label={`Camiseta color ${color.name}, vista ${view}`}
        style={compact || (photo && !builtin) ? undefined : { filter: 'drop-shadow(0 14px 22px rgba(44,36,30,0.22))' }}
      >
        <defs>
          <linearGradient id={shadeId} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="rgba(0,0,0,0.22)" />
            <stop offset="0.16" stopColor="rgba(0,0,0,0.04)" />
            <stop offset="0.5" stopColor="rgba(0,0,0,0)" />
            <stop offset="0.84" stopColor="rgba(0,0,0,0.05)" />
            <stop offset="1" stopColor="rgba(0,0,0,0.24)" />
          </linearGradient>
          <radialGradient id={chestId} cx="0.5" cy="0.3" r="0.55">
            <stop offset="0" stopColor={dark ? 'rgba(255,255,255,0.07)' : 'rgba(255,255,255,0.28)'} />
            <stop offset="1" stopColor="rgba(255,255,255,0)" />
          </radialGradient>
          <clipPath id={clipId}>
            <rect x={TORSO.x} y={TORSO.y} width={TORSO.w} height={TORSO.h} />
          </clipPath>
          <clipPath id={bodyClipId}>
            <path d={bodyPath} />
          </clipPath>
          <filter id={blurId} x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation={compact ? 4 : 8} />
          </filter>
          {/* Cotton knit grain */}
          <filter id={grainId} x="0" y="0" width="100%" height="100%">
            <feTurbulence type="fractalNoise" baseFrequency="1.1 0.9" numOctaves="2" seed="7" result="n" />
            <feColorMatrix
              in="n"
              type="matrix"
              values={dark ? '0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 0.09 -0.02' : '0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0.11 -0.03'}
            />
          </filter>
          {/* Print sits IN the fabric: tiny warp + knit showing through */}
          <filter id={printId} x="-5%" y="-5%" width="110%" height="110%">
            <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="3" result="warp" />
            <feDisplacementMap in="SourceGraphic" in2="warp" scale="2.5" xChannelSelector="R" yChannelSelector="G" result="d" />
            <feTurbulence type="fractalNoise" baseFrequency="1.4" numOctaves="1" seed="11" result="k" />
            <feColorMatrix in="k" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -0.35 1.12" result="km" />
            <feComposite in="d" in2="km" operator="in" />
          </filter>
        </defs>

        {photo && (
          <>
            <clipPath id={frameId}>
              <rect x="0" y="0" width={VB_W} height={VB_H} rx="22" />
            </clipPath>
            <clipPath id={shadeClipId}>
              <rect x={boxX} y={boxY} width={boxW} height={boxH} />
            </clipPath>
            <filter id={photoShadeId} colorInterpolationFilters="sRGB">
              <feColorMatrix type="matrix" values={`${lumRow}  ${lumRow}  ${lumRow}  0 0 0 1 0`} />
            </filter>
            <g clipPath={`url(#${frameId})`}>
              {!builtin && <rect x="0" y="0" width={VB_W} height={VB_H} fill="#EFEAE2" />}
              <image href={photo.url} x={px} y={py} width={pw} height={ph} preserveAspectRatio="xMidYMid meet" />
            </g>
          </>
        )}
        {!photo && (<>
        {/* inside of the shirt seen through the neck opening */}
        {view === 'Frente' && (
          <>
            <path d="M156 25 C 170 15, 230 15, 244 25 C 232 52, 168 52, 156 25 Z" fill={fill} />
            <path d="M156 25 C 170 15, 230 15, 244 25 C 232 52, 168 52, 156 25 Z" fill="rgba(0,0,0,0.38)" />
            <path d="M166 22 C 180 17, 220 17, 234 22" fill="none" stroke={fill} strokeWidth="7" strokeLinecap="round" />
            <path d="M166 22 C 180 17, 220 17, 234 22" fill="none" stroke="rgba(0,0,0,0.22)" strokeWidth="7" strokeLinecap="round" />
          </>
        )}

        <path d={bodyPath} fill={fill} stroke={edge} strokeWidth="2.5" strokeLinejoin="round" />

        <g clipPath={`url(#${bodyClipId})`} pointerEvents="none">
          <rect x="0" y="0" width={VB_W} height={VB_H} fill={`url(#${shadeId})`} />
          <rect x="0" y="0" width={VB_W} height={VB_H} fill={`url(#${chestId})`} />
          <rect x="0" y="0" width={VB_W} height={VB_H} filter={`url(#${grainId})`} opacity={compact ? 0.5 : 1} />
          <g filter={`url(#${blurId})`} fill="none" strokeLinecap="round">
            {darkFolds.map(d => <path key={d} d={d} stroke={foldDark} strokeWidth="15" />)}
            {lightFolds.map(d => <path key={d} d={d} stroke={foldLight} strokeWidth="12" />)}
          </g>

          {/* set-in sleeve seams */}
          <path d="M103 171 C 97 130, 99 88, 112 38" fill="none" stroke={edge} strokeWidth="1.6" />
          <path d="M297 171 C 303 130, 301 88, 288 38" fill="none" stroke={edge} strokeWidth="1.6" />
          {/* sleeve and bottom hems with double stitching */}
          <path d="M36 155 L 92 178" stroke={stitch} strokeWidth="1.2" strokeDasharray="3 2.4" fill="none" />
          <path d="M38 150 L 94 173" stroke={stitch} strokeWidth="1.2" strokeDasharray="3 2.4" fill="none" />
          <path d="M364 155 L 308 178" stroke={stitch} strokeWidth="1.2" strokeDasharray="3 2.4" fill="none" />
          <path d="M362 150 L 306 173" stroke={stitch} strokeWidth="1.2" strokeDasharray="3 2.4" fill="none" />
          <path d="M104 407 C 170 410, 230 410, 296 407" stroke={stitch} strokeWidth="1.2" strokeDasharray="3 2.4" fill="none" />
          <path d="M104 402 C 170 405, 230 405, 296 402" stroke={stitch} strokeWidth="1.2" strokeDasharray="3 2.4" fill="none" />
          {view === 'Espalda' && (
            <path d="M118 62 C 160 72, 240 72, 282 62" fill="none" stroke={stitch} strokeWidth="1.2" strokeDasharray="3 2.4" />
          )}
        </g>

        {/* ribbed collar */}
        <path d={neckPath} fill="none" stroke={fill} strokeWidth="11" strokeLinecap="round" />
        <path d={neckPath} fill="none" stroke="rgba(0,0,0,0.16)" strokeWidth="11" strokeLinecap="round" />
        <path d={neckPath} fill="none" stroke={dark ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.10)'} strokeWidth="10" strokeDasharray="0.8 1.6" />
        <path
          d={view === 'Frente' ? 'M152 27 C 165 61, 235 61, 248 27' : 'M152 27 C 168 42, 232 42, 248 27'}
          fill="none"
          stroke={stitch}
          strokeWidth="1.2"
          strokeDasharray="3 2.4"
        />
        </>)}

        {/* DTF design, clipped to the torso */}
        <g clipPath={`url(#${clipId})`}>
          {showGuides && (
            <rect
              x={zone.x}
              y={zone.y}
              width={zone.w}
              height={zone.h}
              fill="none"
              stroke="rgba(232,93,4,0.55)"
              strokeWidth="1.5"
              strokeDasharray="5 4"
            />
          )}
          <g
            filter={compact ? undefined : `url(#${printId})`}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            style={onMove ? { cursor: dragging ? 'grabbing' : 'grab', touchAction: 'none' } : undefined}
            data-design
          >
          {onMove && (hasImage || hasText) && (
            // Invisible hit area so the whole design box is easy to grab
            <rect x={boxX} y={boxY} width={boxW} height={boxH} fill="transparent" />
          )}
          {onMove && dragging && (
            <rect x={boxX} y={boxY} width={boxW} height={boxH} fill="none" stroke="rgba(232,93,4,0.9)" strokeWidth="1.5" />
          )}
          {hasImage && (
            <image
              href={image ?? undefined}
              x={boxX}
              y={boxY}
              width={boxW}
              height={imgH}
              preserveAspectRatio="xMidYMid meet"
            />
          )}
          {hasText && (
            <text
              ref={textRef}
              x={cx}
              y={hasImage ? textY + textH / 2 : cy}
              textAnchor="middle"
              dominantBaseline="central"
              style={{
                fontFamily: font,
                fill: ink,
                fontSize,
                fontWeight: 700,
                whiteSpace: 'pre',
              }}
            >
              {text}
            </text>
          )}
          </g>
          {!photo && (hasImage || hasText) && (
            // Fabric folds over the print, so it looks pressed into the cotton
            <g filter={`url(#${blurId})`} fill="none" strokeLinecap="round" pointerEvents="none" opacity={dark ? 0.6 : 0.85}>
              {darkFolds.map(d => <path key={d} d={d} stroke={foldDark} strokeWidth="15" />)}
              {lightFolds.map(d => <path key={d} d={d} stroke={foldLight} strokeWidth="10" />)}
            </g>
          )}
        </g>
        {photo && (hasImage || hasText) && (
          // The photo's own folds and light, multiplied over the print
          <image
            href={photo.url}
            x={px}
            y={py}
            width={pw}
            height={ph}
            preserveAspectRatio="xMidYMid meet"
            clipPath={`url(#${shadeClipId})`}
            filter={`url(#${photoShadeId})`}
            style={{ mixBlendMode: 'multiply' }}
            pointerEvents="none"
            opacity={0.9}
          />
        )}
        {calibrate && (
          <g pointerEvents="none">
            <path d={bodyPath} fill="none" stroke="rgba(232,93,4,0.9)" strokeWidth="2" strokeDasharray="6 4" />
            {PLACEMENT_ORDER.filter(id => PRINT_ZONES[id].view === view).map(id => {
              const z = zoneRect(id);
              return <rect key={id} x={z.x} y={z.y} width={z.w} height={z.h} fill="rgba(232,93,4,0.08)" stroke="rgba(232,93,4,0.7)" strokeWidth="1.2" />;
            })}
          </g>
        )}
      </svg>
    </div>
  );
}
