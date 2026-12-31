package com.vocallogic.sumgyeol;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;

import java.util.Calendar;
import java.util.Locale;

/**
 * 하루 한 번 연습 알림. 서버 없이 폰 안에서만 돈다.
 * 다음 하루치만 걸고, 울릴 때 "켜져 있나 · 오늘 연습했나 · 이미 울렸나 · 너무 늦었나"를 본 뒤 다음 날을 다시 건다.
 * 연습 기록과는 다른 저장 칸(reminder)을 써서 기록을 건드리지 않는다.
 */
final class Reminder {
    static final String FIRE = "com.vocallogic.sumgyeol.REMINDER";
    static final String CHANNEL = "reminder";
    static final int ID = 7001;
    /** 폰이 꺼져 있던 동안 지나간 알림은 이만큼 늦었으면 띄우지 않는다 */
    static final long LATE_MS = 3 * 60 * 60 * 1000L;

    static final String[] MESSAGES = {
        "오늘 숨 한 번 고르고 갈까요?",
        "잠깐 쉬어 가는 시간이에요. 천천히 숨 쉬어 봐요.",
        "세 번만 천천히 숨 쉬어도 좋아요.",
        "편한 자세로 앉아 길게 내쉬어 볼까요?",
    };

    private Reminder() {}

    /* ---------- 계산(시험: ReminderTest) ---------- */
    static String day(long ms) {
        Calendar c = Calendar.getInstance();
        c.setTimeInMillis(ms);
        return String.format(Locale.US, "%04d-%02d-%02d", c.get(Calendar.YEAR), c.get(Calendar.MONTH) + 1, c.get(Calendar.DAY_OF_MONTH));
    }

    /** 다음에 울릴 시각. 오늘 이미 연습했거나 울렸으면 내일 */
    static long next(long now, int hour, int minute, String practiced, String shown) {
        Calendar c = Calendar.getInstance();
        c.setTimeInMillis(now);
        c.set(Calendar.HOUR_OF_DAY, hour);
        c.set(Calendar.MINUTE, minute);
        c.set(Calendar.SECOND, 0);
        c.set(Calendar.MILLISECOND, 0);
        String today = day(now);
        if (c.getTimeInMillis() <= now || today.equals(practiced) || today.equals(shown)) {
            c.add(Calendar.DAY_OF_MONTH, 1);
            // 여름 시간제로 시각이 밀렸을 수 있어 다시 맞춘다
            c.set(Calendar.HOUR_OF_DAY, hour);
            c.set(Calendar.MINUTE, minute);
        }
        return c.getTimeInMillis();
    }

    /** 지금 띄워도 되나. planned = 원래 울리기로 한 시각 */
    static boolean due(long now, long planned, String practiced, String shown) {
        if (planned <= 0 || now < planned || now - planned > LATE_MS) return false;
        String d = day(planned), today = day(now);
        return !d.equals(practiced) && !today.equals(practiced) && !d.equals(shown) && !today.equals(shown);
    }

    /* ---------- 저장 ---------- */
    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("reminder", Context.MODE_PRIVATE); }
    static boolean isOn(Context c) { return prefs(c).getBoolean("on", false); }
    static int hour(Context c) { return prefs(c).getInt("hour", 20); }
    static int minute(Context c) { return prefs(c).getInt("minute", 0); }

    static void set(Context c, boolean on, int hour, int minute) {
        prefs(c).edit().putBoolean("on", on).putInt("hour", hour).putInt("minute", minute).commit();
        arm(c);
        if (!on) NotificationManagerCompat.from(c).cancel(ID);
    }

    /** 오늘 연습했다: 오늘은 울리지 않고, 떠 있던 알림은 지운다 */
    static void practiced(Context c) {
        prefs(c).edit().putString("practiced", day(System.currentTimeMillis())).commit();
        NotificationManagerCompat.from(c).cancel(ID);
        arm(c);
    }

    static boolean allowed(Context c) {
        if (!NotificationManagerCompat.from(c).areNotificationsEnabled()) return false;
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return true;
        NotificationChannel ch = c.getSystemService(NotificationManager.class).getNotificationChannel(CHANNEL);
        return ch == null || ch.getImportance() != NotificationManager.IMPORTANCE_NONE;
    }

    /* ---------- 알람 ---------- */
    private static PendingIntent alarm(Context c, int id) {
        Intent i = new Intent(c, ReminderReceiver.class).setAction(FIRE);
        return PendingIntent.getBroadcast(c, id, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** 다음 알람을 (다시) 건다. 꺼져 있으면 지운다. 돌려주는 값: 다음 시각(꺼져 있으면 0) */
    static long arm(Context c) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        SharedPreferences p = prefs(c);
        if (!isOn(c)) {
            am.cancel(alarm(c, ID));
            am.cancel(alarm(c, ID + 1));
            p.edit().remove("planned").commit();
            return 0;
        }
        long at = next(System.currentTimeMillis(), hour(c), minute(c), p.getString("practiced", ""), p.getString("shown", ""));
        p.edit().putLong("planned", at).commit();
        // 둘 다 정확한 시각 권한이 필요 없다. 앞은 10분 안에 울리지만 깊은 절전 중에는 미뤄지고,
        // 뒤는 절전 중에도 울리지만 1시간까지 늦을 수 있다. 먼저 온 쪽이 띄우고 둘 다 다음 날로 다시 건다
        am.setWindow(AlarmManager.RTC_WAKEUP, at, 10 * 60 * 1000L, alarm(c, ID));
        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, alarm(c, ID + 1));
        return at;
    }

    static void fire(Context c) {
        SharedPreferences p = prefs(c);
        long now = System.currentTimeMillis();
        if (isOn(c) && allowed(c) && due(now, p.getLong("planned", 0), p.getString("practiced", ""), p.getString("shown", ""))) {
            show(c, now);
            p.edit().putString("shown", day(now)).commit();
        }
        arm(c);
    }

    private static void show(Context c, long now) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel ch = new NotificationChannel(CHANNEL, "연습 알림", NotificationManager.IMPORTANCE_DEFAULT);
            ch.setDescription("하루 한 번, 정한 시각에 알려 드려요");
            c.getSystemService(NotificationManager.class).createNotificationChannel(ch);
        }
        Calendar cal = Calendar.getInstance();
        cal.setTimeInMillis(now);
        String text = MESSAGES[cal.get(Calendar.DAY_OF_YEAR) % MESSAGES.length];
        Intent open = new Intent(c, MainActivity.class).setAction(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        Notification n = new NotificationCompat.Builder(c, CHANNEL)
            .setSmallIcon(R.drawable.ic_stat_breath)
            .setColor(0xFFF97F34)
            .setContentTitle("숨결")
            .setContentText(text)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(text))
            .setCategory(NotificationCompat.CATEGORY_REMINDER)
            .setAutoCancel(true)
            .setContentIntent(PendingIntent.getActivity(c, ID, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE))
            .build();
        try { NotificationManagerCompat.from(c).notify(ID, n); } catch (SecurityException e) { /* 그 사이 권한이 꺼짐 */ }
    }
}
