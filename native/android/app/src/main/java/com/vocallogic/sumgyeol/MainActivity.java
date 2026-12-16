package com.vocallogic.sumgyeol;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(SumgyeolDevicePlugin.class);
        super.onCreate(savedInstanceState);
    }
}
