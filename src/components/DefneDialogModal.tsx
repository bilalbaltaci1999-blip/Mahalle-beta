import React, { useState } from 'react';
import { Bike, CalendarHeart, Heart, MessageCircle, Phone, X } from 'lucide-react';
import { DEFNE_PROFILE } from '../game/config';
import { DefneMemoryState } from '../game/types';

interface DefneDialogModalProps {
  defne: DefneMemoryState;
  defneOnBike: boolean;
  onChoice: (choiceId: string, replyText: string, scoreGain: number, mood: DefneMemoryState['mood']) => void;
  onInviteDate: (spotId: string) => void;
  onToggleRide: () => void;
  onAskNumber: () => void;
  onClose: () => void;
}

export const DefneDialogModal: React.FC<DefneDialogModalProps> = ({
  defne,
  defneOnBike,
  onChoice,
  onInviteDate,
  onToggleRide,
  onAskNumber,
  onClose,
}) => {
  const [reply, setReply] = useState<string>(() => {
    const lastSpot = defne.activeDateSpotId
      ? DEFNE_PROFILE.dateSpots.find((s) => s.id === defne.activeDateSpotId)?.label
      : null;
    if (!defne.met) {
      return 'Merhaba, bu mahallede yeni sayılmam ama motorunun sesini buralarda hep duyuyorum. Ben Defne, köşedeki küçük sahaf ve çiçekçinin sahibiyim.';
    }
    if (defne.stage === 'sevgili') {
      return lastSpot
        ? `Geldiğine çok sevindim Cemil! ${lastSpot} buluşmamız hâlâ aklımda. Bugün nereye gidelim?`
        : 'Geldiğine çok sevindim Cemil. Bugün bütün gürültüden uzaklaşıp biraz nefes alalım mı?';
    }
    if (defne.stage === 'bulusma' || defne.stage === 'ozel_sohbet') {
      return lastSpot
        ? `Seni görünce günümün havası değişiyor. Geçen seferki ${lastSpot} çok güzeldi.`
        : 'Seni görünce günümün havası değişiyor. Nasıl geçti buralarda?';
    }
    if (defne.ridesCompleted > 0) {
      return 'Selam Cemil! Geçen motor turumuz çok keyifliydi, bugün işler nasıl?';
    }
    return 'Selam Cemil! Tekrar uğradığına sevindim, bugün işler nasıl?';
  });

  const stageLabel = DEFNE_PROFILE.stageLabels[defne.stage];
  const moodLabel = DEFNE_PROFILE.moodLabels[defne.mood];

  const handlePick = (
    choiceId: string,
    defneReply: string,
    scoreGain: number,
    mood: DefneMemoryState['mood']
  ) => {
    setReply(defneReply);
    onChoice(choiceId, defneReply, scoreGain, mood);
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/75 p-4">
      <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-emerald-500/40 bg-slate-900 text-slate-100 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 bg-emerald-500/15 px-5 py-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-full border border-emerald-400/50 bg-emerald-700 text-lg font-black text-amber-100">
              D
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-extrabold text-white">{DEFNE_PROFILE.name}</h2>
                <span className="rounded-md bg-emerald-500/20 px-2 py-0.5 text-[11px] font-bold text-emerald-300">
                  {stageLabel}
                </span>
              </div>
              <div className="text-xs text-slate-300">
                {DEFNE_PROFILE.role} • Ruh Hali: {moodLabel}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-slate-950/60 text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          {/* Relationship Meter */}
          <div className="rounded-xl border border-white/10 bg-slate-950/60 p-3">
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 font-semibold text-emerald-300">
                <Heart className="h-3.5 w-3.5 fill-emerald-400/30" /> Yakınlık & İlişki
              </span>
              <span className="tabular-nums font-bold text-white">{defne.score} / 100</span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full rounded-full bg-emerald-400 transition-all duration-300"
                style={{ width: `${Math.min(100, Math.max(0, defne.score))}%` }}
              />
            </div>
          </div>

          {/* Speech Bubble */}
          <div className="rounded-xl border border-emerald-500/25 bg-slate-950/75 p-4 text-sm leading-relaxed text-slate-100">
            “{reply}”
          </div>

          {/* Dialogue Choices */}
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              <MessageCircle className="h-3.5 w-3.5" /> Ne demek istersin?
            </div>
            <button
              type="button"
              onClick={() =>
                handlePick(
                  'warm_intro',
                  defne.met
                    ? 'Senin böyle içten konuşman hep iyi geliyor. Mahallede senin gibi insanlar az kaldı.'
                    : 'Çok naziksin Cemil. Çiçeklerin yanında taze çayım da var, istediğin zaman uğrayabilirsin.',
                  8,
                  'mutlu'
                )
              }
              className="w-full min-h-[44px] rounded-xl border border-white/12 bg-slate-800/85 px-3.5 py-2.5 text-left text-sm font-medium text-white hover:border-emerald-400/60 hover:bg-slate-800 transition cursor-pointer"
            >
              {defne.met
                ? '“Seninle konuşmak günümü güzelleştiriyor.”'
                : '“Memnun oldum Defne, dükkânın bu sokağa çok yakışmış.”'}
            </button>
            <button
              type="button"
              onClick={() =>
                handlePick(
                  'book_flower',
                  'Ah, kitaplara ilgin olmasına şaşırdım ama çok sevindim! Bir dahaki sefere sana özel bir roman ayıracağım.',
                  10,
                  'merakli'
                )
              }
              className="w-full min-h-[44px] rounded-xl border border-white/12 bg-slate-800/85 px-3.5 py-2.5 text-left text-sm font-medium text-white hover:border-emerald-400/60 hover:bg-slate-800 transition cursor-pointer"
            >
              “Bugün hangi kitapları ve çiçekleri önerirsin?”
            </button>
            <button
              type="button"
              onClick={() =>
                handlePick(
                  'compliment',
                  defne.score >= 45
                    ? 'Bunu duymak... gerçekten çok güzel hissettirdi. Yanında kendimi huzurlu hissediyorum.'
                    : 'Teşekkür ederim Cemil, biraz utandırdın beni ama çok hoşuma gitti.',
                  defne.score >= 30 ? 12 : 7,
                  defne.score >= 45 ? 'romantik' : 'mutlu'
                )
              }
              className="w-full min-h-[44px] rounded-xl border border-white/12 bg-slate-800/85 px-3.5 py-2.5 text-left text-sm font-medium text-white hover:border-emerald-400/60 hover:bg-slate-800 transition cursor-pointer"
            >
              “Zümrüt palton ve gülümsemen bütün sokağı aydınlatmış.”
            </button>
          </div>

          {/* Unlock Phone Number */}
          {!defne.hasPhoneNumber && (
            <button
              type="button"
              onClick={onAskNumber}
              disabled={defne.score < 22}
              className={`flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl text-sm font-bold transition ${
                defne.score >= 22
                  ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400 cursor-pointer'
                  : 'border border-white/10 bg-slate-800/60 text-slate-400 cursor-not-allowed'
              }`}
            >
              <Phone className="h-4 w-4" />
              {defne.score >= 22
                ? 'Telefon Numarasını Al'
                : `Telefon Numarası (Yakınlık ${defne.score}/22)`}
            </button>
          )}

          {/* Bike Ride & Date Invites */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={onToggleRide}
              disabled={!defneOnBike && defne.score < 28}
              className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl border text-xs font-bold transition ${
                defneOnBike || defne.score >= 28
                  ? 'border-sky-400/50 bg-sky-500/20 text-sky-200 hover:bg-sky-500/30 cursor-pointer'
                  : 'border-white/10 bg-slate-800/50 text-slate-500 cursor-not-allowed'
              }`}
            >
              <Bike className="h-4 w-4" />
              {defneOnBike ? 'Defne’yi Motordan İndir' : defne.score >= 28 ? 'Motorla Birlikte Gez' : 'Motor Turu (28/100)'}
            </button>
            <div className="flex items-center justify-center rounded-xl border border-white/10 bg-slate-950/60 px-2 py-2 text-[11px] text-slate-300">
              <CalendarHeart className="mr-1.5 h-3.5 w-3.5 text-amber-400" />
              {defne.datesCompleted} Buluşma • {defne.ridesCompleted} Sürüş
            </div>
          </div>

          {defne.score >= 34 && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                Buluşmaya Davet Et
              </div>
              <div className="grid grid-cols-2 gap-2">
                {DEFNE_PROFILE.dateSpots.map((spot) => (
                  <button
                    key={spot.id}
                    type="button"
                    onClick={() => onInviteDate(spot.id)}
                    className="min-h-[40px] rounded-xl border border-amber-400/30 bg-amber-500/15 px-3 text-xs font-bold text-amber-200 hover:bg-amber-500/25 cursor-pointer"
                  >
                    {spot.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
