package app.zire.timer;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.util.TypedValue;
import android.view.View;
import android.widget.RemoteViews;
import java.time.Instant;
import java.time.ZoneId;

/**
 * Widget do contador. Os segundos são animados pelo próprio Android (Chronometer), só com a tela inicial visível;
 * o app só redesenha o círculo de tempos em tempos e quando o estado muda.
 */
public final class TimerWidget extends AppWidgetProvider {
    private static final String ACTION_ARRIVED = "app.zire.timer.ARRIVED";
    private static final String ACTION_REFRESH = "app.zire.timer.REFRESH";
    /** O arco anda menos de 10° neste intervalo; cada atualização acorda o processo do app. */
    private static final long RING_REFRESH_MS = 15 * 60_000;
    /** Abaixo desta altura (dp) o widget vira uma faixa. */
    private static final int ROW_HEIGHT = 120;

    @Override
    public void onReceive(Context context, Intent intent) {
        String action = String.valueOf(intent.getAction());
        switch (action) {
            case ACTION_ARRIVED:
                arrive(context);
                break;
            case ACTION_REFRESH:
            case Intent.ACTION_TIME_CHANGED:
            case Intent.ACTION_TIMEZONE_CHANGED:
            case Intent.ACTION_MY_PACKAGE_REPLACED:
            case Intent.ACTION_BOOT_COMPLETED:
                refresh(context);
                break;
            default:
                super.onReceive(context, intent);
        }
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        refresh(context);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int id, Bundle options) {
        refresh(context);
    }

    @Override
    public void onDisabled(Context context) {
        AlarmManager alarms = context.getSystemService(AlarmManager.class);
        alarms.cancel(broadcast(context, ACTION_REFRESH));
    }

    private static void arrive(Context context) {
        ShiftStore store = new ShiftStore(context);
        Shift shift = store.load();
        // O widget pode estar desatualizado na tela: só vale dentro da janela e sem chegada hoje.
        if (shift.phase(Instant.now(), ZoneId.systemDefault()) == Shift.Phase.OPEN) {
            store.save(shift.arrive(Instant.now(), ZoneId.systemDefault()), true);
            ExitReminder.schedule(context);
        }
        refresh(context);
    }

    /** Redesenha todos os widgets e agenda a próxima mudança. */
    static void refresh(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, TimerWidget.class));
        if (ids.length == 0) return;
        Shift shift = new ShiftStore(context).load();
        Instant now = Instant.now();
        ZoneId zone = ZoneId.systemDefault();
        Shift.Phase phase = shift.phase(now, zone);
        for (int id : ids) manager.updateAppWidget(id, render(context, manager.getAppWidgetOptions(id), shift, phase, now, zone));
        schedule(context, shift, phase, now, zone);
    }

    private static RemoteViews render(Context context, Bundle options, Shift shift, Shift.Phase phase, Instant now, ZoneId zone) {
        // Em pé, a célula mede MIN_WIDTH × MAX_HEIGHT.
        int width = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 160);
        int height = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 160);
        boolean row = height > 0 && height < ROW_HEIGHT;
        RemoteViews views = new RemoteViews(context.getPackageName(), row ? R.layout.widget_row : R.layout.widget_ring);

        boolean counting = phase == Shift.Phase.COUNTING;
        boolean done = phase == Shift.Phase.DONE;
        boolean active = counting || done;
        show(views, R.id.ring, active);
        show(views, R.id.count, active);
        show(views, R.id.idle, !active);
        show(views, R.id.chrono, counting);
        show(views, R.id.arrived, phase == Shift.Phase.OPEN);
        show(views, R.id.hint, !active && phase != Shift.Phase.OPEN);

        if (active) {
            views.setImageViewBitmap(R.id.ring, RingBitmap.draw(counting ? shift.remaining(now, zone) : 1f));
            views.setTextViewText(R.id.label, context.getString(counting ? R.string.remaining : R.string.done));
            views.setTextViewText(R.id.exit, context.getString(R.string.exit, shift.exitLabel()));
            long left = shift.exit(zone).toEpochMilli() - now.toEpochMilli();
            views.setChronometer(R.id.chrono, SystemClock.elapsedRealtime() + left, null, counting);
            views.setChronometerCountDown(R.id.chrono, true);
            if (!row) {
                float side = Math.max(90, Math.min(width, height) - 16);
                views.setTextViewTextSize(R.id.chrono, TypedValue.COMPLEX_UNIT_DIP, side * 0.155f);
                views.setTextViewTextSize(R.id.label, TypedValue.COMPLEX_UNIT_DIP, side * (done ? 0.085f : 0.07f));
                views.setTextViewTextSize(R.id.exit, TypedValue.COMPLEX_UNIT_DIP, side * 0.08f);
            }
        }
        views.setOnClickPendingIntent(R.id.root, openApp(context));
        views.setOnClickPendingIntent(R.id.arrived, broadcast(context, ACTION_ARRIVED));
        return views;
    }

    private static void show(RemoteViews views, int id, boolean visible) {
        views.setViewVisibility(id, visible ? View.VISIBLE : View.GONE);
    }

    private static void schedule(Context context, Shift shift, Shift.Phase phase, Instant now, ZoneId zone) {
        AlarmManager alarms = context.getSystemService(AlarmManager.class);
        long at = shift.nextChange(now, zone).toEpochMilli();
        boolean exact = true;
        if (phase == Shift.Phase.COUNTING && at - now.toEpochMilli() > RING_REFRESH_MS) {
            at = now.toEpochMilli() + RING_REFRESH_MS;
            exact = false;
        }
        PendingIntent refresh = broadcast(context, ACTION_REFRESH);
        // RTC, sem WAKEUP: com a tela apagada, espera o aparelho acordar.
        if (exact && (Build.VERSION.SDK_INT < Build.VERSION_CODES.S || alarms.canScheduleExactAlarms())) {
            alarms.setExact(AlarmManager.RTC, at, refresh);
        } else {
            alarms.set(AlarmManager.RTC, at, refresh);
        }
    }

    private static PendingIntent broadcast(Context context, String action) {
        Intent intent = new Intent(context, TimerWidget.class).setAction(action);
        return PendingIntent.getBroadcast(context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static PendingIntent openApp(Context context) {
        Intent intent = new Intent(context, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return PendingIntent.getActivity(context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
}
