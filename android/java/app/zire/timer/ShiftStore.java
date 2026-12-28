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

    boolean isPending() {
        return prefs.getBoolean("pending", false);
    }
}
