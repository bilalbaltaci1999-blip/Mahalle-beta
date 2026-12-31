import React, { useEffect, useState } from 'react';
import { Dices, Fish, Trophy, X } from 'lucide-react';
import { FISH_SPECIES } from '../game/config';

type ActivityTab = 'fishing' | 'penalty' | 'blackjack';

interface ActivitiesModalProps {
  money: number;
  weatherLabel: string;
  onClose: () => void;
  onReward: (money: number, xp: number, label: string, kind: 'fish' | 'penalty' | 'blackjack') => void;
  /** Hakkı kullanır; beklemek gerekiyorsa kalan saniyeyi döndürür. */
  onStartActivity: (kind: 'fish' | 'penalty') => number;
}

const drawCard = (): number => {
  const vals = [2, 3, 4, 5, 6, 7, 8, 9, 10, 10, 10, 10, 11];
  return vals[Math.floor(Math.random() * vals.length)];
};

const handScore = (cards: number[]): number => {
  let total = cards.reduce((a, b) => a + b, 0);
  let aces = cards.filter((c) => c === 11).length;
  while (total > 21 && aces > 0) {
    total -= 10;
    aces -= 1;
  }
  return total;
};

export const ActivitiesModal: React.FC<ActivitiesModalProps> = ({
  money,
  weatherLabel,
  onClose,
  onReward,
  onStartActivity,
}) => {
  const [tab, setTab] = useState<ActivityTab>('fishing');

  // Fishing state
  const [fishPhase, setFishPhase] = useState<'idle' | 'waiting' | 'bite'>('idle');
  const [fishMsg, setFishMsg] = useState('Oltayı atıp bekleyebilirsin.');
  const isRainy = weatherLabel.toLowerCase().includes('yağmur');

  useEffect(() => {
    if (fishPhase !== 'waiting') return;
    const waitMs = (isRainy ? 1200 : 1800) + Math.random() * 1400;
    const id = window.setTimeout(() => {
      setFishPhase('bite');
      setFishMsg('BALIK VURDU! Hemen çek!');
    }, waitMs);
    return () => window.clearTimeout(id);
  }, [fishPhase, isRainy]);

  const handleCast = () => {
    const left = onStartActivity('fish');
    if (left > 0) {
      setFishMsg(`Balıklar ürktü, ${left} sn sonra tekrar at.`);
      return;
    }
    setFishPhase('waiting');
    setFishMsg('Olta suda, şamandıra bekleniyor...');
  };

  const handleReel = () => {
    if (fishPhase !== 'bite') return;
    const roll = Math.random() * (isRainy ? 1.15 : 1.0);
    const chosen =
      roll > 0.94
        ? FISH_SPECIES[4]
        : roll > 0.78
        ? FISH_SPECIES[3]
        : roll > 0.56
        ? FISH_SPECIES[2]
        : roll > 0.3
        ? FISH_SPECIES[1]
        : FISH_SPECIES[0];
    setFishPhase('idle');
    setFishMsg(`${chosen.name} (${chosen.weightKg}) tuttun! +${chosen.value} ₺`);
    onReward(chosen.value, chosen.xp, `${chosen.name} Avı`, 'fish');
  };

  // Penalty state
  const [penMsg, setPenMsg] = useState('Köşeyi seç ve şutunu çek!');
  const [penScore, setPenScore] = useState(0);
  const handleKick = (corner: 'Sol' | 'Orta' | 'Sağ') => {
    const left = onStartActivity('penalty');
    if (left > 0) {
      setPenMsg(`Kaleci hazırlanıyor, ${left} sn bekle.`);
      return;
    }
    const corners: Array<'Sol' | 'Orta' | 'Sağ'> = ['Sol', 'Orta', 'Sağ'];
    const keeper = corners[Math.floor(Math.random() * 3)];
    if (corner === keeper) {
      setPenMsg(`Kaleci ${keeper} köşeden kurtardı!`);
      return;
    }
    const bonus = 140 + (penScore >= 2 ? 60 : 0);
    setPenScore((s) => s + 1);
    setPenMsg(`GOL! Kaleci ${keeper} yönüne atladı. +${bonus} ₺`);
    onReward(bonus, 25, 'Penaltı Golü', 'penalty');
  };

  // Blackjack 21 state
  const [bet, setBet] = useState(150);
  const [bjPlayer, setBjPlayer] = useState<number[]>([]);
  const [bjDealer, setBjDealer] = useState<number[]>([]);
  const [bjStatus, setBjStatus] = useState<'idle' | 'playing' | 'done'>('idle');
  const [bjMsg, setBjMsg] = useState('Bahsi seçip dağıt.');

  const startBj = () => {
    if (money < bet) {
      setBjMsg('Yetersiz bakiye.');
      return;
    }
    const p = [drawCard(), drawCard()];
    const d = [drawCard(), drawCard()];
    setBjPlayer(p);
    setBjDealer(d);
    setBjStatus('playing');
    setBjMsg('Kart çek veya dur.');
    onReward(-bet, 0, 'Kıraathane 21 Bahis', 'blackjack');
  };

  const bjHit = () => {
    if (bjStatus !== 'playing') return;
    const next = [...bjPlayer, drawCard()];
    setBjPlayer(next);
    if (handScore(next) > 21) {
      setBjStatus('done');
      setBjMsg(`21'i geçtin (${handScore(next)}). Kaybettin.`);
    }
  };

  const bjStand = () => {
    if (bjStatus !== 'playing') return;
    const d = [...bjDealer];
    while (handScore(d) < 17) d.push(drawCard());
    setBjDealer(d);
    const pScore = handScore(bjPlayer);
    const dScore = handScore(d);
    setBjStatus('done');
    if (dScore > 21 || pScore > dScore) {
      const win = bet * 2;
      setBjMsg(`Kazandın! (${pScore} - ${dScore}) +${win} ₺`);
      onReward(win, 30, 'Kıraathane 21 Galibiyet', 'blackjack');
    } else if (pScore === dScore) {
      setBjMsg(`Berabere (${pScore} - ${dScore}). Bahis iade.`);
      onReward(bet, 10, 'Kıraathane 21 İade', 'blackjack');
    } else {
      setBjMsg(`Masa kazandı (${pScore} - ${dScore}).`);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/82 p-3 backdrop-blur-sm">
      <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-white/15 bg-slate-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 bg-slate-950/60 px-4 py-3">
          <div>
            <h2 className="text-base font-black text-white">Mahalle Aktiviteleri</h2>
            <p className="text-[11px] text-slate-400">Bakiye: {money.toLocaleString('tr-TR')} ₺</p>
          </div>
          <button
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-slate-800 text-slate-200"
            aria-label="Kapat"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-1 border-b border-white/10 bg-slate-950/40 p-1.5">
          <button
            onClick={() => setTab('fishing')}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold ${
              tab === 'fishing' ? 'bg-sky-500 text-slate-950' : 'text-slate-300 hover:bg-white/5'
            }`}
          >
            <Fish className="h-4 w-4" /> Balık
          </button>
          <button
            onClick={() => setTab('penalty')}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold ${
              tab === 'penalty' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:bg-white/5'
            }`}
          >
            <Trophy className="h-4 w-4" /> Penaltı
          </button>
          <button
            onClick={() => setTab('blackjack')}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold ${
              tab === 'blackjack' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:bg-white/5'
            }`}
          >
            <Dices className="h-4 w-4" /> 21 Oyunu
          </button>
        </div>

        <div className="p-5">
          {tab === 'fishing' && (
            <div className="space-y-4 text-center">
              <div className="rounded-xl border border-sky-400/25 bg-sky-500/10 p-4">
                <p className="text-sm font-bold text-white">{fishMsg}</p>
                {isRainy && (
                  <p className="mt-1 text-[11px] text-sky-300">Yağmurlu hava bonusu aktif: Nadir balık şansı yüksek!</p>
                )}
              </div>
              {fishPhase === 'idle' && (
                <button
                  onClick={handleCast}
                  className="w-full rounded-xl bg-sky-500 py-3 text-sm font-black text-slate-950 hover:bg-sky-400"
                >
                  Oltayı At
                </button>
              )}
              {fishPhase === 'waiting' && (
                <button disabled className="w-full rounded-xl bg-slate-800 py-3 text-sm font-bold text-slate-400">
                  Bekleniyor...
                </button>
              )}
              {fishPhase === 'bite' && (
                <button
                  onClick={handleReel}
                  className="w-full animate-pulse rounded-xl bg-emerald-500 py-3 text-sm font-black text-slate-950"
                >
                  Şimdi Çek!
                </button>
              )}
            </div>
          )}

          {tab === 'penalty' && (
            <div className="space-y-4 text-center">
              <div className="rounded-xl border border-emerald-400/25 bg-emerald-500/10 p-4">
                <div className="text-xs font-bold text-emerald-300">Seri Gol: {penScore}</div>
                <p className="mt-1 text-sm font-bold text-white">{penMsg}</p>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(['Sol', 'Orta', 'Sağ'] as const).map((corner) => (
                  <button
                    key={corner}
                    onClick={() => handleKick(corner)}
                    className="rounded-xl bg-emerald-500 py-3 text-xs font-black text-slate-950 hover:bg-emerald-400"
                  >
                    {corner} Köşe
                  </button>
                ))}
              </div>
            </div>
          )}

          {tab === 'blackjack' && (
            <div className="space-y-4">
              <div className="rounded-xl border border-amber-400/25 bg-slate-950/60 p-3 text-center">
                <p className="text-xs font-bold text-amber-200">{bjMsg}</p>
                {bjPlayer.length > 0 && (
                  <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
                    <div className="rounded-lg bg-slate-800 p-2">
                      <div className="text-slate-400">Sen ({handScore(bjPlayer)})</div>
                      <div className="mt-1 font-black text-white">{bjPlayer.join(' · ')}</div>
                    </div>
                    <div className="rounded-lg bg-slate-800 p-2">
                      <div className="text-slate-400">
                        Masa ({bjStatus === 'playing' ? '?' : handScore(bjDealer)})
                      </div>
                      <div className="mt-1 font-black text-white">
                        {bjStatus === 'playing' ? `${bjDealer[0]} · ?` : bjDealer.join(' · ')}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {bjStatus !== 'playing' ? (
                <div className="space-y-2">
                  <div className="grid grid-cols-3 gap-2">
                    {[150, 300, 600].map((v) => (
                      <button
                        key={v}
                        onClick={() => setBet(v)}
                        className={`rounded-lg py-1.5 text-xs font-bold ${
                          bet === v ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-200'
                        }`}
                      >
                        {v} ₺
                      </button>
                    ))}
                  </div>
                  <button
                    onClick={startBj}
                    className="w-full rounded-xl bg-amber-500 py-2.5 text-sm font-black text-slate-950 hover:bg-amber-400"
                  >
                    Dağıt ({bet} ₺)
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={bjHit}
                    className="rounded-xl bg-sky-500 py-2.5 text-xs font-black text-slate-950"
                  >
                    Kart Çek
                  </button>
                  <button
                    onClick={bjStand}
                    className="rounded-xl bg-emerald-500 py-2.5 text-xs font-black text-slate-950"
                  >
                    Dur
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
