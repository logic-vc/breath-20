package com.vocallogic.sumgyeol;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * 알람이 울렸을 때, 그리고 폰 재부팅·앱 업데이트·시계 변경 뒤에 불린다.
 * 모두 같은 일을 한다: 방금 지난 알림이 있으면(3시간 안) 한 번 띄우고, 다음 알람을 이어 건다.
 */
public class ReminderReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        Reminder.fire(context);
    }
}
