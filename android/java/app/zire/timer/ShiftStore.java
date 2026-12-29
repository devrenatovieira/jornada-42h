package app.zire.timer;

import android.content.Context;
import android.content.SharedPreferences;

/** Guarda o turno para o widget, que não enxerga o IndexedDB da página. */
final class ShiftStore {
    private final SharedPreferences prefs;

    ShiftStore(Context context) {
        prefs = context.getSharedPreferences("shift", Context.MODE_PRIVATE);
    }

    Shift load() {
        Shift base = Shift.empty();
        return new Shift(
                prefs.getString("date", base.date),
                prefs.getInt("entry", base.entry),
                prefs.getInt("min", base.min),
                prefs.getInt("max", base.max),
                prefs.getInt("offset", base.offset));
    }

    /** @param pending chegada marcada no widget que a página ainda não leu */
    void save(Shift shift, boolean pending) {
        prefs.edit()
                .putString("date", shift.date)
                .putInt("entry", shift.entry)
                .putInt("min", shift.min)
                .putInt("max", shift.max)
                .putInt("offset", shift.offset)
                .putBoolean("pending", pending)
                .apply();
    }

    /** Lembretes de saída: ligados até a pessoa desativar. */
    boolean remindersOn() {
        return prefs.getBoolean("reminders", true);
    }

    void setReminders(boolean on) {
        prefs.edit().putBoolean("reminders", on).apply();
    }

    /** true só na primeira vez: a permissão de notificações é pedida sozinha uma vez. */
    boolean shouldAskPermission() {
        if (prefs.getBoolean("asked", false)) return false;
        prefs.edit().putBoolean("asked", true).apply();
        return true;
    }

    boolean isPending() {
        return prefs.getBoolean("pending", false);
    }
}
