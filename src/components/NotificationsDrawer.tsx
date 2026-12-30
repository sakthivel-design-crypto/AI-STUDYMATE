import React from 'react';
import {
  Award,
  Bell,
  BookOpen,
  CalendarClock,
  CheckCheck,
  ClipboardCheck,
  FileCheck2,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { AppNotification } from '../types';

function NotifIcon({ kind }: { kind: AppNotification['kind'] }) {
  switch (kind) {
    case 'assignment':
      return <ClipboardCheck className="w-4 h-4 text-[#1875AD] dark:text-[#87CEEB]" aria-hidden="true" />;
    case 'deadline':
      return <CalendarClock className="w-4 h-4 text-[#E63946]" aria-hidden="true" />;
    case 'grade':
    case 'feedback':
      return <FileCheck2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />;
    case 'achievement':
      return <Award className="w-4 h-4 text-amber-500" aria-hidden="true" />;
    case 'study':
    case 'revision':
      return <BookOpen className="w-4 h-4 text-[#1875AD] dark:text-[#87CEEB]" aria-hidden="true" />;
    default:
      return <Bell className="w-4 h-4 text-slate-500" aria-hidden="true" />;
  }
}

export const NotificationsDrawer: React.FC = () => {
  const {
    notificationsOpen,
    setNotificationsOpen,
    notifications,
    unreadNotificationsCount,
    markNotificationRead,
    markAllNotificationsRead,
    setView,
  } = useApp();

  if (!notificationsOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Notifications"
      className="no-print fixed inset-0 z-50 flex justify-end bg-slate-950/45 backdrop-blur-sm"
      onClick={() => setNotificationsOpen(false)}
    >
      <div
        className="w-full max-w-sm h-full border-l border-white/60 dark:border-slate-800 bg-white/95 dark:bg-[#0B1B2E]/95 backdrop-blur-2xl shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 h-16 border-b border-[#B8E3F5]/60 dark:border-slate-800">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Notifications
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {unreadNotificationsCount} unread
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {unreadNotificationsCount > 0 && (
              <button
                type="button"
                onClick={markAllNotificationsRead}
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold text-[#1875AD] dark:text-[#87CEEB] hover:bg-[#DDF3FF]/60 dark:hover:bg-slate-800"
              >
                <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
                Mark all read
              </button>
            )}
            <button
              type="button"
              onClick={() => setNotificationsOpen(false)}
              aria-label="Close notifications"
              className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
          {notifications.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <Bell className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" aria-hidden="true" />
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                You&apos;re all caught up
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Assignment updates, released grades, revision reminders, and achievements appear here.
              </p>
            </div>
          ) : (
            notifications.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => {
                  markNotificationRead(n.id);
                  if (n.targetView) {
                    setView(n.targetView);
                    setNotificationsOpen(false);
                  }
                }}
                className={`w-full text-left px-5 py-4 flex items-start gap-3 transition-colors hover:bg-[#DDF3FF]/35 dark:hover:bg-slate-800/60 ${
                  !n.read ? 'bg-[#DDF3FF]/25 dark:bg-[#87CEEB]/5' : ''
                }`}
              >
                <div className="w-8 h-8 shrink-0 rounded-xl bg-white dark:bg-slate-900 border border-[#B8E3F5]/70 dark:border-slate-700 flex items-center justify-center">
                  <NotifIcon kind={n.kind} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <p className={`text-xs ${!n.read ? 'font-bold text-slate-900 dark:text-white' : 'font-semibold text-slate-700 dark:text-slate-200'}`}>
                      {n.title}
                    </p>
                    {!n.read && <span className="w-2 h-2 mt-1 rounded-full bg-[#E63946] shrink-0" />}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {n.body}
                  </p>
                  <p className="mt-1 text-[10px] text-slate-400">
                    {new Date(n.createdAt).toLocaleString()}
                  </p>
                </div>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
