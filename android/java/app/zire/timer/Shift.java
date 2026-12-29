package app.zire.timer;

import java.time.DateTimeException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.Locale;

/**
 * Turno de hoje e as regras do ponto, iguais às de src/core/calculations.js. Sem Android: testado na JVM.
 * Minutos são contados desde 00:00 no relógio do ponto, que anda {@code offset} minutos à frente do aparelho.
 */
final class Shift {
    /** 8h24 de jornada + 1h de intervalo. */
    static final int STAY = 8 * 60 + 24 + 60;
    /** "Cheguei agora" aparece 5 minutos antes do início da janela. */
    static final int LEAD = 5;
    static final int NONE = -1;
    /** A saída precisa cair no mesmo dia. */
    private static final int LATEST_ENTRY = 24 * 60 - 1 - STAY;

    /** Avisos de saída, em minutos antes dela; os mesmos do site (api/_lib/reminders.js). */
    static final int[] REMINDERS = {10, 5, 2, 1, 0};
    /** Um aviso de fim do turno mais atrasado que isto (em minutos) já não serve. */
    static final int MAX_LATE = 30;

    enum Phase { BEFORE, OPEN, CLOSED, COUNTING, DONE }

    /** Dia da chegada, "AAAA-MM-DD" (vazio sem chegada). */
    final String date;
    final int entry;
    final int min;
    final int max;
    final int offset;

    Shift(String date, int entry, int min, int max, int offset) {
        this.date = date;
        this.entry = entry;
        this.min = min;
        this.max = max;
        this.offset = offset;
    }

    static Shift empty() {
        return new Shift("", NONE, 7 * 60, 8 * 60 + 30, 0);
    }

    /** Valida o que veio da página; lança IllegalArgumentException. {@code entry} vazio = sem chegada. */
    static Shift of(String date, String entry, String min, String max, int offset) {
        int from = parse(min);
        int to = parse(max);
        if (from > to || to > LATEST_ENTRY || offset < 0 || offset > 120) throw new IllegalArgumentException("janela inválida");
        if (entry.isEmpty()) return new Shift("", NONE, from, to, offset);
        int minutes = parse(entry);
        if (minutes > LATEST_ENTRY) throw new IllegalArgumentException("entrada inválida");
        try {
            LocalDate.parse(date);
        } catch (DateTimeException e) {
            throw new IllegalArgumentException(e);
        }
        return new Shift(date, minutes, from, to, offset);
    }

    static int parse(String time) {
        if (!time.matches("([01]\\d|2[0-3]):[0-5]\\d")) throw new IllegalArgumentException("horário inválido");
        return Integer.parseInt(time.substring(0, 2)) * 60 + Integer.parseInt(time.substring(3));
    }

    static String format(int minutes) {
        return String.format(Locale.ROOT, "%02d:%02d", minutes / 60, minutes % 60);
    }

    boolean isToday(Instant now, ZoneId zone) {
        return entry != NONE && date.equals(now.atZone(zone).toLocalDate().toString());
    }

    Phase phase(Instant now, ZoneId zone) {
        if (isToday(now, zone)) return now.isBefore(exit(zone)) ? Phase.COUNTING : Phase.DONE;
        int minute = pontoMinute(now, zone);
        if (minute < min - LEAD) return Phase.BEFORE;
        return minute > max ? Phase.CLOSED : Phase.OPEN;
    }

    boolean sameExit(Shift other) {
        return date.equals(other.date) && entry == other.entry && offset == other.offset;
    }

    /** Hora do ponto da saída, ex.: "17:06". */
    String exitLabel() {
        return format(entry + STAY);
    }

    /** Instante da saída no relógio do aparelho. */
    Instant exit(ZoneId zone) {
        return deviceTime(LocalDate.parse(date), entry + STAY, zone);
    }

    /** Parte do turno que falta, de 1 a 0. */
    float remaining(Instant now, ZoneId zone) {
        float left = ChronoUnit.SECONDS.between(now, exit(zone)) / (STAY * 60f);
        return Math.max(0f, Math.min(1f, left));
    }

    /** "Cheguei agora": a hora do ponto, limitada à janela (06:57 conta como 07:00). */
    Shift arrive(Instant now, ZoneId zone) {
        int minute = Math.max(min, Math.min(max, pontoMinute(now, zone)));
        return new Shift(now.atZone(zone).toLocalDate().toString(), minute, min, max, offset);
    }

    /** Próximo instante em que o widget muda de estado. */
    Instant nextChange(Instant now, ZoneId zone) {
        LocalDate today = now.atZone(zone).toLocalDate();
        Instant next = today.plusDays(1).atStartOfDay(zone).toInstant();
        Instant[] changes = isToday(now, zone)
                ? new Instant[] {exit(zone)}
                : new Instant[] {deviceTime(today, min - LEAD, zone), deviceTime(today, max + 1, zone)};
        for (Instant change : changes) if (change.isAfter(now) && change.isBefore(next)) next = change;
        return next;
    }

    /** Instante do próximo aviso de saída (null sem chegada hoje ou depois da saída). */
    Instant nextReminder(Instant now, ZoneId zone) {
        if (!isToday(now, zone)) return null;
        for (int minutes : REMINDERS) {
            Instant at = exit(zone).minus(minutes, ChronoUnit.MINUTES);
            if (at.isAfter(now)) return at;
        }
        return null;
    }

    /** Minutos até a saída, arredondados para cima (negativo depois dela); sem chegada hoje, Integer.MAX_VALUE. */
    int minutesLeft(Instant now, ZoneId zone) {
        if (!isToday(now, zone)) return Integer.MAX_VALUE;
        return (int) Math.ceil(ChronoUnit.MILLIS.between(now, exit(zone)) / 60_000.0);
    }

    private int pontoMinute(Instant now, ZoneId zone) {
        LocalTime time = now.plus(offset, ChronoUnit.MINUTES).atZone(zone).toLocalTime();
        return time.getHour() * 60 + time.getMinute();
    }

    private Instant deviceTime(LocalDate day, int minutes, ZoneId zone) {
        return day.atStartOfDay().plusMinutes(minutes).atZone(zone).toInstant().minus(offset, ChronoUnit.MINUTES);
    }
}
