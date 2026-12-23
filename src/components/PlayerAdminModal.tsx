import React, { useCallback, useEffect, useState } from 'react';
import {
  Ban,
  Check,
  Gift,
  RefreshCw,
  Search,
  Send,
  Shield,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  deleteGiftAsAdmin,
  fetchAllPlayersForAdmin,
  fetchSentGiftsForAdmin,
  isSupportAdmin,
  lookupPlayerByIdForAdmin,
  sendGiftToPlayerAsAdmin,
  updatePlayerAdminState,
  type CloudPlayerGift,
  type CloudPlayerProfile,
  type PlayerAccountStatus,
  type PlayerGiftType,
} from '../firebase';
import { MARKET_ITEMS, MOTORCYCLES } from '../game/config';
import { normalizePlayerId } from '../game/storage';

type AdminTab = 'players' | 'gifts';

const GIFT_TYPE_OPTIONS: Array<{ value: PlayerGiftType; label: string }> = [
  { value: 'money', label: 'Nakit Para' },
  { value: 'xp', label: 'Deneyim (XP)' },
  { value: 'bike', label: 'Motosiklet' },
  { value: 'market_item', label: 'Market Ürünü' },
  { value: 'bird_feed', label: 'Kuş Yemi' },
  { value: 'message', label: 'Özel Mesaj' },
];

const STATUS_META: Record<PlayerAccountStatus, { label: string; badgeClass: string }> = {
  active: {
    label: 'Aktif',
    badgeClass: 'border-emerald-500/40 bg-emerald-950/60 text-emerald-300',
  },
  warned: {
    label: 'Uyarı',
    badgeClass: 'border-amber-500/40 bg-amber-950/60 text-amber-300',
  },
  banned: {
    label: 'Yasaklı',
    badgeClass: 'border-rose-500/40 bg-rose-950/60 text-rose-300',
  },
};

function formatDateTr(ms: number): string {
  try {
    return new Date(ms).toLocaleString('tr-TR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function summarizeGift(gift: { giftType: PlayerGiftType; itemId: string; amount: number }): string {
  switch (gift.giftType) {
    case 'money':
      return `${gift.amount.toLocaleString('tr-TR')} ₺`;
    case 'xp':
      return `${gift.amount.toLocaleString('tr-TR')} XP`;
    case 'bird_feed':
      return `${gift.amount} Kuş Yemi`;
    case 'bike': {
      const bike = MOTORCYCLES.find((b) => b.id === gift.itemId);
      return bike ? bike.name : gift.itemId || 'Motosiklet';
    }
    case 'market_item': {
      const item = MARKET_ITEMS.find((i) => i.id === gift.itemId);
      return `${gift.amount}x ${item ? item.name : gift.itemId || 'Ürün'}`;
    }
    case 'message':
    default:
      return 'Mesaj';
  }
}

function bikeNameById(id: string): string {
  return MOTORCYCLES.find((b) => b.id === id)?.name ?? id;
}

export const PlayerAdminModal: React.FC<{
  authUser: User | null;
  onClose: () => void;
}> = ({ authUser, onClose }) => {
  const adminAllowed = isSupportAdmin(authUser);

  const [tab, setTab] = useState<AdminTab>('players');
  const [players, setPlayers] = useState<CloudPlayerProfile[]>([]);
  const [sentGifts, setSentGifts] = useState<CloudPlayerGift[]>([]);
  const [loadingPlayers, setLoadingPlayers] = useState(false);
  const [loadingGifts, setLoadingGifts] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const [searchId, setSearchId] = useState('');
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null);
  const [editStatus, setEditStatus] = useState<PlayerAccountStatus>('active');
  const [editReason, setEditReason] = useState('');
  const [editNote, setEditNote] = useState('');
  const [savingPlayer, setSavingPlayer] = useState(false);

  const [targetId, setTargetId] = useState('');
  const [giftType, setGiftType] = useState<PlayerGiftType>('money');
  const [giftItemId, setGiftItemId] = useState<string>(MOTORCYCLES[0]?.id ?? '');
  const [giftAmount, setGiftAmount] = useState('5000');
  const [giftTitle, setGiftTitle] = useState('Yönetici Hediyesi');
  const [giftMessage, setGiftMessage] = useState('');
  const [sendingGift, setSendingGift] = useState(false);
  const [deletingGiftId, setDeletingGiftId] = useState<string | null>(null);

  const clearFeedback = () => {
    setErrorMsg(null);
    setInfoMsg(null);
  };

  const selectPlayerForEdit = (player: CloudPlayerProfile) => {
    setSelectedPlayerId(player.playerId);
    setEditStatus(player.status);
    setEditReason(player.banReason);
    setEditNote(player.adminNote);
    clearFeedback();
  };

  const loadPlayers = useCallback(async () => {
    if (!adminAllowed) return;
    setLoadingPlayers(true);
    setErrorMsg(null);
    try {
      const list = await fetchAllPlayersForAdmin();
      setPlayers(list);
    } catch {
      setErrorMsg('Oyuncu listesi yüklenemedi. Yetkini ve bağlantını kontrol et.');
    } finally {
      setLoadingPlayers(false);
    }
  }, [adminAllowed]);

  const loadSentGifts = useCallback(async () => {
    if (!adminAllowed) return;
    setLoadingGifts(true);
    setErrorMsg(null);
    try {
      const list = await fetchSentGiftsForAdmin();
      setSentGifts(list);
    } catch {
      setErrorMsg('Gönderilen hediyeler yüklenemedi.');
    } finally {
      setLoadingGifts(false);
    }
  }, [adminAllowed]);

  useEffect(() => {
    if (!adminAllowed) return;
    void loadPlayers();
    void loadSentGifts();
  }, [adminAllowed, loadPlayers, loadSentGifts]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    const normalized = normalizePlayerId(searchId);
    if (!normalized) {
      setErrorMsg('Geçerli bir Oyuncu ID gir (örnek: MKP-123456).');
      return;
    }
    setLoadingPlayers(true);
    try {
      const found = await lookupPlayerByIdForAdmin(normalized);
      if (!found) {
        setErrorMsg(
          `${normalized} ID'li buluta kayıtlı oyuncu bulunamadı. Oyuncunun Ayarlar → Hesap & ID bölümünden "Google ile Bağla" demesi gerekir.`
        );
        return;
      }
      setPlayers((prev) => [found, ...prev.filter((p) => p.playerId !== found.playerId)]);
      selectPlayerForEdit(found);
      setInfoMsg(`${found.playerId} bulundu.`);
    } catch {
      setErrorMsg('Oyuncu araması başarısız oldu.');
    } finally {
      setLoadingPlayers(false);
    }
  };

  const handleSavePlayerState = async (player: CloudPlayerProfile) => {
    clearFeedback();
    setSavingPlayer(true);
    try {
      await updatePlayerAdminState(player.playerId, {
        status: editStatus,
        banReason: editReason,
        adminNote: editNote,
      });
      setPlayers((prev) =>
        prev.map((p) =>
          p.playerId === player.playerId
            ? {
                ...p,
                status: editStatus,
                banReason: editReason.trim().slice(0, 240),
                adminNote: editNote.trim().slice(0, 400),
                updatedAtMs: Date.now(),
              }
            : p
        )
      );
      setInfoMsg(`${player.playerId} durumu güncellendi.`);
    } catch {
      setErrorMsg('Oyuncu durumu kaydedilemedi.');
    } finally {
      setSavingPlayer(false);
    }
  };

  const handleJumpToGift = (playerId: string) => {
    setTargetId(playerId);
    setTab('gifts');
    clearFeedback();
  };

  const handleGiftTypeChange = (nextType: PlayerGiftType) => {
    setGiftType(nextType);
    if (nextType === 'bike') {
      setGiftItemId(MOTORCYCLES[0]?.id ?? '');
      setGiftAmount('1');
      setGiftTitle('Yeni Motosiklet Hediyesi');
    } else if (nextType === 'market_item') {
      setGiftItemId(MARKET_ITEMS[0]?.id ?? '');
      setGiftAmount('3');
      setGiftTitle('Market Paketi Hediyesi');
    } else if (nextType === 'money') {
      setGiftItemId('');
      setGiftAmount('5000');
      setGiftTitle('Nakit Destek Hediyesi');
    } else if (nextType === 'xp') {
      setGiftItemId('');
      setGiftAmount('500');
      setGiftTitle('Deneyim (XP) Hediyesi');
    } else if (nextType === 'bird_feed') {
      setGiftItemId('');
      setGiftAmount('20');
      setGiftTitle('Kuş Yemi Hediyesi');
    } else {
      setGiftItemId('');
      setGiftAmount('0');
      setGiftTitle('Yönetici Mesajı');
    }
  };

  const handleSendGift = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    const normalized = normalizePlayerId(targetId);
    if (!normalized) {
      setErrorMsg('Hedef Oyuncu ID formatı MKP-XXXXXX olmalıdır.');
      return;
    }

    const numericAmount =
      giftType === 'message'
        ? 0
        : giftType === 'bike'
        ? 1
        : Math.max(1, Math.min(10000000, Math.round(Number(giftAmount) || 0)));

    if ((giftType === 'bike' || giftType === 'market_item') && !giftItemId.trim()) {
      setErrorMsg('Lütfen gönderilecek öğeyi seç.');
      return;
    }

    if (!giftTitle.trim()) {
      setErrorMsg('Başlık boş bırakılamaz.');
      return;
    }

    setSendingGift(true);
    try {
      await sendGiftToPlayerAsAdmin({
        recipientPlayerId: normalized,
        giftType,
        itemId: giftType === 'bike' || giftType === 'market_item' ? giftItemId : '',
        amount: numericAmount,
        title: giftTitle.trim(),
        message: giftMessage.trim(),
      });
      setInfoMsg(`${normalized} oyuncusuna gönderildi.`);
      setGiftMessage('');
      await loadSentGifts();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gönderim başarısız oldu.';
      setErrorMsg(msg.startsWith('{') ? 'Gönderim sırasında yetki veya bağlantı hatası oluştu.' : msg);
    } finally {
      setSendingGift(false);
    }
  };

  const handleDeleteGift = async (giftId: string) => {
    clearFeedback();
    setDeletingGiftId(giftId);
    try {
      await deleteGiftAsAdmin(giftId);
      setSentGifts((prev) => prev.filter((g) => g.id !== giftId));
      setInfoMsg('Gönderi silindi.');
    } catch {
      setErrorMsg('Gönderi silinemedi.');
    } finally {
      setDeletingGiftId(null);
    }
  };

  if (!adminAllowed) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4">
        <div className="w-full max-w-md rounded-2xl border border-rose-500/30 bg-slate-950 p-6 text-center shadow-2xl">
          <Shield className="mx-auto mb-3 h-10 w-10 text-rose-400" />
          <h2 className="font-display text-xl font-bold text-white">Yönetici Erişimi Gerekli</h2>
          <p className="mt-2 text-xs text-slate-300">
            Bu panel yalnızca doğrulanmış yönetici hesabına açıktır.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="mt-5 min-h-[40px] w-full rounded-xl bg-slate-800 px-4 text-xs font-bold text-white hover:bg-slate-700"
          >
            Kapat
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-3 sm:p-4">
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-white/12 bg-slate-950 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-amber-500/40 bg-amber-950/60 text-amber-300">
              <Shield className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-display text-xl font-bold tracking-wide text-white">
                YÖNETİCİ PANELİ
              </h2>
              <p className="text-[11px] text-slate-400">
                Oyuncu yönetimi, hediye ve mesaj gönderimi
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-slate-900 text-slate-200 hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="border-b border-white/10 px-5 py-2.5">
          <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-white/10 bg-slate-900 p-1">
            <button
              type="button"
              onClick={() => {
                setTab('players');
                clearFeedback();
              }}
              className={`flex min-h-[36px] items-center justify-center gap-2 rounded-lg text-xs font-bold transition-colors ${
                tab === 'players'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              Oyuncular ({players.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('gifts');
                clearFeedback();
              }}
              className={`flex min-h-[36px] items-center justify-center gap-2 rounded-lg text-xs font-bold transition-colors ${
                tab === 'gifts'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <Gift className="h-3.5 w-3.5" />
              Hediye Gönder ({sentGifts.length})
            </button>
          </div>
        </div>

        {/* Feedback banner */}
        {(errorMsg || infoMsg) && (
          <div className="px-5 pt-3">
            {errorMsg && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-950/60 px-3.5 py-2 text-xs font-medium text-rose-200">
                {errorMsg}
              </div>
            )}
            {infoMsg && !errorMsg && (
              <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/60 px-3.5 py-2 text-xs font-medium text-emerald-200">
                {infoMsg}
              </div>
            )}
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {tab === 'players' && (
            <div className="space-y-3.5">
              {/* Search by Player ID */}
              <form onSubmit={handleSearch} className="flex flex-wrap gap-2">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchId}
                    onChange={(e) => setSearchId(e.target.value.toUpperCase())}
                    placeholder="Oyuncu ID ara (örn: MKP-123456)"
                    className="min-h-[40px] w-full rounded-xl border border-white/12 bg-slate-900 pl-9 pr-3 font-mono-num text-xs text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loadingPlayers}
                  className="min-h-[40px] rounded-xl bg-amber-500 px-4 text-xs font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-60"
                >
                  Ara
                </button>
                <button
                  type="button"
                  onClick={() => void loadPlayers()}
                  disabled={loadingPlayers}
                  aria-label="Yenile"
                  className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/12 bg-slate-900 px-3 text-xs font-semibold text-slate-200 hover:bg-slate-800 disabled:opacity-60"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loadingPlayers ? 'animate-spin' : ''}`} />
                  Yenile
                </button>
              </form>

              {players.length === 0 ? (
                <div className="rounded-xl border border-white/10 bg-slate-900/60 p-6 text-center text-xs text-slate-400">
                  {loadingPlayers
                    ? 'Oyuncular yükleniyor...'
                    : 'Henüz buluta bağlanmış oyuncu kaydı bulunamadı.'}
                </div>
              ) : (
                <div className="space-y-2.5">
                  {players.map((player) => {
                    const expanded = selectedPlayerId === player.playerId;
                    const meta = STATUS_META[player.status];
                    return (
                      <div
                        key={player.playerId}
                        className={`rounded-xl border transition-colors ${
                          expanded
                            ? 'border-amber-500/50 bg-slate-900'
                            : 'border-white/10 bg-slate-900/65'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 p-3.5">
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono-num text-xs font-bold text-amber-300">
                                {player.playerId}
                              </span>
                              <span className="text-sm font-bold text-white truncate">
                                {player.playerName}
                              </span>
                              <span
                                className={`rounded-md border px-2 py-0.5 text-[10px] font-bold ${meta.badgeClass}`}
                              >
                                {meta.label}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-300">
                              <span>Sv. {player.level}</span>
                              <span className="font-mono-num text-emerald-300">
                                {player.money.toLocaleString('tr-TR')} ₺
                              </span>
                              <span className="font-mono-num text-sky-300">
                                Banka: {player.bankBalance.toLocaleString('tr-TR')} ₺
                              </span>
                              <span>{player.ownedBikeCount} motor</span>
                              <span className="text-slate-400">
                                {bikeNameById(player.activeBikeId)}
                              </span>
                            </div>
                            <div className="text-[10px] text-slate-500">
                              Son görülme: {formatDateTr(player.lastSeenAtMs)}
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleJumpToGift(player.playerId)}
                              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-950/50 px-3 text-[11px] font-bold text-amber-200 hover:bg-amber-900/60"
                            >
                              <Gift className="h-3.5 w-3.5" />
                              Gönder
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                expanded ? setSelectedPlayerId(null) : selectPlayerForEdit(player)
                              }
                              className="min-h-[34px] rounded-lg border border-white/12 bg-slate-800 px-3 text-[11px] font-semibold text-slate-200 hover:bg-slate-700"
                            >
                              {expanded ? 'Kapat' : 'Yönet'}
                            </button>
                          </div>
                        </div>

                        {expanded && (
                          <div className="space-y-3 border-t border-white/10 p-3.5">
                            <div className="grid grid-cols-3 gap-1.5">
                              {(
                                [
                                  { id: 'active', label: 'Aktif', icon: UserCheck },
                                  { id: 'warned', label: 'Uyar', icon: Shield },
                                  { id: 'banned', label: 'Yasakla', icon: Ban },
                                ] as const
                              ).map((opt) => {
                                const Icon = opt.icon;
                                const active = editStatus === opt.id;
                                return (
                                  <button
                                    key={opt.id}
                                    type="button"
                                    onClick={() => setEditStatus(opt.id)}
                                    className={`flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg border text-xs font-bold transition-colors ${
                                      active
                                        ? opt.id === 'banned'
                                          ? 'border-rose-400 bg-rose-600 text-white'
                                          : opt.id === 'warned'
                                          ? 'border-amber-400 bg-amber-500 text-slate-950'
                                          : 'border-emerald-400 bg-emerald-600 text-white'
                                        : 'border-white/10 bg-slate-950 text-slate-300 hover:bg-slate-800'
                                    }`}
                                  >
                                    <Icon className="h-3.5 w-3.5" />
                                    {opt.label}
                                  </button>
                                );
                              })}
                            </div>

                            <div className="space-y-1">
                              <label className="text-[11px] font-semibold text-slate-300">
                                Uyarı / Yasaklama Sebebi (oyuncuya gösterilir)
                              </label>
                              <input
                                type="text"
                                maxLength={240}
                                value={editReason}
                                onChange={(e) => setEditReason(e.target.value)}
                                placeholder="Örn: Kural ihlali nedeniyle geçici uyarı..."
                                className="min-h-[38px] w-full rounded-lg border border-white/12 bg-slate-950 px-3 text-xs text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                              />
                            </div>

                            <div className="space-y-1">
                              <label className="text-[11px] font-semibold text-slate-300">
                                Yönetici Notu (yalnızca sen görürsün)
                              </label>
                              <textarea
                                rows={2}
                                maxLength={400}
                                value={editNote}
                                onChange={(e) => setEditNote(e.target.value)}
                                placeholder="İç not..."
                                className="w-full rounded-lg border border-white/12 bg-slate-950 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                              />
                            </div>

                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setSelectedPlayerId(null)}
                                className="min-h-[36px] rounded-lg border border-white/12 px-3 text-xs font-semibold text-slate-300 hover:bg-slate-800"
                              >
                                Vazgeç
                              </button>
                              <button
                                type="button"
                                disabled={savingPlayer}
                                onClick={() => void handleSavePlayerState(player)}
                                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-amber-500 px-4 text-xs font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-60"
                              >
                                <Check className="h-3.5 w-3.5" />
                                {savingPlayer ? 'Kaydediliyor...' : 'Kaydet'}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {tab === 'gifts' && (
            <div className="space-y-5">
              <form
                onSubmit={handleSendGift}
                className="space-y-3.5 rounded-xl border border-white/10 bg-slate-900/70 p-4"
              >
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Hedef Oyuncu ID
                    </label>
                    <input
                      type="text"
                      value={targetId}
                      onChange={(e) => setTargetId(e.target.value.toUpperCase())}
                      placeholder="MKP-123456"
                      className="min-h-[40px] w-full rounded-xl border border-white/12 bg-slate-950 px-3 font-mono-num text-xs text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Gönderi Türü
                    </label>
                    <select
                      value={giftType}
                      onChange={(e) => handleGiftTypeChange(e.target.value as PlayerGiftType)}
                      className="min-h-[40px] w-full rounded-xl border border-white/12 bg-slate-950 px-3 text-xs text-white focus:border-amber-400 focus:outline-none"
                    >
                      {GIFT_TYPE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {giftType === 'bike' && (
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Motosiklet Seç
                    </label>
                    <select
                      value={giftItemId}
                      onChange={(e) => setGiftItemId(e.target.value)}
                      className="min-h-[40px] w-full rounded-xl border border-white/12 bg-slate-950 px-3 text-xs text-white focus:border-amber-400 focus:outline-none"
                    >
                      {MOTORCYCLES.map((bike) => (
                        <option key={bike.id} value={bike.id}>
                          {bike.name} ({bike.price.toLocaleString('tr-TR')} ₺)
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {giftType === 'market_item' && (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        Ürün Seç
                      </label>
                      <select
                        value={giftItemId}
                        onChange={(e) => setGiftItemId(e.target.value)}
                        className="min-h-[40px] w-full rounded-xl border border-white/12 bg-slate-950 px-3 text-xs text-white focus:border-amber-400 focus:outline-none"
                      >
                        {MARKET_ITEMS.map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        Adet
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={999}
                        value={giftAmount}
                        onChange={(e) => setGiftAmount(e.target.value)}
                        className="min-h-[40px] w-full rounded-xl border border-white/12 bg-slate-950 px-3 font-mono-num text-xs text-white focus:border-amber-400 focus:outline-none"
                      />
                    </div>
                  </div>
                )}

                {(giftType === 'money' || giftType === 'xp' || giftType === 'bird_feed') && (
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      {giftType === 'money'
                        ? 'Para Miktarı (₺)'
                        : giftType === 'xp'
                        ? 'Deneyim Puanı (XP)'
                        : 'Kuş Yemi Adedi'}
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={10000000}
                      value={giftAmount}
                      onChange={(e) => setGiftAmount(e.target.value)}
                      className="min-h-[40px] w-full rounded-xl border border-white/12 bg-slate-950 px-3 font-mono-num text-xs text-white focus:border-amber-400 focus:outline-none"
                    />
                  </div>
                )}

                <div className="space-y-1">
                  <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Başlık
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={giftTitle}
                    onChange={(e) => setGiftTitle(e.target.value)}
                    placeholder="Örn: Destek Ödülü"
                    className="min-h-[40px] w-full rounded-xl border border-white/12 bg-slate-950 px-3 text-xs text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Mesaj (isteğe bağlı)
                  </label>
                  <textarea
                    rows={2}
                    maxLength={400}
                    value={giftMessage}
                    onChange={(e) => setGiftMessage(e.target.value)}
                    placeholder="Oyuncuya gösterilecek kısa not..."
                    className="w-full rounded-xl border border-white/12 bg-slate-950 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={sendingGift}
                  className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 text-xs font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-60"
                >
                  <Send className="h-4 w-4" />
                  {sendingGift ? 'Gönderiliyor...' : 'Oyuncuya Gönder'}
                </button>
              </form>

              {/* Recent sent gifts */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Son Gönderiler
                  </h3>
                  <button
                    type="button"
                    onClick={() => void loadSentGifts()}
                    disabled={loadingGifts}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-300 hover:text-white disabled:opacity-60"
                  >
                    <RefreshCw className={`h-3 w-3 ${loadingGifts ? 'animate-spin' : ''}`} />
                    Yenile
                  </button>
                </div>

                {sentGifts.length === 0 ? (
                  <div className="rounded-xl border border-white/10 bg-slate-900/50 p-4 text-center text-xs text-slate-400">
                    {loadingGifts ? 'Yükleniyor...' : 'Henüz gönderilmiş bir hediye veya mesaj yok.'}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {sentGifts.map((gift) => (
                      <div
                        key={gift.id}
                        className="flex items-start justify-between gap-3 rounded-xl border border-white/10 bg-slate-900/65 p-3"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono-num text-[11px] font-bold text-amber-300">
                              {gift.recipientPlayerId}
                            </span>
                            <span className="text-xs font-bold text-white">{gift.title}</span>
                            <span className="rounded border border-white/10 bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-slate-200">
                              {summarizeGift(gift)}
                            </span>
                            <span
                              className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${
                                gift.claimed
                                  ? 'border-emerald-500/40 bg-emerald-950/60 text-emerald-300'
                                  : 'border-amber-500/40 bg-amber-950/60 text-amber-300'
                              }`}
                            >
                              {gift.claimed ? 'Alındı' : 'Bekliyor'}
                            </span>
                          </div>
                          {gift.message && (
                            <p className="text-[11px] text-slate-300">{gift.message}</p>
                          )}
                          <div className="text-[10px] text-slate-500">
                            {formatDateTr(gift.createdAtMs)}
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={deletingGiftId === gift.id}
                          onClick={() => void handleDeleteGift(gift.id)}
                          aria-label="Sil"
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-rose-500/30 bg-rose-950/40 text-rose-300 hover:bg-rose-900/60 disabled:opacity-60"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
