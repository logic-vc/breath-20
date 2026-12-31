package com.vocallogic.sumgyeol;

import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import androidx.core.content.ContextCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

/** 설정 화면(native/src/reminder.js)이 부르는 창구 */
@CapacitorPlugin(name = "SumgyeolReminder", permissions = @Permission(alias = "notify", strings = { Manifest.permission.POST_NOTIFICATIONS }))
public class ReminderPlugin extends Plugin {

    private JSObject state() {
        JSObject o = new JSObject();
        o.put("on", Reminder.isOn(getContext()));
        o.put("hour", Reminder.hour(getContext()));
        o.put("minute", Reminder.minute(getContext()));
        o.put("allowed", Reminder.allowed(getContext()));
        o.put("next", Reminder.arm(getContext()));
        return o;
    }

    @PluginMethod
    public void get(PluginCall call) { call.resolve(state()); }

    /** 켤 때만 권한을 묻는다. 거절하면 꺼진 채로 둔다 */
    @PluginMethod
    public void set(PluginCall call) {
        boolean on = Boolean.TRUE.equals(call.getBoolean("on", false));
        boolean ask = on && Build.VERSION.SDK_INT >= 33
            && ContextCompat.checkSelfPermission(getContext(), Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED;
        if (ask) requestPermissionForAlias("notify", call, "afterAsk");
        else apply(call, on);
    }

    @PermissionCallback
    private void afterAsk(PluginCall call) { apply(call, true); }

    private void apply(PluginCall call, boolean on) {
        int hour = Math.max(0, Math.min(23, call.getInt("hour", Reminder.hour(getContext()))));
        int minute = Math.max(0, Math.min(59, call.getInt("minute", Reminder.minute(getContext()))));
        Reminder.set(getContext(), on && Reminder.allowed(getContext()), hour, minute);
        call.resolve(state());
    }

    @PluginMethod
    public void practiced(PluginCall call) {
        Reminder.practiced(getContext());
        call.resolve(state());
    }

    @PluginMethod
    public void openSettings(PluginCall call) {
        Intent i = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
            ? new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getContext().getPackageName())
            : new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getContext().getPackageName()));
        getActivity().startActivity(i);
        call.resolve();
    }
}
