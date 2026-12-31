package com.prodelphus.fabrica;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "Storage")
public class StoragePlugin extends Plugin {

    private RecordDatabase database;

    @Override
    public void load() {
        database = new RecordDatabase(getContext());
    }

    @PluginMethod
    public void read(PluginCall call) {
        try {
            call.resolve(new JSObject().put("rows", database.readAll()));
        } catch (Exception error) {
            call.reject("read_failed", error);
        }
    }

    @PluginMethod
    public void write(PluginCall call) {
        try {
            database.write(call.getArray("put", new JSArray()), call.getArray("remove", new JSArray()));
            call.resolve();
        } catch (Exception error) {
            call.reject("write_failed", error);
        }
    }
}
