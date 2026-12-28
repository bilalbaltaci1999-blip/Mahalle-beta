import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  Building2,
  Camera,
  Check,
  Download,
  Fish,
  Heart,
  Landmark,
  Map as MapIcon,
  MessageSquare,
  Newspaper,
  Phone,
  PhoneCall,
  PhoneOff,
  Send,
  Trash2,
  UserRound,
  X,
} from 'lucide-react';
import { DEFNE_PROFILE, DISCOVERY_ZONES, MOTO_TAXI_SPOTS } from '../game/config';
import {
  DefneMemoryState,
  HudSnapshot,
  PhoneContact,
  PhoneGalleryItem,
  PhoneState,
} from '../game/types';

type PhoneApp = 'home' | 'messages' | 'contacts' | 'call' | 'map' | 'gallery' | 'bank' | 'notifications' | 'social';

interface PhoneModalProps {
  phone: PhoneState;
  money: number;
  bankBalance: number;
  timeLabel: string;
  dayNumber: number;
  defne: DefneMemoryState;
  hud: HudSnapshot;
  incomingCall: HudSnapshot['incomingCall'];
  onClose: () => void;
  onSendMessage: (contactId: string, text: string) => void;
  onMarkThreadRead: (contactId: string) => void;
  onMarkAllNotifsRead: () => void;
  onBankDeposit: (amount: number) => void;
  onBankWithdraw: (amount: number) => void;
  onCapturePhoto: () => void;
  onDeletePhoto: (photoId: string) => void;
  onSetWaypoint: (x: number, z: number, label: string) => void;
  onRecordCall: (contactId: string, name: string, direction: 'incoming' | 'outgoing' | 'missed', durationSec: number) => void;
  onClearIncomingCall: () => void;
  onOpenEmpire?: () => void;
  onOpenActivities?: () => void;
}

export const PhoneModal: React.FC<PhoneModalProps> = ({
  phone,
  money,
  bankBalance,
  timeLabel,
  dayNumber,
  defne,
  hud,
  incomingCall,
  onClose,
  onSendMessage,
  onMarkThreadRead,
  onMarkAllNotifsRead,
  onBankDeposit,
  onBankWithdraw,
  onCapturePhoto,
  onDeletePhoto,
  onSetWaypoint,
  onRecordCall,
  onClearIncomingCall,
  onOpenEmpire,
  onOpenActivities,
}) => {
  const [app, setApp] = useState<PhoneApp>(incomingCall ? 'call' : 'home');
  const [selectedContactId, setSelectedContactId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [bankAmount, setBankAmount] = useState('250');
  const [selectedPhoto, setSelectedPhoto] = useState<PhoneGalleryItem | null>(null);

  // Call state
  const [callTarget, setCallTarget] = useState<PhoneContact | null>(null);
  const [callStatus, setCallStatus] = useState<'idle' | 'ringing' | 'connected'>('idle');
  const [callSeconds, setCallSeconds] = useState(0);
  const [callLines, setCallLines] = useState<string[]>([]);

  useEffect(() => {
    if (incomingCall) {
      setApp('call');
      setCallTarget({
        id: incomingCall.contactId,
        name: incomingCall.name,
        role: incomingCall.reason,
        number: incomingCall.number,
        avatarColor: '#059669',
        isDefne: incomingCall.contactId === 'defne',
      });
      setCallStatus('ringing');
      setCallSeconds(0);
      setCallLines(incomingCall.lines);
    }
  }, [incomingCall]);

  useEffect(() => {
    if (callStatus !== 'connected') return;
    const id = window.setInterval(() => setCallSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [callStatus]);

  const unreadMsgCount = useMemo(
    () => phone.messages.filter((m) => m.sender === 'them' && !m.read).length,
    [phone.messages]
  );
  const unreadNotifCount = useMemo(
    () => phone.notifications.filter((n) => !n.read).length,
    [phone.notifications]
  );

  const startOutgoingCall = (contact: PhoneContact) => {
    setCallTarget(contact);
    setCallStatus('connected');
    setCallSeconds(0);
    if (contact.isDefne) {
      setCallLines([
        `“Alo Cemil! İyi ki aradın.”`,
        defne.stage === 'sevgili'
          ? '“Seni özlemiştim. Müsait olduğunda buluşalım mı?”'
          : '“Sahaf sakin bugün, birazdan parkta yürüyüşe çıkacağım.”',
      ]);
    } else if (contact.isTaxi) {
      setCallLines([
        '“Buyur Cemil, ben Şoför Ahmet.”',
        '“Motorlu taksi işi istersen durağa uğra, sıcak müşteri var.”',
      ]);
    } else {
      setCallLines([
        `“Alo, buyur ${contact.name} dinliyor.”`,
        '“Mahallede işlerin rast gitsin kardeşim!”',
      ]);
    }
    setApp('call');
  };

  const endCall = () => {
    if (callTarget) {
      onRecordCall(
        callTarget.id,
        callTarget.name,
        incomingCall ? (callStatus === 'connected' ? 'incoming' : 'missed') : 'outgoing',
        callSeconds
      );
    }
    onClearIncomingCall();
    setCallStatus('idle');
    setCallSeconds(0);
    setCallTarget(null);
    setApp('home');
  };

  const handleOpenThread = (contactId: string) => {
    setSelectedContactId(contactId);
    onMarkThreadRead(contactId);
    setApp('messages');
  };

  const activeContact = selectedContactId
    ? phone.contacts.find((c) => c.id === selectedContactId) ?? null
    : null;
  const threadMessages = useMemo(
    () =>
      selectedContactId
        ? phone.messages.filter((m) => m.contactId === selectedContactId)
        : [],
    [phone.messages, selectedContactId]
  );

  const handleSend = () => {
    if (!selectedContactId || !draft.trim()) return;
    onSendMessage(selectedContactId, draft.trim());
    setDraft('');
  };

  const fmtCall = (sec: number) =>
    `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;

  // Map coordinate transform (-260..260 -> 0..240)
  const mapToSvg = (wx: number, wz: number) => ({
    sx: Math.max(8, Math.min(232, ((wx + 250) / 500) * 240)),
    sy: Math.max(8, Math.min(232, ((wz + 250) / 450) * 240)),
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-3 sm:p-4">
      {/* Smartphone Frame — compositor-friendly surface, zero backdrop-blur over WebGL */}
      <div className="relative flex h-[min(680px,92vh)] w-full max-w-[360px] flex-col overflow-hidden rounded-[36px] border-[6px] border-slate-800 bg-slate-950 text-slate-100 shadow-2xl transition-transform duration-200 ease-out scale-100">
        {/* Status Bar */}
        <div className="flex items-center justify-between bg-slate-950 px-5 pt-2.5 pb-1.5 text-[11px] font-bold text-slate-300">
          <span className="tabular-nums">{timeLabel}</span>
          <div className="h-4 w-20 rounded-full bg-slate-900 border border-white/10" />
          <div className="flex items-center gap-1.5">
            <span>Gün {dayNumber}</span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Telefonu Kapat"
              className="ml-1 flex h-6 w-6 items-center justify-center rounded-full bg-slate-800 text-slate-200 hover:bg-slate-700 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Screen Body */}
        <div className="flex-1 overflow-y-auto px-3.5 py-2.5">
          {/* App Header when inside an app */}
          {app !== 'home' && app !== 'call' && (
            <div className="mb-3 flex items-center justify-between border-b border-white/10 pb-2">
              <button
                type="button"
                onClick={() => {
                  if (app === 'messages' && selectedContactId) {
                    setSelectedContactId(null);
                  } else if (app === 'gallery' && selectedPhoto) {
                    setSelectedPhoto(null);
                  } else {
                    setApp('home');
                  }
                }}
                className="flex min-h-[36px] items-center gap-1 rounded-xl bg-slate-900 px-2.5 text-xs font-bold text-slate-200 hover:bg-slate-800 cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" /> Geri
              </button>
              <div className="text-sm font-extrabold text-white">
                {app === 'messages'
                  ? activeContact
                    ? activeContact.name
                    : 'Mesajlar'
                  : app === 'contacts'
                  ? 'Rehber'
                  : app === 'map'
                  ? 'Mahalle Haritası'
                  : app === 'gallery'
                  ? 'Galeri'
                  : app === 'bank'
                  ? 'Mahalle Bank'
                  : 'Bildirimler'}
              </div>
              <div className="w-14" />
            </div>
          )}

          {/* HOME SCREEN */}
          {app === 'home' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-emerald-500/25 bg-slate-900 p-4">
                <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                  Mahalle Cep
                </div>
                <div className="mt-1 tabular-nums text-3xl font-black text-white">{timeLabel}</div>
                <div className="mt-1 flex items-center justify-between text-xs text-slate-400">
                  <span>
                    {hud.seasonLabel ? `${hud.seasonLabel} • ` : ''}
                    {hud.weatherLabel} • Gün {dayNumber}
                  </span>
                  <span className="tabular-nums font-bold text-emerald-400">{money.toLocaleString('tr-TR')} TL</span>
                </div>
                {hud.activeEventLabel && (
                  <div className="mt-2 rounded-lg border border-amber-400/25 bg-amber-500/10 px-2.5 py-1 text-[10px] font-bold text-amber-300">
                    {hud.activeEventLabel}
                  </div>
                )}
              </div>

              {defne.hasPhoneNumber && (
                <button
                  type="button"
                  onClick={() => handleOpenThread('defne')}
                  className="flex w-full items-center gap-3 rounded-2xl border border-emerald-500/35 bg-emerald-950/50 p-3 text-left hover:bg-emerald-900/50 cursor-pointer"
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-600 font-black text-amber-100">
                    D
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 text-sm font-bold text-white">
                      Defne <Heart className="h-3.5 w-3.5 text-emerald-400" />
                    </div>
                    <div className="truncate text-xs text-emerald-200/80">
                      {DEFNE_PROFILE.stageLabels[defne.stage]} • {defne.score}/100
                    </div>
                  </div>
                  <span className="text-xs font-bold text-emerald-300">Yaz</span>
                </button>
              )}

              <div className="grid grid-cols-3 gap-3">
                {[
                  { id: 'messages' as PhoneApp, label: 'Mesajlar', icon: MessageSquare, color: 'bg-sky-600', badge: unreadMsgCount, action: () => setApp('messages') },
                  { id: 'contacts' as PhoneApp, label: 'Rehber', icon: UserRound, color: 'bg-emerald-600', badge: 0, action: () => setApp('contacts') },
                  { id: 'map' as PhoneApp, label: 'Harita', icon: MapIcon, color: 'bg-amber-600', badge: 0, action: () => setApp('map') },
                  { id: 'gallery' as PhoneApp, label: 'Galeri', icon: Camera, color: 'bg-indigo-600', badge: 0, action: () => setApp('gallery') },
                  { id: 'bank' as PhoneApp, label: 'Banka', icon: Landmark, color: 'bg-teal-600', badge: 0, action: () => setApp('bank') },
                  { id: 'notifications' as PhoneApp, label: 'Bildirim', icon: Bell, color: 'bg-rose-600', badge: unreadNotifCount, action: () => setApp('notifications') },
                  { id: 'social' as PhoneApp, label: 'Sosyal', icon: Newspaper, color: 'bg-fuchsia-600', badge: 0, action: () => setApp('social') },
                  ...(onOpenEmpire
                    ? [{ id: 'empire' as const, label: 'Yönetim', icon: Building2, color: 'bg-orange-600', badge: 0, action: onOpenEmpire }]
                    : []),
                  ...(onOpenActivities
                    ? [{ id: 'activities' as const, label: 'Aktivite', icon: Fish, color: 'bg-cyan-600', badge: 0, action: onOpenActivities }]
                    : []),
                ].map((tile) => {
                  const Icon = tile.icon;
                  return (
                    <button
                      key={tile.id}
                      type="button"
                      onClick={tile.action}
                      className="flex flex-col items-center gap-1.5 rounded-2xl p-2 hover:bg-slate-900 active:scale-95 transition cursor-pointer"
                    >
                      <div className={`relative flex h-14 w-14 items-center justify-center rounded-2xl ${tile.color} text-white shadow-lg`}>
                        <Icon className="h-6 w-6" />
                        {tile.badge > 0 && (
                          <span className="absolute -top-1.5 -right-1.5 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-black text-white">
                            {tile.badge}
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] font-bold text-slate-200">{tile.label}</span>
                    </button>
                  );
                })}
              </div>

              {hud.motoTaxi && (
                <div className="rounded-2xl border border-amber-500/40 bg-amber-500/15 p-3 text-xs">
                  <div className="font-extrabold text-amber-300">
                    Aktif Taksi • {hud.motoTaxi.phase === 'pickup' ? 'Müşteriyi Al' : 'Hedefe Götür'}
                  </div>
                  <div className="mt-0.5 text-slate-100">
                    {hud.motoTaxi.customerName} → {hud.motoTaxi.destLabel} ({hud.motoTaxi.distanceM} m • {hud.motoTaxi.fare} TL)
                  </div>
                </div>
              )}
            </div>
          )}

          {/* MESSAGES APP */}
          {app === 'messages' && !selectedContactId && (
            <div className="space-y-2">
              {phone.contacts.map((c) => {
                const msgs = phone.messages.filter((m) => m.contactId === c.id);
                const last = msgs[msgs.length - 1];
                const unread = msgs.filter((m) => m.sender === 'them' && !m.read).length;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => handleOpenThread(c.id)}
                    className="flex w-full min-h-[56px] items-center gap-3 rounded-2xl border border-white/10 bg-slate-900 p-3 text-left hover:bg-slate-800 cursor-pointer"
                  >
                    <div
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full font-black text-white"
                      style={{ backgroundColor: c.avatarColor }}
                    >
                      {c.name[0]}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-bold text-white">{c.name}</span>
                        {last && <span className="text-[10px] text-slate-400">{last.timeLabel}</span>}
                      </div>
                      <div className="truncate text-xs text-slate-400">
                        {last ? last.text : 'Sohbet başlatmak için dokun'}
                      </div>
                    </div>
                    {unread > 0 && (
                      <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-sky-500 px-1 text-[10px] font-black text-slate-950">
                        {unread}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {app === 'messages' && selectedContactId && (
            <div className="flex h-[calc(100%-52px)] flex-col gap-2">
              <div className="flex-1 space-y-2 overflow-y-auto pr-1">
                {threadMessages.length === 0 && (
                  <div className="py-8 text-center text-xs text-slate-500">Henüz mesaj yok.</div>
                )}
                {threadMessages.map((m) => (
                  <div
                    key={m.id}
                    className={`flex flex-col ${m.sender === 'me' ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-xs leading-relaxed ${
                        m.sender === 'me'
                          ? 'bg-emerald-600 text-white'
                          : 'border border-white/10 bg-slate-800 text-slate-100'
                      }`}
                    >
                      {m.text}
                    </div>
                    <span className="mt-0.5 px-1 text-[9px] text-slate-500">{m.timeLabel}</span>
                  </div>
                ))}
              </div>

              {activeContact?.isDefne && (
                <div className="flex flex-wrap gap-1.5">
                  {DEFNE_PROFILE.quickReplies.slice(0, 2).map((qr) => (
                    <button
                      key={qr}
                      type="button"
                      onClick={() => onSendMessage(selectedContactId, qr)}
                      className="rounded-lg border border-emerald-500/30 bg-emerald-950/60 px-2 py-1 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-900 cursor-pointer"
                    >
                      {qr}
                    </button>
                  ))}
                </div>
              )}

              <div className="flex items-center gap-2 pt-1">
                <input
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSend();
                  }}
                  placeholder="Mesaj yaz..."
                  className="h-11 flex-1 rounded-xl border border-white/15 bg-slate-900 px-3 text-xs text-white placeholder-slate-500 outline-none focus:border-emerald-400"
                />
                <button
                  type="button"
                  onClick={handleSend}
                  aria-label="Gönder"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-500 text-slate-950 hover:bg-emerald-400 cursor-pointer"
                >
                  <Send className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {/* CONTACTS APP */}
          {app === 'contacts' && (
            <div className="space-y-2.5">
              {phone.contacts.map((c) => (
                <div
                  key={c.id}
                  className="flex items-center gap-3 rounded-2xl border border-white/10 bg-slate-900 p-3"
                >
                  <div
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full font-black text-white"
                    style={{ backgroundColor: c.avatarColor }}
                  >
                    {c.name[0]}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-bold text-white">{c.name}</div>
                    <div className="text-[11px] text-slate-400">{c.role} • {c.number}</div>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleOpenThread(c.id)}
                      aria-label="Mesaj Gönder"
                      className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-500/20 text-sky-300 hover:bg-sky-500/30 cursor-pointer"
                    >
                      <MessageSquare className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => startOutgoingCall(c)}
                      aria-label="Ara"
                      className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30 cursor-pointer"
                    >
                      <Phone className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
              {phone.recentCalls.length > 0 && (
                <div className="pt-2">
                  <div className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Son Aramalar
                  </div>
                  <div className="space-y-1.5">
                    {phone.recentCalls.slice(0, 6).map((rc) => (
                      <div
                        key={rc.id}
                        className="flex items-center justify-between rounded-xl border border-white/10 bg-slate-900/70 px-3 py-2 text-xs"
                      >
                        <span className="font-semibold text-white">{rc.name}</span>
                        <span className="tabular-nums text-slate-400">
                          {rc.direction === 'missed' ? 'Cevapsız' : fmtCall(rc.durationSec)} • {rc.timeLabel}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* CALL SCREEN */}
          {app === 'call' && callTarget && (
            <div className="flex h-full flex-col items-center justify-between py-6 text-center">
              <div className="space-y-2">
                <div
                  className="mx-auto flex h-24 w-24 items-center justify-center rounded-full text-4xl font-black text-white shadow-xl"
                  style={{ backgroundColor: callTarget.avatarColor }}
                >
                  {callTarget.name[0]}
                </div>
                <div className="pt-2 text-2xl font-black text-white">{callTarget.name}</div>
                <div className="text-xs text-slate-400">{callTarget.number}</div>
                <div className="tabular-nums text-sm font-bold text-emerald-400">
                  {callStatus === 'ringing' ? 'Gelen Arama...' : fmtCall(callSeconds)}
                </div>
              </div>

              {callStatus === 'connected' && (
                <div className="w-full space-y-2 rounded-2xl border border-white/10 bg-slate-900 p-4 text-left text-xs leading-relaxed text-slate-100">
                  {callLines.map((line, i) => (
                    <p key={i}>{line}</p>
                  ))}
                </div>
              )}

              <div className="flex items-center gap-6">
                {callStatus === 'ringing' && (
                  <button
                    type="button"
                    onClick={() => setCallStatus('connected')}
                    aria-label="Cevapla"
                    className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500 text-slate-950 shadow-lg hover:bg-emerald-400 cursor-pointer"
                  >
                    <PhoneCall className="h-7 w-7" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={endCall}
                  aria-label="Kapat"
                  className="flex h-16 w-16 items-center justify-center rounded-full bg-rose-500 text-white shadow-lg hover:bg-rose-400 cursor-pointer"
                >
                  <PhoneOff className="h-7 w-7" />
                </button>
              </div>
            </div>
          )}

          {/* MAP APP */}
          {app === 'map' && (
            <div className="space-y-3">
              <div className="overflow-hidden rounded-2xl border border-white/15 bg-slate-900">
                <svg viewBox="0 0 240 240" className="h-56 w-full">
                  <rect width="240" height="240" fill="#0f172a" />
                  {/* Main Roads */}
                  <line x1="120" y1="0" x2="120" y2="240" stroke="#334155" strokeWidth="5" />
                  <line x1="0" y1="133" x2="240" y2="133" stroke="#334155" strokeWidth="5" />
                  <line x1="0" y1="73" x2="240" y2="73" stroke="#1e293b" strokeWidth="3" />
                  <rect x="0" y="210" width="240" height="30" fill="#0c4a6e" />
                  {/* Zones */}
                  {DISCOVERY_ZONES.slice(0, 8).map((z) => {
                    const p = mapToSvg(z.x, z.z);
                    return <circle key={z.id} cx={p.sx} cy={p.sy} r={3} fill="#475569" />;
                  })}
                  {/* Defne Marker */}
                  {hud.defnePos && (() => {
                    const p = mapToSvg(hud.defnePos.x, hud.defnePos.z);
                    return (
                      <g>
                        <circle cx={p.sx} cy={p.sy} r={6} fill="#10b981" stroke="#fff" strokeWidth="1.5" />
                        <text x={p.sx + 8} y={p.sy + 3} fontSize="8" fill="#6ee7b7" fontWeight="bold">Defne</text>
                      </g>
                    );
                  })()}
                  {/* Active Taxi Marker */}
                  {hud.motoTaxi && (() => {
                    const p = mapToSvg(hud.motoTaxi.targetPos.x, hud.motoTaxi.targetPos.z);
                    return (
                      <g>
                        <circle cx={p.sx} cy={p.sy} r={6.5} fill="#facc15" stroke="#000" strokeWidth="1.5" />
                        <text x={p.sx + 8} y={p.sy + 3} fontSize="8" fill="#fde047" fontWeight="bold">Taksi</text>
                      </g>
                    );
                  })()}
                  {/* Custom Waypoint */}
                  {hud.customWaypoint && (() => {
                    const p = mapToSvg(hud.customWaypoint.x, hud.customWaypoint.z);
                    return <circle cx={p.sx} cy={p.sy} r={5} fill="#38bdf8" stroke="#fff" strokeWidth="1.2" />;
                  })()}
                  {/* Player Marker */}
                  {(() => {
                    const p = mapToSvg(hud.playerPos.x, hud.playerPos.z);
                    return <circle cx={p.sx} cy={p.sy} r={5} fill="#f43f5e" stroke="#fff" strokeWidth="1.8" />;
                  })()}
                </svg>
              </div>

              <div className="space-y-1.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Hızlı Hedef Seç
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => onSetWaypoint(DEFNE_PROFILE.homePos.x, DEFNE_PROFILE.homePos.z, 'Defne (Sahaf)')}
                    className="min-h-[38px] rounded-xl border border-emerald-500/30 bg-emerald-950/50 px-2 text-xs font-bold text-emerald-200 hover:bg-emerald-900/60 cursor-pointer"
                  >
                    Defne (Sahaf)
                  </button>
                  {MOTO_TAXI_SPOTS.slice(0, 5).map((sp) => (
                    <button
                      key={sp.id}
                      type="button"
                      onClick={() => onSetWaypoint(sp.x, sp.z, sp.label)}
                      className="min-h-[38px] truncate rounded-xl border border-white/10 bg-slate-900 px-2 text-xs font-semibold text-slate-200 hover:bg-slate-800 cursor-pointer"
                    >
                      {sp.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* GALLERY APP */}
          {app === 'gallery' && !selectedPhoto && (
            <div className="space-y-3">
              <button
                type="button"
                onClick={onCapturePhoto}
                className="flex w-full min-h-[46px] items-center justify-center gap-2 rounded-2xl bg-indigo-500 text-sm font-extrabold text-white hover:bg-indigo-400 cursor-pointer"
              >
                <Camera className="h-4 w-4" /> Canlı Fotoğraf Çek
              </button>
              {phone.gallery.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500">
                  Henüz fotoğraf yok. Yukarıdan mahalleden bir kare çekebilirsin!
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  {phone.gallery.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedPhoto(item)}
                      className="overflow-hidden rounded-xl border border-white/15 bg-slate-900 text-left cursor-pointer"
                    >
                      <img src={item.dataUrl} alt={item.caption} className="h-24 w-full object-cover" />
                      <div className="px-2 py-1 text-[10px] font-semibold text-slate-300 truncate">
                        {item.timeLabel} • {item.caption}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {app === 'gallery' && selectedPhoto && (
            <div className="space-y-3">
              <img
                src={selectedPhoto.dataUrl}
                alt={selectedPhoto.caption}
                className="w-full rounded-2xl border border-white/15"
              />
              <div className="text-xs text-slate-300">{selectedPhoto.caption} • {selectedPhoto.timeLabel}</div>
              <div className="grid grid-cols-2 gap-2">
                <a
                  href={selectedPhoto.dataUrl}
                  download={`mahalle_${selectedPhoto.id}.jpg`}
                  className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-sky-600 text-xs font-bold text-white hover:bg-sky-500"
                >
                  <Download className="h-4 w-4" /> İndir
                </a>
                <button
                  type="button"
                  onClick={() => {
                    onDeletePhoto(selectedPhoto.id);
                    setSelectedPhoto(null);
                  }}
                  className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-rose-600/80 text-xs font-bold text-white hover:bg-rose-500 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" /> Sil
                </button>
              </div>
            </div>
          )}

          {/* BANK APP */}
          {app === 'bank' && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-2xl border border-white/10 bg-slate-900 p-3">
                  <div className="text-[10px] uppercase text-slate-400">Cüzdan</div>
                  <div className="mt-0.5 tabular-nums text-lg font-black text-amber-400">
                    {money.toLocaleString('tr-TR')} TL
                  </div>
                </div>
                <div className="rounded-2xl border border-teal-500/30 bg-teal-950/50 p-3">
                  <div className="text-[10px] uppercase text-teal-300">Banka</div>
                  <div className="mt-0.5 tabular-nums text-lg font-black text-emerald-400">
                    {bankBalance.toLocaleString('tr-TR')} TL
                  </div>
                </div>
              </div>

              <div className="space-y-2 rounded-2xl border border-white/10 bg-slate-900 p-3">
                <div className="text-xs font-bold text-slate-200">Hızlı İşlem</div>
                <div className="flex gap-1.5">
                  {[100, 250, 500, 1000].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setBankAmount(String(amt))}
                      className="flex-1 rounded-lg border border-white/10 bg-slate-800 py-1.5 text-[11px] font-bold text-slate-200 hover:bg-slate-700 cursor-pointer"
                    >
                      {amt}
                    </button>
                  ))}
                </div>
                <input
                  type="number"
                  min={1}
                  value={bankAmount}
                  onChange={(e) => setBankAmount(e.target.value)}
                  className="h-10 w-full rounded-xl border border-white/15 bg-slate-950 px-3 text-sm tabular-nums text-white outline-none focus:border-teal-400"
                />
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const amt = Math.floor(Number(bankAmount));
                      if (amt > 0) onBankDeposit(amt);
                    }}
                    className="min-h-[42px] rounded-xl bg-teal-500 text-xs font-extrabold text-slate-950 hover:bg-teal-400 cursor-pointer"
                  >
                    Yatır
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const amt = Math.floor(Number(bankAmount));
                      if (amt > 0) onBankWithdraw(amt);
                    }}
                    className="min-h-[42px] rounded-xl border border-amber-400/40 bg-amber-500/20 text-xs font-extrabold text-amber-200 hover:bg-amber-500/30 cursor-pointer"
                  >
                    Çek
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Hesap Hareketleri
                </div>
                {phone.bankTransactions.slice(0, 8).map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center justify-between rounded-xl border border-white/10 bg-slate-900 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-white">{t.note}</div>
                      <div className="text-[10px] text-slate-500">{t.timeLabel}</div>
                    </div>
                    <div
                      className={`tabular-nums font-extrabold ${
                        t.kind === 'withdraw' ? 'text-amber-400' : 'text-emerald-400'
                      }`}
                    >
                      {t.kind === 'withdraw' ? '-' : '+'}
                      {t.amount} TL
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* NOTIFICATIONS APP */}
          {app === 'notifications' && (
            <div className="space-y-2.5">
              {unreadNotifCount > 0 && (
                <button
                  type="button"
                  onClick={onMarkAllNotifsRead}
                  className="flex w-full min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-slate-900 text-xs font-bold text-slate-200 hover:bg-slate-800 cursor-pointer"
                >
                  <Check className="h-3.5 w-3.5" /> Tümünü Okundu İşaretle
                </button>
              )}
              {phone.notifications.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500">Bildirim yok.</div>
              ) : (
                phone.notifications.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => {
                      if (n.kind === 'bank') setApp('bank');
                      else if (n.kind === 'taxi') setApp('map');
                      else if (n.kind === 'defne' && defne.hasPhoneNumber) handleOpenThread('defne');
                      else if (n.kind === 'message') setApp('messages');
                      else setApp('home');
                    }}
                    className={`w-full rounded-2xl border p-3 text-left text-xs transition hover:brightness-110 active:scale-[0.99] cursor-pointer ${
                      n.read
                        ? 'border-white/10 bg-slate-900/70 text-slate-300'
                        : 'border-sky-400/40 bg-sky-950/40 text-white'
                    }`}
                  >
                    <div className="flex items-center justify-between font-bold">
                      <span>{n.title}</span>
                      <span className="text-[10px] text-slate-400">{n.timeLabel}</span>
                    </div>
                    <p className="mt-1 text-slate-300">{n.body}</p>
                  </button>
                ))
              )}
            </div>
          )}

          {/* SOCIAL FEED APP */}
          {app === 'social' && (
            <div className="space-y-2.5">
              <div className="rounded-2xl border border-fuchsia-500/30 bg-fuchsia-950/30 p-3">
                <div className="text-[11px] font-black uppercase text-fuchsia-300">Mahalle Akışı</div>
                <p className="mt-0.5 text-xs text-slate-200">
                  {hud.activeEventLabel || 'Mahallede sakin bir gün yaşanıyor.'}
                </p>
              </div>
              {[
                { user: 'Hüseyin Usta', tag: '@sanayi', text: 'Bugün motor bakımlarında yoğunluk var. Yağmur öncesi lastiklere baktırın.' },
                { user: 'Kıraathane Cemil', tag: '@meydan', text: `Gün ${dayNumber}: Hava ${hud.weatherLabel.toLowerCase()}, çaylar taze demlendi!` },
                { user: 'Mahalle Gazetesi', tag: '@bulten', text: `${hud.seasonLabel ?? 'İlkbahar'} sezonuyla beraber sokak ekonomisi ve işletme gelirleri canlı.` },
                { user: 'Defne', tag: '@sahaf', text: 'Yeni romanlar geldi, uğramak istersen sahafın kapısı hep açık.' },
              ].map((post, idx) => (
                <div key={idx} className="rounded-2xl border border-white/10 bg-slate-900 p-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-white">{post.user}</span>
                    <span className="text-[10px] text-slate-500">{post.tag}</span>
                  </div>
                  <p className="mt-1 text-slate-300">{post.text}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Bottom Home Bar */}
        <div className="flex items-center justify-center bg-slate-950 py-2">
          <button
            type="button"
            onClick={() => (app === 'home' ? onClose() : setApp('home'))}
            aria-label="Ana Ekran"
            className="h-1.5 w-28 rounded-full bg-slate-700 hover:bg-slate-500 transition cursor-pointer"
          />
        </div>
      </div>
    </div>
  );
};
