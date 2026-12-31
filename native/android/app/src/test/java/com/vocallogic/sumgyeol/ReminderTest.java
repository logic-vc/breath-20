package com.vocallogic.sumgyeol;

import static org.junit.Assert.*;

import java.util.Calendar;
import java.util.TimeZone;
import org.junit.After;
import org.junit.Before;
import org.junit.Test;

public class ReminderTest {
    private TimeZone before;
    @Before public void zone() { before = TimeZone.getDefault(); TimeZone.setDefault(TimeZone.getTimeZone("Asia/Seoul")); }
    @After public void back() { TimeZone.setDefault(before); }

    private static long t(int y, int mo, int d, int h, int mi) {
        Calendar c = Calendar.getInstance(); c.clear(); c.set(y, mo - 1, d, h, mi, 0); return c.getTimeInMillis();
    }

    @Test public void 아직_안_지났으면_오늘() { assertEquals(t(2027, 1, 5, 20, 0), Reminder.next(t(2027, 1, 5, 9, 0), 20, 0, "", "")); }
    @Test public void 지났으면_내일() { assertEquals(t(2027, 1, 6, 20, 0), Reminder.next(t(2027, 1, 5, 20, 0), 20, 0, "", "")); }
    @Test public void 오늘_연습했으면_내일() { assertEquals(t(2027, 1, 6, 20, 0), Reminder.next(t(2027, 1, 5, 9, 0), 20, 0, "2027-01-05", "")); }
    @Test public void 오늘_울렸으면_시간을_늦춰도_내일() { assertEquals(t(2027, 1, 6, 22, 0), Reminder.next(t(2027, 1, 5, 20, 5), 22, 0, "", "2027-01-05")); }
    @Test public void 어제_연습은_오늘을_막지_않는다() { assertEquals(t(2027, 1, 5, 20, 0), Reminder.next(t(2027, 1, 5, 9, 0), 20, 0, "2027-01-04", "2027-01-04")); }
    @Test public void 연말을_넘긴다() { assertEquals(t(2027, 1, 1, 7, 30), Reminder.next(t(2026, 12, 31, 8, 0), 7, 30, "", "")); }
    @Test public void 여름_시간제에도_같은_시각() {
        TimeZone.setDefault(TimeZone.getTimeZone("America/New_York"));
        assertEquals(t(2027, 3, 14, 20, 0), Reminder.next(t(2027, 3, 13, 21, 0), 20, 0, "", ""));
    }

    @Test public void 제시각이면_울린다() { long p = t(2027, 1, 5, 20, 0); assertTrue(Reminder.due(p, p, "2027-01-04", "2027-01-04")); }
    @Test public void 조금_늦어도_울린다() { long p = t(2027, 1, 5, 20, 0); assertTrue(Reminder.due(p + 20 * 60000L, p, "", "")); }
    @Test public void 세_시간_넘으면_안_울린다() { long p = t(2027, 1, 5, 20, 0); assertFalse(Reminder.due(p + Reminder.LATE_MS + 1, p, "", "")); }
    @Test public void 연습한_날은_안_울린다() { long p = t(2027, 1, 5, 20, 0); assertFalse(Reminder.due(p, p, "2027-01-05", "")); }
    @Test public void 같은_날_두_번_안_울린다() { long p = t(2027, 1, 5, 20, 0); assertFalse(Reminder.due(p, p, "", "2027-01-05")); }
    @Test public void 자정을_넘겨_늦게_와도_전날_연습을_본다() { long p = t(2027, 1, 5, 23, 50); assertFalse(Reminder.due(p + 20 * 60000L, p, "2027-01-05", "")); }
    @Test public void 계획이_없거나_이르면_안_울린다() { long p = t(2027, 1, 5, 20, 0); assertFalse(Reminder.due(p, 0, "", "")); assertFalse(Reminder.due(p - 1, p, "", "")); }
}
