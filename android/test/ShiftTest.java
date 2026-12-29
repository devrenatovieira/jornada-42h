package app.zire.timer;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;

/** Testes das regras na JVM, sem dependências: android/build.sh roda antes de gerar o APK. */
public final class ShiftTest {
    private static final ZoneId ZONE = ZoneId.of("America/Manaus");
    private static int checks;

    public static void main(String[] args) {
        Shift none = Shift.of("", "", "07:00", "08:30", 0);
        equal(none.phase(at("06:54"), ZONE), Shift.Phase.BEFORE);
        equal(none.phase(at("06:55"), ZONE), Shift.Phase.OPEN);
        equal(none.phase(at("08:30"), ZONE), Shift.Phase.OPEN);
        equal(none.phase(at("08:31"), ZONE), Shift.Phase.CLOSED);
        equal(none.nextChange(at("05:00"), ZONE), at("06:55"));
        equal(none.nextChange(at("06:55"), ZONE), at("08:31"));
        equal(none.nextChange(at("10:00"), ZONE), at("00:00").plusSeconds(86_400));
        equal(none.arrive(at("06:57"), ZONE).exitLabel(), "16:24");

        Shift shift = none.arrive(at("07:42"), ZONE);
        equal(shift.exitLabel(), "17:06");
        equal(shift.exit(ZONE), at("17:06"));
        equal(shift.phase(at("17:05"), ZONE), Shift.Phase.COUNTING);
        equal(shift.phase(at("17:06"), ZONE), Shift.Phase.DONE);
        equal(shift.nextChange(at("12:00"), ZONE), at("17:06"));
        equal(shift.remaining(at("07:42"), ZONE), 1f);
        equal(shift.remaining(at("12:24"), ZONE), 0.5f);
        equal(shift.remaining(at("18:00"), ZONE), 0f);
        // No dia seguinte a chegada de ontem não vale mais.
        equal(shift.phase(at("07:10").plusSeconds(86_400), ZONE), Shift.Phase.OPEN);

        // Relógio do ponto 5 minutos à frente: às 07:37 do aparelho o ponto marca 07:42.
        Shift ahead = Shift.of("", "", "07:00", "08:30", 5).arrive(at("07:37"), ZONE);
        equal(ahead.exitLabel(), "17:06");
        equal(ahead.exit(ZONE), at("17:01"));

        // Avisos de saída: 10, 5, 2 e 1 minuto antes e na hora.
        equal(shift.nextReminder(at("08:00"), ZONE), at("16:56"));
        equal(shift.nextReminder(at("16:56"), ZONE), at("17:01"));
        equal(shift.nextReminder(at("17:01"), ZONE), at("17:04"));
        equal(shift.nextReminder(at("17:04"), ZONE), at("17:05"));
        equal(shift.nextReminder(at("17:05"), ZONE), at("17:06"));
        equal(shift.nextReminder(at("17:06"), ZONE) == null, true);
        equal(none.nextReminder(at("08:00"), ZONE) == null, true);
        equal(ahead.nextReminder(at("08:00"), ZONE), at("16:51"));
        equal(shift.minutesLeft(at("16:56").plusMillis(300), ZONE), 10);
        equal(shift.minutesLeft(at("17:06").plusMillis(300), ZONE), 0);
        equal(shift.minutesLeft(at("17:40"), ZONE), -34);
        equal(none.minutesLeft(at("17:00"), ZONE), Integer.MAX_VALUE);

        rejects("2026-12-28", "7:42", "07:00", "08:30", 0);
        rejects("28/12/2026", "07:42", "07:00", "08:30", 0);
        rejects("2026-12-28", "07:42", "09:00", "08:30", 0);
        rejects("2026-12-28", "15:00", "07:00", "08:30", 0);
        rejects("2026-12-28", "07:42", "07:00", "08:30", -1);
        System.out.println("ShiftTest: " + checks + " verificações ok");
    }

    private static Instant at(String time) {
        return LocalDateTime.parse("2026-12-28T" + time).atZone(ZONE).toInstant();
    }

    private static void equal(Object actual, Object expected) {
        checks++;
        if (!expected.equals(actual)) throw new AssertionError("esperado " + expected + ", veio " + actual);
    }

    private static void rejects(String date, String entry, String min, String max, int offset) {
        checks++;
        try {
            Shift.of(date, entry, min, max, offset);
        } catch (IllegalArgumentException e) {
            return;
        }
        throw new AssertionError("deveria recusar " + date + " " + entry);
    }
}
