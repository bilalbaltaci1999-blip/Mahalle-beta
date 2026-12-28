import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Droplets,
  Gauge,
  RotateCw,
  Shield,
  Wrench,
  Zap,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { DEFAULT_BIKE_MODS, MOTORCYCLES } from '../game/config';
import { GarageStageBounds } from '../game/garageShowroom';
import { BikeMods, GarageCameraPreset, SaveData } from '../game/types';
import {
  BikeSilhouetteSvg,
  WorkshopSkylineBg,
  WorkshopTopBar,
} from './garageVisuals';

interface GarageModalProps {
  saveData: SaveData;
  onClose: () => void;
  onOpenModify: () => void;
  onStartPreview: (bikeId: string, mods: BikeMods) => void;
  onUpdatePreview: (bikeId: string, mods: BikeMods) => void;
  onSelectBike: (bikeId: string) => void;
  onBuyBike: (bikeId: string, price: number) => boolean;
  onOrbitGarage: (dx: number, dy: number) => void;
  onZoomGarage: (delta: number) => void;
  onSetGaragePreset: (preset: GarageCameraPreset) => void;
  onToggleGarageAutoRotate: () => boolean;
  onSetGarageStageBounds: (bounds: GarageStageBounds) => void;
}

export const GarageModal: React.FC<GarageModalProps> = ({
  saveData,
  onClose,
  onOpenModify,
  onStartPreview,
  onUpdatePreview,
  onSelectBike,
  onBuyBike,
  onOrbitGarage,
  onZoomGarage,
  onSetGaragePreset,
  onToggleGarageAutoRotate,
  onSetGarageStageBounds,
}) => {
  const [selectedBikeId, setSelectedBikeId] = useState<string>(saveData.activeBikeId);
  const [autoRotate, setAutoRotate] = useState(false);
  const [msg, setMsg] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ id: number; lastX: number; lastY: number } | null>(null);

  const selectedSpec =
    MOTORCYCLES.find((b) => b.id === selectedBikeId) ?? MOTORCYCLES[0];
  const selectedOwned = saveData.ownedBikeIds.includes(selectedSpec.id);
  const isActive = saveData.activeBikeId === selectedSpec.id;
  const effectivePrice = selectedSpec.price;

  const selectedMods = useMemo(
    () => saveData.bikeModsById[selectedSpec.id] ?? DEFAULT_BIKE_MODS(selectedSpec.defaultColor),
    [saveData.bikeModsById, selectedSpec.id, selectedSpec.defaultColor]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  // Start showroom once on mount
  useEffect(() => {
    onStartPreview(selectedSpec.id, selectedMods);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update live 3D preview when browsing another bike
  useEffect(() => {
    onUpdatePreview(selectedSpec.id, selectedMods);
  }, [selectedSpec.id, selectedMods, onUpdatePreview]);

  // Keep hero bike framed inside the unobstructed right-side 3D viewport window
  useEffect(() => {
    const syncBounds = () => {
      const el = stageRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const vw = Math.max(1, window.visualViewport?.width || window.innerWidth);
      const vh = Math.max(1, window.visualViewport?.height || window.innerHeight);
      if (r.width < 20 || r.height < 20) return;
      onSetGarageStageBounds({
        centerXRatio: (r.left + r.width * 0.5) / vw,
        centerYRatio: (r.top + r.height * 0.5) / vh,
        widthRatio: r.width / vw,
        heightRatio: r.height / vh,
      });
    };
    syncBounds();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncBounds) : null;
    if (ro && stageRef.current) ro.observe(stageRef.current);
    window.addEventListener('resize', syncBounds);
    window.addEventListener('orientationchange', syncBounds);
    window.visualViewport?.addEventListener('resize', syncBounds);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', syncBounds);
      window.removeEventListener('orientationchange', syncBounds);
      window.visualViewport?.removeEventListener('resize', syncBounds);
    };
  }, [onSetGarageStageBounds]);

  const handlePrimaryAction = () => {
    if (selectedOwned) {
      onSelectBike(selectedSpec.id);
      setMsg({ text: `${selectedSpec.name} seçildi ve aktif yapıldı!`, tone: 'ok' });
      return;
    }
    const ok = onBuyBike(selectedSpec.id, effectivePrice);
    if (ok) {
      setMsg({
        text: `${selectedSpec.name} satın alındı ve garajına eklendi!`,
        tone: 'ok',
      });
    } else {
      setMsg({ text: 'Yetersiz bakiye! Görevlerden para kazanabilirsin.', tone: 'err' });
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    dragRef.current = { id: e.pointerId, lastX: e.clientX, lastY: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current || dragRef.current.id !== e.pointerId) return;
    const dx = e.clientX - dragRef.current.lastX;
    const dy = e.clientY - dragRef.current.lastY;
    dragRef.current.lastX = e.clientX;
    dragRef.current.lastY = e.clientY;
    onOrbitGarage(dx, dy);
  };
  const releasePointer = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.id === e.pointerId) {
      dragRef.current = null;
      if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
        try {
          e.currentTarget.releasePointerCapture(e.pointerId);
        } catch {
          // ignore
        }
      }
    }
  };

  const effStats = useMemo(() => {
    const mods = selectedOwned ? saveData.bikeModsById[selectedSpec.id] : undefined;
    const engLv = mods?.engineLevel ?? 0;
    const brkLv = mods?.brakeLevel ?? 0;
    const tireLv = mods?.tireLevel ?? 0;
    const suspLv = mods?.suspensionLevel ?? 0;
    const spLv = mods?.specialModLevel ?? 0;
    const sp = selectedSpec.specialMod;
    const exPct =
      mods?.exhaustType === 'pro_race'
        ? 12
        : mods?.exhaustType === 'sc_shorty'
        ? 9
        : mods?.exhaustType === 'carbon_gp'
        ? 8
        : mods?.exhaustType === 'titanium'
        ? 6
        : mods?.exhaustType === 'dual'
        ? 4
        : 0;
    const effMult = (1 + engLv * 0.08) * (1 + Math.min(0.12, exPct / 160));
    return {
      speed: Math.round(selectedSpec.maxSpeedKmh * effMult + (sp?.speedBonusKmh ?? 0) * spLv),
      accel: Number((selectedSpec.acceleration * effMult + (sp?.accelBonus ?? 0) * spLv).toFixed(1)),
      brake: Math.round((selectedSpec.braking + (sp?.brakeBonus ?? 0) * spLv) * (1 + brkLv * 0.14)),
      grip: Math.round(
        (selectedSpec.grip + (sp?.gripBonus ?? 0) * spLv) * (1 + tireLv * 0.1 + suspLv * 0.03) * 100
      ),
    };
  }, [selectedOwned, selectedSpec, saveData.bikeModsById]);

  const renderStatRow = (
    icon: React.ReactNode,
    label: string,
    value: number,
    max: number,
    readout?: string
  ) => (
    <div className="grid grid-cols-[16px_62px_minmax(0,1fr)_auto] items-center gap-1.5 sm:gap-2">
      <span className="flex items-center justify-center text-[#D4DEE6]">{icon}</span>
      <span className="truncate text-[11px] sm:text-xs font-extrabold text-[#DCE5EC]">
        {label}
      </span>
      <div className="h-[10px] sm:h-[11px] overflow-hidden rounded-full border border-[#344959] bg-[#13222E]">
        <div
          className="h-full rounded-full bg-[linear-gradient(90deg,#DFAB1E_0%,#F6D04A_100%)] transition-all duration-200"
          style={{ width: `${Math.min(100, Math.max(8, Math.round((value / max) * 100)))}%` }}
        />
      </div>
      <span className="min-w-[44px] text-right font-mono-num text-[10.5px] sm:text-[11px] font-bold text-[#DCE5EC] tabular-nums">
        {readout ?? ''}
      </span>
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-30 flex h-[100dvh] max-h-[100dvh] flex-col overflow-hidden pointer-events-none safe-top safe-bottom safe-left safe-right"
      role="dialog"
      aria-modal="true"
      aria-label="Garaj"
    >
      {/* Top Riveted Banner + Back Arrow + Money Plaque */}
      <WorkshopTopBar
        title="GARAJ"
        money={saveData.money}
        onBack={onClose}
        secondaryAction={{
          label: 'Modifiye',
          icon: <Wrench className="h-3.5 w-3.5 text-[#F2BE36]" />,
          onClick: () => {
            if (!selectedOwned) {
              setMsg({ text: 'Modifiye için önce bu motosikleti satın almalısın.', tone: 'err' });
              return;
            }
            if (!isActive) onSelectBike(selectedSpec.id);
            onOpenModify();
          },
        }}
      />

      {/* Main 2-Column Workspace — solid dark frame around left & bottom, transparent right preview window over live 3D showroom */}
      <div className="flex min-h-0 flex-1 overflow-hidden flex-col min-[820px]:flex-row">
        {/* LEFT COLUMN: Solid dark skyline panel holding the bike grid */}
        <div className="order-2 pointer-events-auto relative flex min-h-0 flex-1 flex-col bg-[#0B1B26] p-2 sm:p-3 sm:pr-2 min-[820px]:order-1">
          <WorkshopSkylineBg />

          <div className="relative z-10 flex min-h-0 flex-1 flex-col rounded-[14px] border border-[#2C4252] bg-[#0D1A24]/95 p-2 sm:p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
            {msg && (
              <div
                className={`mb-2 shrink-0 rounded-[9px] border px-3 py-1.5 text-xs font-bold ${
                  msg.tone === 'ok'
                    ? 'border-[#2B6E4A] bg-[#133223] text-[#8CE3B4]'
                    : 'border-[#7D2B24] bg-[#361513] text-[#F5A8A1]'
                }`}
              >
                {msg.text}
              </div>
            )}

            <div className="min-h-0 flex-1 overflow-y-auto touch-pan-y pr-0.5">
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 sm:gap-2.5">
                {MOTORCYCLES.map((bike) => {
                  const owned = saveData.ownedBikeIds.includes(bike.id);
                  const active = saveData.activeBikeId === bike.id;
                  const selected = bike.id === selectedSpec.id;
                  const bMods = saveData.bikeModsById[bike.id];
                  const bikePaint = bMods?.paintColor ?? bike.defaultColor;
                  const bikeRim = bMods?.rimColor ?? '#cbd5e1';
                  const bikeSeat = bMods?.seatColor ?? '#1f2937';

                  return (
                    <button
                      key={bike.id}
                      type="button"
                      onClick={() => {
                        setSelectedBikeId(bike.id);
                        setMsg(null);
                      }}
                      className={`group relative flex flex-col items-center rounded-[12px] p-2 text-center transition-all active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EAB83A] ${
                        selected
                          ? 'border-[2px] border-[#EAB83A] bg-[#142533] shadow-[0_0_0_1px_rgba(234,184,58,0.28)]'
                          : 'border border-[#2C3F4E] bg-[#101C26] hover:border-[#4B667B] hover:bg-[#142330]'
                      }`}
                    >
                      {/* Upper Bike Art Box with Diagonal Teal Brush Streaks */}
                      <div className="relative flex h-[78px] sm:h-[90px] lg:h-[100px] w-full items-center justify-center overflow-hidden rounded-[8px] bg-[#0B141B] px-1.5 py-1">
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 opacity-50"
                          style={{
                            backgroundImage:
                              'linear-gradient(125deg, transparent 22%, rgba(20,160,152,0.28) 28%, transparent 34%, transparent 50%, rgba(20,160,152,0.22) 56%, transparent 62%)',
                          }}
                        />
                        <BikeSilhouetteSvg
                          bikeClass={bike.bikeClass}
                          paintColor={bikePaint}
                          rimColor={bikeRim}
                          seatColor={bikeSeat}
                        />
                        <span className="pointer-events-none absolute top-1 right-1.5 font-mono-num text-[9px] font-bold text-[#8AA0B0]">
                          {bike.displacementLabel}
                        </span>
                      </div>

                      {/* Bike Name */}
                      <div className="mt-1.5 w-full truncate font-display text-[13px] sm:text-sm font-extrabold uppercase tracking-wide text-[#F3EEE3]">
                        {bike.name}
                      </div>

                      {/* Price / Ownership Status */}
                      <div className="mt-0.5 font-display text-[12px] sm:text-[13px] font-extrabold uppercase tracking-wide tabular-nums">
                        {active ? (
                          <span className="text-[#34D399]">KULLANIMDA</span>
                        ) : owned ? (
                          <span className="text-[#7DD3FC]">SENİN</span>
                        ) : (
                          <span className="text-[#F2C13A]">
                            {bike.price.toLocaleString('tr-TR')} ₺
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-2 flex shrink-0 items-center justify-between border-t border-[#1E3342] pt-1.5 text-[10.5px] font-bold text-[#7F95A5]">
              <span>
                {saveData.ownedBikeIds.length}/{MOTORCYCLES.length} araç garajında
              </span>
              <span className="hidden sm:inline">Sağdaki modele dokunup 360° çevirebilirsin</span>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: Framed Showcase Card — top window is LIVE transparent 3D WebGL stage, bottom is solid dark spec card */}
        <div className="order-1 relative flex h-[42dvh] min-h-[240px] max-h-[340px] w-full shrink-0 flex-col pointer-events-none min-[820px]:order-2 min-[820px]:h-auto min-[820px]:max-h-none min-[820px]:min-h-0 min-[820px]:w-[264px] min-[1024px]:w-[328px] min-[1280px]:w-[356px] min-[820px]:shrink-0">
          {/* Thin solid dark framing strips around the right column outer edges */}
          <div className="hidden sm:block pointer-events-none absolute inset-y-0 right-0 w-3 bg-[#0B1B26] z-10" />
          <div className="hidden sm:block pointer-events-none absolute inset-x-0 top-0 h-3 bg-[#0B1B26] z-10" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-2 sm:h-3 bg-[#0B1B26] z-10" />

          <div className="flex min-h-0 flex-1 flex-col sm:pt-3 sm:pr-3 sm:pb-3">
            {/* LIVE 3D SHOWROOM WINDOW (Transparent directly over Three.js canvas!) */}
            <div
              ref={stageRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={releasePointer}
              onPointerCancel={releasePointer}
              onLostPointerCapture={() => {
                dragRef.current = null;
              }}
              className="pointer-events-auto relative h-[22dvh] min-h-[120px] max-h-[190px] shrink-0 min-[820px]:h-auto min-[820px]:max-h-none min-[820px]:flex-1 min-[820px]:min-h-[140px] touch-none select-none cursor-grab active:cursor-grabbing rounded-t-[14px] border-x border-t border-[#2C4252] bg-transparent shadow-[inset_0_0_26px_rgba(8,18,26,0.68)] overflow-hidden"
            >
              {/* Subtle corner preset controls floating cleanly inside preview frame */}
              <div
                className="pointer-events-auto absolute top-1.5 left-1.5 flex items-center gap-0.5 rounded-[7px] bg-[#0B1B26]/82 p-0.5 border border-[#2A3F4E]"
                onPointerDown={(e) => e.stopPropagation()}
              >
                {(
                  [
                    { id: 'three_quarter', label: '3/4' },
                    { id: 'front', label: 'Ön' },
                    { id: 'side', label: 'Yan' },
                    { id: 'rear', label: 'Arka' },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onSetGaragePreset(p.id)}
                    className="rounded-[5px] px-1.5 py-0.5 text-[10px] font-bold text-[#CBD7E0] hover:bg-[#1B3447] hover:text-white"
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <div
                className="pointer-events-auto absolute top-1.5 right-1.5 flex items-center gap-0.5 rounded-[7px] bg-[#0B1B26]/82 p-0.5 border border-[#2A3F4E]"
                onPointerDown={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  aria-label="Oto döndür"
                  onClick={() => setAutoRotate(onToggleGarageAutoRotate())}
                  className={`flex h-6 w-6 items-center justify-center rounded-[5px] ${
                    autoRotate ? 'bg-[#EAB83A] text-[#141008]' : 'text-[#CBD7E0] hover:bg-[#1B3447]'
                  }`}
                >
                  <RotateCw className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="Yakınlaştır"
                  onClick={() => onZoomGarage(-0.35)}
                  className="flex h-6 w-6 items-center justify-center rounded-[5px] text-[#CBD7E0] hover:bg-[#1B3447]"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="Uzaklaştır"
                  onClick={() => onZoomGarage(0.35)}
                  className="flex h-6 w-6 items-center justify-center rounded-[5px] text-[#CBD7E0] hover:bg-[#1B3447]"
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* BOTTOM SOLID SPEC & ACTION PANEL (Matches Screenshot 1 right panel) */}
            <div className="pointer-events-auto min-h-0 flex-1 overflow-y-auto overscroll-contain shrink-0 sm:rounded-b-[14px] border-x border-b border-t border-[#2C4252] bg-[#0C1922] px-3 sm:px-3.5 py-1.5 sm:py-3 space-y-1.5 min-[820px]:flex-none min-[820px]:overflow-visible">
              <div className="text-center">
                <h2 className="truncate font-display text-lg sm:text-xl lg:text-2xl font-extrabold uppercase tracking-wide text-[#F3EEE3] leading-tight">
                  {selectedSpec.name}
                </h2>
                <p className="truncate text-[11px] italic text-[#93A8B7]">
                  {selectedSpec.subtitle}
                </p>
              </div>

              <div className="hidden min-[820px]:block space-y-1.5">
                {renderStatRow(
                  <Gauge className="h-3.5 w-3.5" />,
                  'Hız',
                  effStats.speed,
                  195,
                  `${effStats.speed} km/sa`
                )}
                {renderStatRow(<Zap className="h-3.5 w-3.5" />, 'İvme', effStats.accel, 32, `${effStats.accel}`)}
                {renderStatRow(<Shield className="h-3.5 w-3.5" />, 'Fren', effStats.brake, 62, `${effStats.brake}`)}
                {renderStatRow(
                  <Droplets className="h-3.5 w-3.5" />,
                  'Yol tutuş',
                  effStats.grip,
                  185,
                  `${effStats.grip}`
                )}
              </div>

              <div className="flex items-center gap-1.5 pt-0.5">
                <button
                  type="button"
                  disabled={isActive || (!selectedOwned && saveData.money < effectivePrice)}
                  onClick={handlePrimaryAction}
                  className={`flex flex-1 min-h-[40px] sm:min-h-[44px] items-center justify-center gap-1.5 rounded-[10px] border-[2px] px-3 font-display text-base sm:text-lg font-extrabold uppercase tracking-wider transition-transform active:translate-y-[1px] whitespace-nowrap ${
                    isActive
                      ? 'border-[#384D5C] bg-[#16232D] text-[#E6E0D3] cursor-default'
                      : selectedOwned || saveData.money >= effectivePrice
                      ? 'border-[#5E4108] bg-[linear-gradient(180deg,#F5BE2E_0%,#C88E12_100%)] text-[#1A1306] shadow-[0_2px_0_#473105] hover:bg-[linear-gradient(180deg,#F8C946_0%,#D49818_100%)]'
                      : 'border-[#4D302D] bg-[#211A1B] text-[#B8908C] cursor-not-allowed'
                  }`}
                >
                  {isActive && <CheckCircle2 className="h-4 w-4 sm:h-5 sm:w-5 text-[#F3EEE3]" />}
                  <span>
                    {isActive
                      ? 'KULLANIMDA'
                      : selectedOwned
                      ? 'BU MOTORU SEÇ'
                      : `${effectivePrice.toLocaleString('tr-TR')} ₺ · AL`}
                  </span>
                </button>

                <button
                  type="button"
                  aria-label="Modifiye et"
                  onClick={() => {
                    if (!selectedOwned) {
                      setMsg({ text: 'Modifiye için önce bu motosikleti satın almalısın.', tone: 'err' });
                      return;
                    }
                    if (!isActive) onSelectBike(selectedSpec.id);
                    onOpenModify();
                  }}
                  className="flex min-h-[40px] sm:min-h-[44px] shrink-0 items-center justify-center gap-1 rounded-[10px] border-[2px] border-[#334B5D] bg-[#142634] px-2.5 sm:px-3 font-display text-sm sm:text-base font-extrabold uppercase tracking-wide text-[#F2C13A] hover:bg-[#1B3345]"
                >
                  <Wrench className="h-4 w-4" />
                  <span className="inline text-[10px] sm:text-xs">Modifiye</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
