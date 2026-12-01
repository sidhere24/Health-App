import { useState } from 'react';
import { Bell, CheckCheck, Clock, Droplets, Sparkles, Utensils } from 'lucide-react';
import type { AuthUserSummary, ServerNotification } from '../../services/apiClient';
import type { DayOfWeek } from '../../types/nutrition';

interface NotificationsViewProps {
  authUser: AuthUserSummary | null;
  notifications: ServerNotification[];
  selectedDay: DayOfWeek;
  hydrationGlasses: number;
  hydrationTarget: number;
  onMarkRead: (id: string) => Promise<void>;
  onMarkAllRead: () => Promise<void>;
  onOpenAuthModal: () => void;
  onJumpToOverview: () => void;
  onJumpToWeekly: () => void;
}

export function NotificationsView({
  authUser,
  notifications,
  selectedDay,
  hydrationGlasses,
  hydrationTarget,
  onMarkRead,
  onMarkAllRead,
  onOpenAuthModal,
  onJumpToOverview,
  onJumpToWeekly,
}: NotificationsViewProps) {
  const unreadCount = notifications.filter((n) => !n.read).length;
  const [prefs, setPrefs] = useState({
    hydrationNudges: true,
    prepReminders: true,
    mealLogWindow: true,
    quietHoursEnabled: true,
  });

  const togglePref = (key: keyof typeof prefs) => {
    setPrefs((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <section className="card bg-base-200 border border-base-content/10 shadow-xs">
        <div className="card-body p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-primary" />
              <h2 className="font-display text-xl font-bold">Notifications &amp; Daily Reminders</h2>
              {unreadCount > 0 && (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-primary text-primary-content text-xs font-medium shrink-0">
                  {unreadCount} unread
                </span>
              )}
            </div>
            <p className="text-sm text-base-content/70">
              Hydration nudges, batch-prep checkpoints, and account sync notices.
            </p>
          </div>

          {authUser && unreadCount > 0 && (
            <button
              type="button"
              onClick={() => void onMarkAllRead()}
              className="btn btn-outline btn-sm min-h-[40px] gap-1.5 self-start sm:self-center"
            >
              <CheckCheck className="w-4 h-4" />
              <span>Mark All Read</span>
            </button>
          )}
        </div>
      </section>

      {/* Proactive Local Wellness Reminders */}
      <section className="space-y-3">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-base-content/55 px-1">
          Live Wellness Checkpoints
        </h3>

        <div className="card bg-base-200 border border-base-content/10 shadow-xs">
          <div className="card-body p-4 sm:p-5 flex flex-row items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-info/15 text-info shrink-0">
                <Droplets className="w-4 h-4" />
              </div>
              <div>
                <div className="text-sm font-semibold">
                  {selectedDay} Hydration: {hydrationGlasses} / {hydrationTarget} glasses
                </div>
                <p className="text-xs text-base-content/70 mt-0.5">
                  {hydrationGlasses >= hydrationTarget
                    ? 'Daily hydration goal reached cleanly.'
                    : `${hydrationTarget - hydrationGlasses} more glasses recommended based on weight & activity.`}
                </p>
              </div>
            </div>
            <button type="button" onClick={onJumpToOverview} className="btn btn-soft btn-xs min-h-[36px]">
              Open Tracker
            </button>
          </div>
        </div>

        <div className="card bg-base-200 border border-base-content/10 shadow-xs">
          <div className="card-body p-4 sm:p-5 flex flex-row items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-primary/12 text-primary shrink-0">
                <Utensils className="w-4 h-4" />
              </div>
              <div>
                <div className="text-sm font-semibold">Sunday &amp; Wednesday Batch Prep Ready</div>
                <p className="text-xs text-base-content/70 mt-0.5">
                  Review your 75-minute Sunday base prep and mid-week fresh refresh tasks.
                </p>
              </div>
            </div>
            <button type="button" onClick={onJumpToWeekly} className="btn btn-soft btn-xs min-h-[36px]">
              View Prep
            </button>
          </div>
        </div>
      </section>

      {/* Account Notifications Feed */}
      <section className="space-y-3">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-base-content/55 px-1">
          Account Feed
        </h3>

        {!authUser ? (
          <div className="alert bg-base-200 border border-base-content/10">
            <Sparkles className="w-4 h-4 text-primary shrink-0" />
            <span className="text-xs sm:text-sm">
              Sign in to enable synced notifications, push scheduling, and account activity alerts across Web and Mobile.
            </span>
            <button type="button" onClick={onOpenAuthModal} className="btn btn-primary btn-xs">
              Sign In
            </button>
          </div>
        ) : notifications.length === 0 ? (
          <div className="card bg-base-200 border border-base-content/10 p-6 text-center text-sm text-base-content/60">
            You are all caught up — no account alerts yet.
          </div>
        ) : (
          <div className="space-y-2.5">
            {notifications.map((item) => (
              <div
                key={item.id}
                className={`card border transition-colors ${
                  item.read
                    ? 'bg-base-200/70 border-base-content/10'
                    : 'bg-base-200 border-primary/35 shadow-xs'
                }`}
              >
                <div className="card-body p-4 flex flex-row items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      {!item.read && <span className="w-2 h-2 rounded-full bg-primary" />}
                      <h4 className="text-sm font-semibold">{item.title}</h4>
                      <span className="badge badge-ghost badge-xs uppercase">{item.kind}</span>
                    </div>
                    <p className="text-xs text-base-content/75 leading-relaxed">{item.body}</p>
                    <p className="text-[11px] text-base-content/45 font-mono">
                      {new Date(item.createdAt).toLocaleString()}
                    </p>
                  </div>

                  {!item.read && (
                    <button
                      type="button"
                      onClick={() => void onMarkRead(item.id)}
                      className="btn btn-ghost btn-xs shrink-0"
                    >
                      Mark read
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Quiet Hours & Scheduled Reminder Controls */}
      <section className="card bg-base-200 border border-base-content/10 shadow-xs">
        <div className="card-body p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-primary" />
            <h3 className="font-display text-sm sm:text-base font-bold">
              Reminder Schedule &amp; Quiet Hours
            </h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {(
              [
                { key: 'hydrationNudges', label: 'Hydration Window Nudges' },
                { key: 'prepReminders', label: 'Sun / Wed Batch Prep Alerts' },
                { key: 'mealLogWindow', label: 'Evening Meal Log Check-in' },
                { key: 'quietHoursEnabled', label: 'Respect Night Quiet Hours (22:00–07:00)' },
              ] as const
            ).map((item) => (
              <label
                key={item.key}
                className="flex items-center justify-between gap-2 rounded-xl bg-base-100 border border-base-content/10 px-3.5 py-2.5 cursor-pointer"
              >
                <span className="text-xs font-medium text-base-content">{item.label}</span>
                <input
                  type="checkbox"
                  checked={prefs[item.key]}
                  onChange={() => togglePref(item.key)}
                  className="toggle toggle-primary toggle-sm"
                />
              </label>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
