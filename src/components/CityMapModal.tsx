import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bike,
  Bird,
  Car,
  Coffee,
  Compass,
  Flag,
  Fuel,
  Home,
  Minus,
  Plus,
  Shirt,
  Store,
  Trees,
  Wrench,
  X,
} from 'lucide-react';
import {
  buildCityPois,
  CityPoi,
  CityPoiCategory,
  CityWaypoint,
  computeRoadRoute,
  MAP_BLOCKS,
  MAP_BUILDINGS,
  MAP_ROADS,
  MAP_WORLD_BOUNDS,
} from '../game/navigation';
import { HudSnapshot } from '../game/types';

interface CityMapModalProps {
  hud: HudSnapshot;
  ownedHouseIds: string[];
  customWaypoint: CityWaypoint | null;
  onSetWaypoint: (wp: CityWaypoint | null) => void;
  onSummonBike: () => void;
  onFastTravel?: (x: number, z: number, label: string) => void;
  onClose: () => void;
}

const SUMMON_PRICE = 100;

function traceRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number
) {
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, radius);
    return;
  }
  const r = Math.min(radius, w * 0.5, h * 0.5);
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function poiIcon(cat: CityPoiCategory) {
  switch (cat) {
    case 'house_owned':
    case 'house_sale':
      return Home;
    case 'garage':
    case 'repair':
      return Wrench;
    case 'fuel':
      return Fuel;
    case 'clothes':
      return Shirt;
    case 'petshop':
      return Bird;
    case 'tea':
      return Coffee;
    case 'park':
      return Trees;
    case 'taxi':
      return Car;
    default:
      return Store;
  }
}

function poiGlyph(cat: CityPoiCategory): string {
  switch (cat) {
    case 'house_owned':
    case 'house_sale':
      return '⌂';
    case 'garage':
      return 'G';
    case 'repair':
      return 'T';
    case 'fuel':
      return 'P';
    case 'clothes':
      return 'M';
    case 'petshop':
      return 'K';
    case 'tea':
      return 'Ç';
    case 'taxi':
      return 'TX';
    case 'park':
      return '♣';
    default:
      return 'B';
  }
}

// Clean treeless map matching the obstacle-free neighborhood
const MAP_TREES: Array<{ x: number; z: number; r: number }> = [];

export const CityMapModal: React.FC<CityMapModalProps> = ({
  hud,
  ownedHouseIds,
  customWaypoint,
  onSetWaypoint,
  onSummonBike,
  onFastTravel,
  onClose,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ w: 800, h: 520 });

  // View camera in world coordinates + zoom (px per world meter)
  const [cam, setCam] = useState(() => ({
    x: hud.playerPos.x,
    z: hud.playerPos.z,
    zoom: 2.15,
  }));
  const camRef = useRef(cam);
  camRef.current = cam;

  // Pointer & multi-touch pinch tracking
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const gestureRef = useRef<{
    startX: number;
    startY: number;
    startCamX: number;
    startCamZ: number;
    moved: boolean;
    pinched: boolean;
    pinchDist: number;
    pinchZoom: number;
  } | null>(null);

  const pois = useMemo(() => buildCityPois(ownedHouseIds), [ownedHouseIds]);

  const activeTarget = useMemo(() => {
    if (hud.activeMission?.targetPos) {
      return {
        label: hud.activeMission.title,
        subtitle: hud.activeMission.objectiveText,
        x: hud.activeMission.targetPos.x,
        z: hud.activeMission.targetPos.z,
        isMission: true,
      };
    }
    if (hud.courierState) {
      return {
        label:
          hud.courierState.phase === 'pickup'
            ? hud.courierState.pickupLabel
            : hud.courierState.destLabel,
        subtitle: `${hud.courierState.itemLabel} (+${hud.courierState.rewardMoney} ₺)`,
        x: hud.courierState.targetPos.x,
        z: hud.courierState.targetPos.z,
        isMission: true,
      };
    }
    if (customWaypoint) {
      return {
        label: customWaypoint.label,
        subtitle: 'İşaretlenen Hedef',
        x: customWaypoint.x,
        z: customWaypoint.z,
        isMission: false,
      };
    }
    return null;
  }, [hud.activeMission, hud.courierState, customWaypoint]);

  const route = useMemo(() => {
    if (!activeTarget) return null;
    return computeRoadRoute(hud.playerPos.x, hud.playerPos.z, activeTarget.x, activeTarget.z);
  }, [hud.playerPos.x, hud.playerPos.z, activeTarget]);

  // Responsive canvas sizing
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const r = entries[0]?.contentRect;
      if (r && r.width > 0 && r.height > 0) {
        setSize({ w: Math.round(r.width), h: Math.round(r.height) });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Draw razor-sharp city map canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.max(1, Math.floor(size.w * dpr));
    canvas.height = Math.max(1, Math.floor(size.h * dpr));
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const { w, h } = size;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const toSX = (wx: number) => cx + (wx - cam.x) * cam.zoom;
    const toSY = (wz: number) => cy + (wz - cam.z) * cam.zoom;

    // 1. Base crisp paper-toned ground
    ctx.fillStyle = '#d8dfd4';
    ctx.fillRect(0, 0, w, h);

    // 2. Southern Mediterranean Sea & Coastal Edge
    const seaY = toSY(188);
    if (seaY < h) {
      const seaGrad = ctx.createLinearGradient(0, seaY, 0, h);
      seaGrad.addColorStop(0, '#58b4da');
      seaGrad.addColorStop(1, '#257ca8');
      ctx.fillStyle = seaGrad;
      ctx.fillRect(0, seaY, w, h - seaY);
    }

    // 3. Road Network (underlay casing + clean bright avenue surface + center dashed lines)
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const r of MAP_ROADS) {
      ctx.strokeStyle = r.surface === 'dirt' ? '#9c7d56' : '#cbd5e1';
      ctx.lineWidth = (r.width + 2.6) * cam.zoom;
      ctx.beginPath();
      ctx.moveTo(toSX(r.x1), toSY(r.z1));
      ctx.lineTo(toSX(r.x2), toSY(r.z2));
      ctx.stroke();
    }
    for (const r of MAP_ROADS) {
      ctx.strokeStyle = r.surface === 'dirt' ? '#c8a97e' : '#f8fafc';
      ctx.lineWidth = r.width * cam.zoom;
      ctx.beginPath();
      ctx.moveTo(toSX(r.x1), toSY(r.z1));
      ctx.lineTo(toSX(r.x2), toSY(r.z2));
      ctx.stroke();
    }
    // Subtle center dashes when zoomed in
    if (cam.zoom >= 1.55) {
      ctx.save();
      ctx.setLineDash([5 * cam.zoom * 0.55, 5 * cam.zoom * 0.55]);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.55)';
      ctx.lineWidth = Math.max(1, 0.65 * cam.zoom);
      for (const r of MAP_ROADS) {
        if (r.surface === 'dirt') continue;
        ctx.beginPath();
        ctx.moveTo(toSX(r.x1), toSY(r.z1));
        ctx.lineTo(toSX(r.x2), toSY(r.z2));
        ctx.stroke();
      }
      ctx.restore();
    }

    // 4. City District Blocks
    for (const b of MAP_BLOCKS) {
      const bx = toSX(b.x - b.w * 0.5);
      const by = toSY(b.z - b.d * 0.5);
      const bw = b.w * cam.zoom;
      const bd = b.d * cam.zoom;
      ctx.fillStyle =
        b.kind === 'commercial'
          ? '#eadbb9'
          : b.kind === 'park'
            ? '#bce0ad'
            : b.kind === 'industrial'
              ? '#cfd7e3'
              : b.kind === 'lot'
                ? '#d7e8fb'
                : b.kind === 'beach'
                  ? '#f2e2b5'
                  : '#dfe3e8';
      ctx.strokeStyle = 'rgba(100, 116, 139, 0.35)';
      ctx.lineWidth = 1;
      ctx.fillRect(bx, by, bw, bd);
      ctx.strokeRect(bx, by, bw, bd);

      // Subtle parking bay lines inside lot blocks
      if (b.kind === 'lot' && cam.zoom >= 1.4) {
        ctx.strokeStyle = 'rgba(59, 130, 246, 0.25)';
        ctx.lineWidth = 1;
        for (let lx = 6; lx < b.w - 4; lx += 7) {
          ctx.beginPath();
          ctx.moveTo(bx + lx * cam.zoom, by + 4 * cam.zoom);
          ctx.lineTo(bx + lx * cam.zoom, by + 13 * cam.zoom);
          ctx.stroke();
        }
      }
    }

    // 5. Park Trees removed for clean open map
    if (MAP_TREES.length > 0) {
      for (const tr of MAP_TREES) {
        const tx = toSX(tr.x);
        const ty = toSY(tr.z);
        const rad = Math.max(1.8, tr.r * cam.zoom);
        ctx.fillStyle = '#5a9c4b';
        ctx.beginPath();
        ctx.arc(tx, ty, rad, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 6. 2D Shaded Building Footprints
    for (const bld of MAP_BUILDINGS) {
      const x = toSX(bld.x - bld.w * 0.5);
      const y = toSY(bld.z - bld.d * 0.5);
      const bw = bld.w * cam.zoom;
      const bd = bld.d * cam.zoom;
      // Soft drop shadow
      ctx.fillStyle = 'rgba(15, 23, 42, 0.18)';
      ctx.fillRect(x + 2, y + 2, bw, bd);
      ctx.fillStyle =
        bld.tone === 'house'
          ? '#a68d70'
          : bld.tone === 'warm'
            ? '#b69f79'
            : '#8d96a5';
      ctx.fillRect(x, y, bw, bd);
      // Inner rooftop bevel highlight
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y + 0.5, Math.max(0, bw - 1), Math.max(0, bd - 1));
    }

    // 7. District Badge Labels
    if (cam.zoom >= 1.15) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `800 ${Math.max(8, Math.min(12, Math.round(cam.zoom * 4.4)))}px system-ui, sans-serif`;
      for (const b of MAP_BLOCKS) {
        if (!b.label) continue;
        const lx = toSX(b.x);
        const ly = toSY(b.z);
        const metrics = ctx.measureText(b.label);
        const pw = metrics.width + 12;
        const ph = 16;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
        ctx.beginPath();
        traceRoundedRect(ctx, lx - pw * 0.5, ly - ph * 0.5, pw, ph, 5);
        ctx.fill();
        ctx.fillStyle = '#f8fafc';
        ctx.fillText(b.label, lx, ly + 0.5);
      }
    }

    // 8. Bright Magenta/Purple GPS Route Line along actual road graph
    if (route && route.points.length >= 2) {
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      // Crisp white outer casing
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(5.5, 3.6 * cam.zoom);
      ctx.beginPath();
      ctx.moveTo(toSX(route.points[0].x), toSY(route.points[0].z));
      for (let i = 1; i < route.points.length; i++) {
        ctx.lineTo(toSX(route.points[i].x), toSY(route.points[i].z));
      }
      ctx.stroke();

      // Vibrant magenta-purple core line
      ctx.strokeStyle = '#c026d3';
      ctx.lineWidth = Math.max(3.6, 2.3 * cam.zoom);
      ctx.beginPath();
      ctx.moveTo(toSX(route.points[0].x), toSY(route.points[0].z));
      for (let i = 1; i < route.points.length; i++) {
        ctx.lineTo(toSX(route.points[i].x), toSY(route.points[i].z));
      }
      ctx.stroke();
    }

    // 9. POI Pins
    const pinR = Math.max(8, Math.min(11.5, cam.zoom * 4.8));
    for (const p of pois) {
      const px = toSX(p.x);
      const py = toSY(p.z);
      if (px < -24 || px > w + 24 || py < -24 || py > h + 24) continue;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
      ctx.beginPath();
      ctx.arc(px, py + 1.5, pinR + 1, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = p.color;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px, py, pinR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = `800 ${Math.round(pinR * 1.05)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(poiGlyph(p.category), px, py + 0.5);
    }

    // 10. Parked Bike Pin (when on foot)
    if (!hud.onBike) {
      const bx = toSX(hud.bikePos.x);
      const by = toSY(hud.bikePos.z);
      ctx.fillStyle = '#0284c7';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      traceRoundedRect(ctx, bx - 8, by - 8, 16, 16, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 9px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('M', bx, by + 0.5);
    }

    // 10b. Dynamic World Systems Pins (Gang Territories, Heists, Courier Hub, Parked Cars & Defne Routine)
    if (hud.worldPins) {
      for (const wp of hud.worldPins) {
        const wx = toSX(wp.x);
        const wy = toSY(wp.z);
        if (wp.kind === 'gang' && wp.radius) {
          const sr = wp.radius * cam.zoom;
          ctx.save();
          ctx.strokeStyle = wp.color;
          ctx.fillStyle = `${wp.color}28`;
          ctx.lineWidth = 2;
          ctx.setLineDash([5, 4]);
          ctx.beginPath();
          ctx.arc(wx, wy, sr, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
          ctx.fillStyle = '#f8fafc';
          ctx.font = '700 10px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(wp.label, wx, wy - sr - 5);
        } else if (wp.kind === 'heist') {
          ctx.fillStyle = wp.color;
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(wx, wy, 6.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#ffffff';
          ctx.font = '800 8px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('₺', wx, wy + 0.5);
        } else if (wp.kind === 'courier_hub') {
          ctx.fillStyle = '#f59e0b';
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.rect(wx - 6, wy - 6, 12, 12);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#0f172a';
          ctx.font = '900 8px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('K', wx, wy + 0.5);
        } else if (wp.kind === 'car') {
          ctx.fillStyle = '#38bdf8';
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.arc(wx, wy, 4.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }
    }

    if (hud.defnePos && !hud.defneOnBike) {
      const dx = toSX(hud.defnePos.x);
      const dy = toSY(hud.defnePos.z);
      ctx.fillStyle = '#10b981';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(dx, dy, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ecfdf5';
      ctx.font = '700 9px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`Defne${hud.defneRoutineLabel ? ` · ${hud.defneRoutineLabel}` : ''}`, dx, dy - 10);
    }

    // 11. Active Destination Pin Ring
    if (activeTarget) {
      const tx = toSX(activeTarget.x);
      const ty = toSY(activeTarget.z);
      ctx.fillStyle = 'rgba(192, 38, 211, 0.22)';
      ctx.beginPath();
      ctx.arc(tx, ty, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = activeTarget.isMission ? '#ec4899' : '#c026d3';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(tx, ty, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(tx, ty, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    // 12. Player Arrow (crisp red/white chevron)
    const ux = toSX(hud.playerPos.x);
    const uy = toSY(hud.playerPos.z);
    ctx.save();
    ctx.translate(ux, uy);
    ctx.rotate(-hud.playerPos.rotY);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
    ctx.beginPath();
    ctx.arc(0, 1, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 9.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.moveTo(0, 7.2);
    ctx.lineTo(-5.2, -4.6);
    ctx.lineTo(0, -1.8);
    ctx.lineTo(5.2, -4.6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }, [size, cam, hud.playerPos, hud.bikePos, hud.onBike, hud.worldPins, hud.defnePos, hud.defneOnBike, hud.defneRoutineLabel, pois, activeTarget, route]);

  const clampCam = (x: number, z: number, zoom: number) => ({
    x: Math.max(MAP_WORLD_BOUNDS.minX, Math.min(MAP_WORLD_BOUNDS.maxX, x)),
    z: Math.max(MAP_WORLD_BOUNDS.minZ, Math.min(MAP_WORLD_BOUNDS.maxZ, z)),
    zoom: Math.max(1.05, Math.min(4.8, zoom)),
  });

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pts = Array.from(pointersRef.current.values());
    if (pts.length === 2) {
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      gestureRef.current = {
        startX: e.clientX,
        startY: e.clientY,
        startCamX: camRef.current.x,
        startCamZ: camRef.current.z,
        moved: true,
        pinched: true,
        pinchDist: Math.max(10, dist),
        pinchZoom: camRef.current.zoom,
      };
    } else {
      gestureRef.current = {
        startX: e.clientX,
        startY: e.clientY,
        startCamX: camRef.current.x,
        startCamZ: camRef.current.z,
        moved: false,
        pinched: false,
        pinchDist: 0,
        pinchZoom: camRef.current.zoom,
      };
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!pointersRef.current.has(e.pointerId) || !gestureRef.current) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pts = Array.from(pointersRef.current.values());

    if (pts.length >= 2) {
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const scale = dist / Math.max(10, gestureRef.current.pinchDist);
      gestureRef.current.pinched = true;
      gestureRef.current.moved = true;
      setCam((prev) => clampCam(prev.x, prev.z, gestureRef.current!.pinchZoom * scale));
      return;
    }

    const dx = e.clientX - gestureRef.current.startX;
    const dy = e.clientY - gestureRef.current.startY;
    if (Math.hypot(dx, dy) > 7) gestureRef.current.moved = true;
    const z = camRef.current.zoom;
    setCam(clampCam(gestureRef.current.startCamX - dx / z, gestureRef.current.startCamZ - dy / z, z));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const g = gestureRef.current;
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size === 0 && g && !g.moved && !g.pinched) {
      // Single tap places a custom GPS waypoint at the tapped world coordinate
      const rect = e.currentTarget.getBoundingClientRect();
      const lx = e.clientX - rect.left;
      const ly = e.clientY - rect.top;
      const wx = camRef.current.x + (lx - rect.width * 0.5) / camRef.current.zoom;
      const wz = camRef.current.z + (ly - rect.height * 0.5) / camRef.current.zoom;
      const clampedX = Math.max(-330, Math.min(330, wx));
      const clampedZ = Math.max(-330, Math.min(180, wz));

      // Snap to nearby POI if tapped close to one
      const nearPoi = pois.find((p) => Math.hypot(p.x - clampedX, p.z - clampedZ) < 11);
      if (nearPoi) {
        onSetWaypoint({
          id: nearPoi.id,
          x: nearPoi.x,
          z: nearPoi.z,
          label: nearPoi.name,
          kind: 'poi',
        });
      } else {
        onSetWaypoint({
          id: `custom_${Date.now()}`,
          x: clampedX,
          z: clampedZ,
          label: 'Harita Hedefi',
          kind: 'custom',
        });
      }
    }
    if (pointersRef.current.size === 0) gestureRef.current = null;
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.18 : 0.85;
    setCam((prev) => clampCam(prev.x, prev.z, prev.zoom * factor));
  };

  const focusPoi = (p: CityPoi) => {
    setCam((prev) => clampCam(p.x, p.z, Math.max(prev.zoom, 2.2)));
    onSetWaypoint({
      id: p.id,
      x: p.x,
      z: p.z,
      label: p.name,
      kind: 'poi',
    });
  };

  const summonCost = SUMMON_PRICE;
  const canSummon = !hud.onBike && hud.money >= summonCost;

  return (
    <div className="fixed inset-0 z-40 flex flex-col sm:flex-row bg-slate-950/92">
      {/* Interactive Full Map Canvas */}
      <div ref={containerRef} className="relative flex-1 min-h-[54vh] sm:min-h-0 overflow-hidden bg-[#d8dfd4]">
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onLostPointerCapture={handlePointerUp}
          onWheel={handleWheel}
          className="h-full w-full touch-none cursor-grab active:cursor-grabbing block"
        />

        {/* Top-left North Compass Badge */}
        <div className="pointer-events-none absolute top-3 left-3 flex h-9 w-9 items-center justify-center rounded-full border border-white/25 bg-slate-950/88 text-xs font-extrabold text-white shadow-lg">
          <Compass className="h-3.5 w-3.5 mr-0.5 text-amber-400 hidden" />
          K
        </div>

        {/* Bottom-left subtle helper pill */}
        <div className="pointer-events-none absolute bottom-3 left-3 rounded-lg border border-white/15 bg-slate-950/78 px-2.5 py-1 text-[10px] sm:text-xs font-medium text-slate-100 shadow">
          Dokun: hedef koy · sürükle · iki parmakla büyüt
        </div>

        {/* Zoom & Center controls */}
        <div className="absolute bottom-3 right-3 flex flex-col gap-1.5">
          <button
            type="button"
            aria-label="Yakınlaştır"
            onClick={() => setCam((p) => clampCam(p.x, p.z, p.zoom * 1.25))}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/20 bg-slate-950/88 text-lg font-bold text-white shadow hover:bg-slate-800"
          >
            <Plus className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label="Uzaklaştır"
            onClick={() => setCam((p) => clampCam(p.x, p.z, p.zoom * 0.8))}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/20 bg-slate-950/88 text-lg font-bold text-white shadow hover:bg-slate-800"
          >
            <Minus className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label="Konumuma Dön"
            onClick={() => setCam(clampCam(hud.playerPos.x, hud.playerPos.z, Math.max(cam.zoom, 2.25)))}
            className="flex h-9 px-2.5 items-center justify-center rounded-xl border border-white/25 bg-slate-950/92 text-[11px] font-extrabold text-amber-300 shadow hover:bg-slate-800"
          >
            BEN
          </button>
        </div>
      </div>

      {/* Right Sidebar: Şehir Haritası, Active Route & POI Legend */}
      <aside className="flex w-full sm:w-[270px] md:w-[290px] max-h-[46vh] sm:max-h-none flex-col border-t sm:border-t-0 sm:border-l border-white/12 bg-slate-950/98 text-slate-100">
        <div className="flex items-center justify-between px-4 pt-3 pb-2 border-b border-white/10 shrink-0">
          <h2 className="font-display text-lg sm:text-xl font-bold tracking-wide text-white">
            ŞEHİR HARİTASI
          </h2>
          <button
            type="button"
            aria-label="Haritayı Kapat"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/12 bg-slate-900 text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Active Route Card */}
        <div className="px-3.5 pt-2.5 pb-2 shrink-0">
          {activeTarget && route ? (
            <div className="rounded-xl border border-fuchsia-500/40 bg-fuchsia-950/35 px-3 py-2 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-fuchsia-200 truncate">
                    <Flag className="h-3.5 w-3.5 text-fuchsia-400 shrink-0" />
                    <span className="truncate">{activeTarget.label}</span>
                  </div>
                  <p className="mt-0.5 text-[11px] font-mono-num text-fuchsia-300/90">
                    {route.totalDistanceM} m yol · {route.nextTurn.instruction}
                  </p>
                </div>
                {!activeTarget.isMission && (
                  <button
                    type="button"
                    onClick={() => onSetWaypoint(null)}
                    className="shrink-0 rounded-md border border-white/15 bg-slate-900/80 px-1.5 py-0.5 text-[10px] font-semibold text-slate-300 hover:text-white"
                  >
                    Sil
                  </button>
                )}
              </div>
              {onFastTravel && !activeTarget.isMission && (
                <button
                  type="button"
                  onClick={() => {
                    onFastTravel(activeTarget.x, activeTarget.z, activeTarget.label);
                    onClose();
                  }}
                  className="w-full rounded-lg bg-fuchsia-500/85 hover:bg-fuchsia-400 py-1.5 text-[11px] font-extrabold text-slate-950 transition-colors"
                >
                  Hızlı Git
                </button>
              )}
            </div>
          ) : (
            <div className="rounded-xl border border-white/10 bg-slate-900/70 px-3 py-2 text-[11px] text-slate-300">
              Rota çizmek için haritaya dokun veya aşağıdan bir nokta seç.
            </div>
          )}
        </div>

        {/* Scrollable Interactive POI Legend */}
        <div className="flex-1 overflow-y-auto px-3 pb-2 space-y-1">
          {pois.map((p) => {
            const Icon = poiIcon(p.category);
            const selected = customWaypoint?.id === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => focusPoi(p)}
                className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left transition-colors ${
                  selected
                    ? 'bg-fuchsia-500/20 border border-fuchsia-400/50'
                    : 'border border-transparent hover:bg-white/5'
                }`}
              >
                <span
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-white shadow-sm"
                  style={{ backgroundColor: p.color }}
                >
                  <Icon className="h-3.5 w-3.5" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-slate-100 truncate">{p.name}</div>
                  {p.subtitle && (
                    <div className="text-[10px] text-slate-400 truncate">{p.subtitle}</div>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Bottom Actions: Summon Motor + Close */}
        <div className="p-3 border-t border-white/10 space-y-2 shrink-0">
          {!hud.onBike && (
            <button
              type="button"
              disabled={!canSummon}
              onClick={() => {
                onSummonBike();
              }}
              className={`flex w-full min-h-[38px] items-center justify-center gap-2 rounded-xl font-bold text-xs shadow transition-colors ${
                canSummon
                  ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                  : 'bg-slate-800 text-slate-500 cursor-not-allowed'
              }`}
            >
              <Bike className="h-4 w-4" />
              <span>MOTOR GETİR · {`${summonCost} ₺`}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[40px] rounded-xl border border-white/15 bg-slate-800 font-bold text-xs tracking-wide text-white hover:bg-slate-700"
          >
            KAPAT
          </button>
        </div>
      </aside>
    </div>
  );
};
