import React from 'react';
import { Clock, MapPin, Navigation, User, X } from 'lucide-react';
import { MotoTaxiOffer } from '../game/types';

interface MotoTaxiModalProps {
  offer: MotoTaxiOffer;
  onAccept: (offer: MotoTaxiOffer) => void;
  onDecline: () => void;
}

export const MotoTaxiModal: React.FC<MotoTaxiModalProps> = ({
  offer,
  onAccept,
  onDecline,
}) => {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/75 p-4">
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-amber-500/40 bg-slate-900 text-slate-100 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 bg-amber-500/15 px-5 py-3.5">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
              Şoför Ahmet • Taksi Durağı
            </div>
            <h2 className="text-lg font-extrabold text-white">Motorlu Taksicilik Teklifi</h2>
          </div>
          <button
            type="button"
            onClick={onDecline}
            aria-label="Kapat"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-slate-950/60 text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-slate-950/65 p-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-amber-500/20 text-amber-300">
              <User className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="text-xs text-slate-400">Müşteri</div>
              <div className="truncate text-base font-bold text-white">{offer.customerName}</div>
            </div>
            <div className="ml-auto text-right">
              <div className="text-xs text-slate-400">Ücret</div>
              <div className="tabular-nums text-xl font-black text-emerald-400">
                {offer.fare} TL
              </div>
            </div>
          </div>

          <div className="space-y-2.5 rounded-xl border border-white/10 bg-slate-950/55 p-3.5 text-sm">
            <div className="flex items-start gap-2.5">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <div>
                <div className="text-[11px] uppercase tracking-wide text-slate-400">Alış Noktası</div>
                <div className="font-semibold text-white">{offer.pickupLabel}</div>
              </div>
            </div>
            <div className="ml-2 h-3 w-px bg-slate-700" />
            <div className="flex items-start gap-2.5">
              <Navigation className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              <div>
                <div className="text-[11px] uppercase tracking-wide text-slate-400">Varış Noktası</div>
                <div className="font-semibold text-white">{offer.destLabel}</div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-slate-950/50 px-3 py-2.5">
              <Navigation className="h-4 w-4 text-sky-400" />
              <div>
                <div className="text-slate-400">Mesafe</div>
                <div className="tabular-nums font-bold text-white">{offer.distanceM} m</div>
              </div>
            </div>
            <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-slate-950/50 px-3 py-2.5">
              <Clock className="h-4 w-4 text-amber-400" />
              <div>
                <div className="text-slate-400">Tahmini Süre</div>
                <div className="tabular-nums font-bold text-white">~{offer.etaSec} sn</div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              onClick={onDecline}
              className="min-h-[46px] rounded-xl border border-white/15 bg-slate-800 text-sm font-bold text-slate-200 hover:bg-slate-700 active:scale-[0.99] transition cursor-pointer"
            >
              Reddet
            </button>
            <button
              type="button"
              onClick={() => onAccept(offer)}
              className="min-h-[46px] rounded-xl bg-amber-500 text-sm font-extrabold text-slate-950 hover:bg-amber-400 active:scale-[0.99] transition cursor-pointer"
            >
              Kabul Et
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
