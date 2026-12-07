import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type * as maplibregl from 'maplibre-gl';
import {
  CATEGORY_PIN_DEFAULTS,
  PIN_ICON_MAP,
  getPinImageId,
  resolvePlacePinStyle,
} from '@/config/pinCatalog';
import type { PinIconKey, Place } from '@/types/models';

const PIN_WIDTH = 56;
const PIN_HEIGHT = 72;

function drawPinTeardropBase(
  ctx: CanvasRenderingContext2D,
  color: string,
  withCenterDot: boolean,
): void {
  ctx.clearRect(0, 0, PIN_WIDTH, PIN_HEIGHT);

  const cx = 28;
  const cy = 24;
  const r = 18;
  const tipY = 68;
  const alpha = Math.acos(r / (tipY - cy));
  const leftX = cx - r * Math.sin(alpha);
  const rightX = cx + r * Math.sin(alpha);
  const tangentY = cy + r * Math.cos(alpha);

  ctx.beginPath();
  ctx.moveTo(cx, tipY);
  ctx.lineTo(leftX, tangentY);
  ctx.arc(cx, cy, r, Math.PI / 2 + alpha, Math.PI * 2 + (Math.PI / 2 - alpha), false);
  ctx.lineTo(rightX, tangentY);
  ctx.closePath();

  ctx.lineWidth = 4;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#FFFFFF';
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.fill();

  if (withCenterDot) {
    ctx.beginPath();
    ctx.arc(cx, cy, 5.5, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
  }
}

function buildLucideSvgDataUrl(iconKey: PinIconKey): string | null {
  const iconDef = PIN_ICON_MAP[iconKey] ?? PIN_ICON_MAP.pin;
  let svgMarkup = renderToStaticMarkup(
    createElement(iconDef.Icon, {
      size: 22,
      color: '#FFFFFF',
      strokeWidth: 2.25,
    }),
  );

  if (!svgMarkup.includes('<svg')) return null;
  if (!svgMarkup.includes('xmlns=')) {
    svgMarkup = svgMarkup.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMarkup)}`;
}

export function ensurePinImageOnMap(
  map: maplibregl.Map,
  color: string,
  iconKey: PinIconKey,
): string {
  const imageId = getPinImageId(color, iconKey);
  if (map.hasImage(imageId)) return imageId;
  if (typeof document === 'undefined') return imageId;

  const canvas = document.createElement('canvas');
  canvas.width = PIN_WIDTH;
  canvas.height = PIN_HEIGHT;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return imageId;

  drawPinTeardropBase(ctx, color, true);
  map.addImage(imageId, ctx.getImageData(0, 0, PIN_WIDTH, PIN_HEIGHT), {
    pixelRatio: 2,
  });

  if (typeof Image !== 'undefined') {
    const svgUrl = buildLucideSvgDataUrl(iconKey);
    if (svgUrl) {
      const img = new Image();
      img.onload = () => {
        drawPinTeardropBase(ctx, color, false);
        ctx.drawImage(img, 17, 13, 22, 22);
        try {
          if (map.hasImage(imageId)) {
            map.updateImage(imageId, ctx.getImageData(0, 0, PIN_WIDTH, PIN_HEIGHT));
          }
        } catch {
          // Mapa pode ter sido desmontado antes do decode do SVG
        }
      };
      img.src = svgUrl;
    }
  }

  return imageId;
}

export function registerDefaultPinImages(map: maplibregl.Map): void {
  for (const def of Object.values(CATEGORY_PIN_DEFAULTS)) {
    ensurePinImageOnMap(map, def.color, def.icon);
  }
}

export function registerPlacePinImages(map: maplibregl.Map, places: Place[]): void {
  for (const place of places) {
    if (place.isCasa) continue;
    const style = resolvePlacePinStyle(place);
    ensurePinImageOnMap(map, style.color, style.icon);
  }
}
