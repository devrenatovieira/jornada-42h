package app.zire.timer;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import java.time.Instant;
import java.time.ZoneId;

/**
 * Lembretes de saída por alarme do próprio Android: 10, 5, 2 e 1 minuto antes e na hora, sem internet e com o app fechado.
 * Só o próximo aviso fica agendado; ao tocar, ele agenda o seguinte.
 */
public final class ExitReminder extends BroadcastReceiver {
    private static final String ACTION_REMIND = "app.zire.timer.REMIND";
    private static final String CHANNEL = "exit";
    private static final int NOTIFICATION = 1;

    @Override
    public void onReceive(Context context, Intent intent) {
        // Os demais avisos do sistema (reinício, mudança de hora, atualização do app) só refazem o agendamento.
        if (ACTION_REMIND.equals(intent.getAction()) && isOn(context)) notifyExit(context);
        schedule(context);
    }

    static boolean isAllowed(Context context) {
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        createChannel(context);
        return manager.areNotificationsEnabled()
                && manager.getNotificationChannel(CHANNEL).getImportance() != NotificationManager.IMPORTANCE_NONE;
    }

    static boolean isOn(Context context) {
        return new ShiftStore(context).remindersOn() && isAllowed(context);
    }

    /** Agenda o próximo aviso da saída de hoje, ou cancela o que houver. Pode ser chamado à vontade. */
    static void schedule(Context context) {
        AlarmManager alarms = context.getSystemService(AlarmManager.class);
        PendingIntent remind = PendingIntent.getBroadcast(context, 0, new Intent(context, ExitReminder.class).setAction(ACTION_REMIND),
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Instant now = Instant.now();
        ZoneId zone = ZoneId.systemDefault();
        Shift shift = new ShiftStore(context).load();
        Instant next = isOn(context) ? shift.nextReminder(now, zone) : null;
        if (next == null) {
            alarms.cancel(remind);
            return;
        }
        long at = next.toEpochMilli();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            if (alarms.canScheduleExactAlarms()) alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, remind);
            else alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, remind);
        } else if (shift.minutesLeft(now, zone) > Shift.REMINDERS[0]) {
            alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, remind);
        } else {
            // Até o Android 11, com o aparelho parado, o alarme acima só toca a cada 9 minutos; o de despertador, sempre.
            alarms.setAlarmClock(new AlarmManager.AlarmClockInfo(at, openApp(context)), remind);
        }
    }

    /** A saída mudou: o aviso que está na tela fala do horário antigo. */
    static void clear(Context context) {
        context.getSystemService(NotificationManager.class).cancel(NOTIFICATION);
    }

    private static void notifyExit(Context context) {
        Shift shift = new ShiftStore(context).load();
        int left = shift.minutesLeft(Instant.now(), ZoneId.systemDefault());
        if (left > Shift.REMINDERS[0] || left < -Shift.MAX_LATE) return; // sem chegada hoje ou aparelho parado por muito tempo
        boolean over = left <= 0;
        String title = over
                ? context.getString(R.string.exit_now_title)
                : context.getResources().getQuantityString(R.plurals.exit_soon_title, left, left);
        createChannel(context);
        Notification notification = new Notification.Builder(context, CHANNEL)
                .setSmallIcon(R.drawable.ic_notification)
                .setColor(0xFF005B35)
                .setContentTitle(title)
                .setContentText(context.getString(over ? R.string.exit_now_text : R.string.exit_soon_text, shift.exitLabel()))
                .setCategory(Notification.CATEGORY_REMINDER)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setContentIntent(openApp(context))
                .setAutoCancel(true)
                .build();
        context.getSystemService(NotificationManager.class).notify(NOTIFICATION, notification);
    }

    private static void createChannel(Context context) {
        NotificationChannel channel = new NotificationChannel(CHANNEL, context.getString(R.string.channel_exit), NotificationManager.IMPORTANCE_HIGH);
        channel.enableVibration(true);
        context.getSystemService(NotificationManager.class).createNotificationChannel(channel);
    }

    private static PendingIntent openApp(Context context) {
        return PendingIntent.getActivity(context, 0, new Intent(context, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
}
