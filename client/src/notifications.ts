import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { router } from 'expo-router';
import { Linking, Platform } from 'react-native';
import { api, request } from '@/api/client';
import { economy } from '@/api/economy';
import { tokenStorage } from '@/api/tokenStorage';
import { getSettings, settingsReady, subscribeSettings } from '@/settings';
import { strings } from '@/strings/he';
import { currentBuild } from '@/components/UpdatePrompt';

// Local reminders (daily challenge, streak, wheel, "we miss you"), rescheduled every time the app
// opens, plus the Expo push token so past opponents can invite the player to a duel.
const ASKED_KEY = 'trivitop_notif_asked';
const TOKEN_KEY = 'trivitop_push_token';
const native = Platform.OS !== 'web';

const at = (daysAhead: number, hour: number, minute = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  d.setHours(hour, minute, 0, 0);
  return d;
};

async function permitted() {
  const p = await Notifications.getPermissionsAsync();
  return p.granted;
}

let configured = false;
// Call once from the root layout.
export function setupNotifications() {
  if (!native || configured) return;
  configured = true;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
  });
  if (Platform.OS === 'android') {
    Notifications.setNotificationChannelAsync('default', {
      name: strings.channelReminders, importance: AndroidImportance.DEFAULT,
    }).catch(() => {});
    Notifications.setNotificationChannelAsync('duels', {
      name: strings.channelDuels, importance: AndroidImportance.HIGH, sound: 'default',
    }).catch(() => {});
  }
  // A tap on a notification opens its link: duel invites carry trivitop://invite/CODE,
  // update notices the Google Play page.
  const open = (r: Notifications.NotificationResponse | null) => {
    const data = r?.notification.request.content.data;
    const url = data?.url;
    if (typeof url !== 'string') return;
    if (data?.type === 'update') { Linking.openURL(url).catch(() => {}); return; }
    const code = url.match(/invite\/([A-Z2-9]{6})/)?.[1];
    if (code) router.push({ pathname: '/invite/[code]', params: { code } });
  };
  Notifications.addNotificationResponseReceivedListener(open);
  const last = Notifications.getLastNotificationResponse();
  if (last) { setTimeout(() => open(last), 300); Notifications.clearLastNotificationResponse(); }

  // Switching notifications off stops the reminders and the duel invites.
  let enabled = getSettings().notifications;
  subscribeSettings(() => {
    const now = getSettings().notifications;
    if (now === enabled) return;
    enabled = now;
    if (now) enableNotifications().catch(() => {});
    else disableNotifications().catch(() => {});
  });
  settingsReady.then(() => { if (getSettings().notifications) registerPushToken().catch(() => {}); });
}

async function registerPushToken() {
  if (!(await permitted())) return;
  const projectId = Constants.expoConfig?.extra?.eas?.projectId;
  const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
  await api.savePushToken(token, currentBuild());
  await tokenStorage.set(TOKEN_KEY, token);
}

// Asks the system permission once (after the first finished game), then registers.
export async function askNotificationsOnce() {
  if (!native || !getSettings().notifications) return;
  try {
    if (await tokenStorage.get(ASKED_KEY)) return;
    await tokenStorage.set(ASKED_KEY, '1');
    const r = await Notifications.requestPermissionsAsync();
    if (r.granted) await registerPushToken();
  } catch {
    // ignore
  }
}

// From the settings switch: returns false when the system blocks notifications for the app.
export async function enableNotifications(): Promise<boolean> {
  if (!native) return true;
  let ok = await permitted();
  if (!ok) ok = (await Notifications.requestPermissionsAsync()).granted;
  if (ok) await registerPushToken().catch(() => {});
  return ok;
}

async function disableNotifications() {
  await Notifications.cancelAllScheduledNotificationsAsync();
  const token = await tokenStorage.get(TOKEN_KEY);
  if (token) {
    await request('/api/me/push-token', { method: 'DELETE', body: { token } }).catch(() => {});
    await tokenStorage.remove(TOKEN_KEY);
  }
}

type ReminderState = { dailyPlayed: boolean; streak: number; wheelFree: boolean };

// Replaces every scheduled reminder for the coming days.
export async function scheduleReminders(s: ReminderState) {
  if (!native) return;
  try {
    await settingsReady;
    await Notifications.cancelAllScheduledNotificationsAsync();
    if (!getSettings().notifications || !(await permitted())) return;
    const now = Date.now();
    const plan: { date: Date; title: string; body: string }[] = [];
    if (!s.dailyPlayed) {
      plan.push(s.streak > 0
        ? { date: at(0, 20), title: strings.notifStreakTitle, body: strings.notifStreakBody(s.streak) }
        : { date: at(0, 18), title: strings.notifDailyTitle, body: strings.notifDailyBody });
    }
    plan.push({ date: at(1, 18), title: strings.notifDailyTitle, body: strings.notifDailyBody });
    if (s.wheelFree) plan.push({ date: at(0, 12), title: strings.notifWheelTitle, body: strings.notifWheelBody });
    else plan.push({ date: at(1, 10), title: strings.notifWheelTitle, body: strings.notifWheelBody });
    plan.push({ date: at(4, 19), title: strings.notifMissTitle, body: strings.notifMissBody });
    for (const p of plan.filter(x => x.date.getTime() > now + 60_000)) {
      await Notifications.scheduleNotificationAsync({
        content: { title: p.title, body: p.body },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: p.date, channelId: 'default' },
      });
    }
  } catch {
    // reminders are best effort
  }
}

let lastRefresh = 0;
// Called when the home screen shows: reads the day's state and reschedules (at most once a minute).
export function refreshReminders() {
  if (!native || Date.now() - lastRefresh < 60_000) return;
  lastRefresh = Date.now();
  Promise.all([api.dailyStatus(), economy.getWheel()])
    .then(([d, w]) => scheduleReminders({ dailyPlayed: d.played, streak: d.streak, wheelFree: w.freeAvailable }))
    .catch(() => {});
}
