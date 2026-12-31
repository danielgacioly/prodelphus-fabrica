package com.prodelphus.fabrica;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(StoragePlugin.class);
        super.onCreate(savedInstanceState);
    }
}
