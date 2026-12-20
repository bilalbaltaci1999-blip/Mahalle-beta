import React, { useEffect, useRef, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Flag,
  Loader2,
  Radio,
  Send,
  ShieldCheck,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import { OnlineUiSnapshot } from '../game/multiplayerClient';
import { CHAT_MAX_LEN, DEFAULT_ROOM_ID } from '../game/netProtocol';

interface OnlinePanelProps {
  open: boolean;
  snapshot: OnlineUiSnapshot;
  onClose: () => void;
  onConnect: (roomId?: string) => void;
  onDisconnect: () => void;
  onJoinRoom: (roomId: string) => void;
  onSendChat: (text: string) => void;
  onBlockPlayer: (playerId: string, blocked: boolean) => void;
  onReportPlayer: (playerId: string, reason: string) => void;
}

const PRESET_ROOMS = ['mahalle-1', 'mahalle-2', 'mahalle-3'];

function statusBadge(status: OnlineUiSnapshot['status']) {
  switch (status) {
    case 'connected':
      return {
        label: 'Bağlı',
        cls: 'border-emerald-400/50 bg-emerald-950/70 text-emerald-300',
        Icon: CheckCircle2,
      };
    case 'connecting':
      return {
        label: 'Bağlanıyor...',
        cls: 'border-amber-400/50 bg-amber-950/70 text-amber-300',
        Icon: Loader2,
      };
    case 'reconnecting':
      return {
        label: 'Yeniden bağlanıyor...',
        cls: 'border-amber-400/50 bg-amber-950/70 text-amber-300',
        Icon: Loader2,
      };
    case 'error':
      return {
        label: 'Bağlantı Hatası',
        cls: 'border-rose-400/50 bg-rose-950/70 text-rose-300',
        Icon: WifiOff,
      };
    default:
      return {
        label: 'Çevrimdışı',
        cls: 'border-slate-500/45 bg-slate-900 text-slate-300',
        Icon: WifiOff,
      };
  }
}

export const OnlinePanel: React.FC<OnlinePanelProps> = ({
  open,
  snapshot,
  onClose,
  onConnect,
  onDisconnect,
  onJoinRoom,
  onSendChat,
  onBlockPlayer,
  onReportPlayer,
}) => {
  const [roomInput, setRoomInput] = useState(snapshot.roomId || DEFAULT_ROOM_ID);
  const [chatText, setChatText] = useState('');
  const [tab, setTab] = useState<'chat' | 'players'>('chat');
  const [reportedIds, setReportedIds] = useState<string[]>([]);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (snapshot.roomId) {
      setRoomInput(snapshot.roomId);
    }
  }, [snapshot.roomId]);

  useEffect(() => {
    if (open && tab === 'chat') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [open, tab, snapshot.messages.length]);

  if (!open) return null;

  const badge = statusBadge(snapshot.status);
  const StatusIcon = badge.Icon;
  const isConnected = snapshot.status === 'connected';
  const isBusy = snapshot.status === 'connecting' || snapshot.status === 'reconnecting';
  const blockedSet = new Set(snapshot.blockedIds);

  const handleRoomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = roomInput.trim().toLowerCase().replace(/[^a-z0-9-_]/g, '');
    if (!cleaned) return;
    if (isConnected) {
      onJoinRoom(cleaned);
    } else {
      onConnect(cleaned);
    }
  };

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = chatText.trim();
    if (!trimmed) return;
    onSendChat(trimmed);
    setChatText('');
  };

  const handleReport = (id: string) => {
    onReportPlayer(id, 'Oyun içi sohbet / davranış şikâyeti');
    setReportedIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/82 p-2.5 sm:p-4 safe-top safe-bottom safe-left safe-right"
      role="dialog"
      aria-modal="true"
      aria-label="Online Mahalle"
    >
      <div className="flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-cyan-400/25 bg-slate-950 shadow-2xl">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 bg-slate-900/90 px-4 py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-cyan-500/20 text-cyan-300 border border-cyan-400/35">
              <Radio className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-lg sm:text-xl font-bold tracking-wide text-white leading-tight truncate">
                ONLINE MAHALLE
              </h2>
              <div className="flex items-center gap-2 text-[11px] text-slate-300">
                <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-semibold ${badge.cls}`}>
                  <StatusIcon className={`h-3 w-3 ${isBusy ? 'animate-spin' : ''}`} />
                  {badge.label}
                </span>
                {isConnected && snapshot.pingMs !== null && (
                  <span className="font-mono-num text-cyan-300">{snapshot.pingMs} ms</span>
                )}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/12 bg-slate-800 text-slate-200 hover:bg-slate-700 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex flex-1 flex-col gap-3 overflow-y-auto p-3.5 sm:p-4">
          {/* Error Banner (Real error only — never fake connected state) */}
          {snapshot.errorText && (
            <div className="rounded-xl border border-rose-400/40 bg-rose-950/55 px-3 py-2 text-xs text-rose-200">
              {snapshot.errorText}
            </div>
          )}

          {/* Account & Connection Row */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-slate-900/75 px-3 py-2.5">
            <div className="flex items-center gap-2 text-xs">
              {snapshot.isVerified ? (
                <span className="inline-flex items-center gap-1 rounded-lg border border-sky-400/40 bg-sky-950/60 px-2 py-1 font-bold text-sky-300">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Doğrulanmış Hesap
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-lg border border-slate-600/50 bg-slate-800 px-2 py-1 font-semibold text-slate-300">
                  Misafir Oturumu
                </span>
              )}
              {isConnected && (
                <span className="inline-flex items-center gap-1 font-mono-num text-emerald-300 font-bold">
                  <Users className="h-3.5 w-3.5" />
                  {snapshot.roomCount}/{snapshot.maxPlayers}
                </span>
              )}
            </div>

            {isConnected || isBusy ? (
              <button
                type="button"
                onClick={onDisconnect}
                className="rounded-xl border border-rose-400/40 bg-rose-950/70 px-3 py-1.5 text-xs font-bold text-rose-200 hover:bg-rose-900/80 cursor-pointer"
              >
                Bağlantıyı Kes
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onConnect(roomInput || DEFAULT_ROOM_ID)}
                className="rounded-xl bg-cyan-500 px-3.5 py-1.5 text-xs font-extrabold text-slate-950 hover:bg-cyan-400 cursor-pointer"
              >
                Online Bağlan
              </button>
            )}
          </div>

          {/* Room Selector */}
          <div className="space-y-2 rounded-xl border border-white/10 bg-slate-900/60 p-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {PRESET_ROOMS.map((rid) => {
                const roomMeta = snapshot.rooms.find((r) => r.roomId === rid);
                const active = snapshot.roomId === rid && isConnected;
                return (
                  <button
                    key={rid}
                    type="button"
                    onClick={() => {
                      setRoomInput(rid);
                      onJoinRoom(rid);
                    }}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                      active
                        ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                        : 'border-white/12 bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {rid}
                    {roomMeta ? ` (${roomMeta.playerCount}/${roomMeta.maxPlayers})` : ''}
                  </button>
                );
              })}
            </div>
            <form onSubmit={handleRoomSubmit} className="flex gap-2">
              <input
                type="text"
                value={roomInput}
                maxLength={24}
                onChange={(e) => setRoomInput(e.target.value)}
                placeholder="Özel oda kodu (ör. kadikoy-1)"
                className="min-w-0 flex-1 rounded-lg border border-white/15 bg-slate-950 px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
              />
              <button
                type="submit"
                className="shrink-0 rounded-lg border border-cyan-400/40 bg-cyan-950/70 px-3 py-1.5 text-xs font-bold text-cyan-200 hover:bg-cyan-900/75 cursor-pointer"
              >
                {isConnected ? 'Odaya Geç' : 'Katıl'}
              </button>
            </form>
          </div>

          {/* Chat / Players Tabs */}
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => setTab('chat')}
              className={`flex-1 rounded-xl border py-1.5 text-xs font-bold cursor-pointer ${
                tab === 'chat'
                  ? 'border-cyan-400/50 bg-cyan-950/60 text-cyan-200'
                  : 'border-white/10 bg-slate-900 text-slate-400 hover:text-slate-200'
              }`}
            >
              Oda Sohbeti ({snapshot.messages.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('players')}
              className={`flex-1 rounded-xl border py-1.5 text-xs font-bold cursor-pointer ${
                tab === 'players'
                  ? 'border-cyan-400/50 bg-cyan-950/60 text-cyan-200'
                  : 'border-white/10 bg-slate-900 text-slate-400 hover:text-slate-200'
              }`}
            >
              Oyuncular ({isConnected ? snapshot.roomCount : 0})
            </button>
          </div>

          {tab === 'chat' ? (
            <div className="flex flex-col gap-2">
              <div className="h-44 sm:h-48 overflow-y-auto rounded-xl border border-white/10 bg-slate-900/75 p-2.5 space-y-1.5 text-xs">
                {!isConnected && snapshot.messages.length === 0 && (
                  <p className="text-slate-400 text-center py-6">
                    Gerçek oyuncularla sohbet etmek için online bağlan. Tek oyunculu mod kesintisiz devam eder.
                  </p>
                )}
                {isConnected && snapshot.messages.length === 0 && (
                  <p className="text-slate-400 text-center py-6">
                    Bu odada henüz mesaj yok. İlk selamı sen ver!
                  </p>
                )}
                {snapshot.messages.map((m) => (
                  <div
                    key={m.id}
                    className={`rounded-lg px-2.5 py-1.5 leading-snug break-words ${
                      m.system
                        ? 'bg-slate-800/60 text-slate-400 italic'
                        : m.senderId === snapshot.playerId
                          ? 'bg-cyan-950/60 border border-cyan-500/25 text-cyan-50'
                          : 'bg-slate-800/80 text-slate-100'
                    }`}
                  >
                    {!m.system && (
                      <span className="font-bold text-cyan-300 mr-1.5">
                        {m.isVerified ? '✓ ' : ''}
                        {m.senderName}:
                      </span>
                    )}
                    <span>{m.text}</span>
                  </div>
                ))}
                <div ref={chatEndRef} />
              </div>

              <form onSubmit={handleChatSubmit} className="flex gap-2">
                <input
                  type="text"
                  value={chatText}
                  maxLength={CHAT_MAX_LEN}
                  disabled={!isConnected}
                  onChange={(e) => setChatText(e.target.value)}
                  placeholder={isConnected ? 'Mesaj yaz (en fazla 140 karakter)...' : 'Sohbet için bağlanın...'}
                  className="min-w-0 flex-1 rounded-xl border border-white/15 bg-slate-900 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none disabled:opacity-50"
                />
                <button
                  type="submit"
                  disabled={!isConnected || !chatText.trim()}
                  aria-label="Mesaj Gönder"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-cyan-500 text-slate-950 hover:bg-cyan-400 disabled:opacity-40 cursor-pointer"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
            </div>
          ) : (
            <div className="h-52 overflow-y-auto rounded-xl border border-white/10 bg-slate-900/75 p-2 space-y-1.5">
              {!isConnected && (
                <p className="text-xs text-slate-400 text-center py-6">
                  Bağlı değilsin. Odadaki gerçek oyuncuları görmek için bağlan.
                </p>
              )}
              {isConnected &&
                snapshot.players.map((p) => {
                  const isSelf = p.id === snapshot.playerId;
                  const isBlocked = blockedSet.has(p.id);
                  const isReported = reportedIds.includes(p.id);
                  return (
                    <div
                      key={p.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-white/8 bg-slate-800/70 px-2.5 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 font-bold text-white truncate">
                          {p.isVerified && <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-sky-400" />}
                          <span className="truncate">{p.name}</span>
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {p.inTaxi ? 'Taksi' : p.onBike ? 'Motorda' : 'Yaya'}
                        </div>
                      </div>
                      {!isSelf && (
                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onBlockPlayer(p.id, !isBlocked)}
                            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-bold cursor-pointer ${
                              isBlocked
                                ? 'border-emerald-400/40 bg-emerald-950/60 text-emerald-300'
                                : 'border-white/12 bg-slate-900 text-slate-300 hover:bg-slate-700'
                            }`}
                          >
                            <Ban className="h-3 w-3" />
                            {isBlocked ? 'Engeli Kaldır' : 'Engelle'}
                          </button>
                          <button
                            type="button"
                            disabled={isReported}
                            onClick={() => handleReport(p.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-400/35 bg-rose-950/60 px-2 py-1 text-[10px] font-bold text-rose-300 hover:bg-rose-900/70 disabled:opacity-45 cursor-pointer"
                          >
                            <Flag className="h-3 w-3" />
                            {isReported ? 'Bildirildi' : 'Şikâyet'}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
            </div>
          )}

          <p className="text-[10px] leading-relaxed text-slate-400 text-center">
            Oyun içi para, envanter ve görevler sunucuda korunur. Sahte oyuncu veya bot gösterilmez.
          </p>
        </div>
      </div>
    </div>
  );
};
