package com.prodelphus.fabrica;

import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteOpenHelper;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import org.json.JSONException;
import org.json.JSONObject;

class RecordDatabase extends SQLiteOpenHelper {

    private static final String FILE_NAME = "fabrica.db";
    private static final int SCHEMA_VERSION = 1;
    private static final String TABLE = "records";
    private static final int SAVED_LOADED = 1000;

    RecordDatabase(Context context) {
        super(context, FILE_NAME, null, SCHEMA_VERSION);
    }

    @Override
    public void onCreate(SQLiteDatabase db) {
        db.execSQL("CREATE TABLE records (kind TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, at INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (kind, id))");
        db.execSQL("CREATE INDEX records_by_time ON records (kind, at)");
    }

    @Override
    public void onUpgrade(SQLiteDatabase db, int oldVersion, int newVersion) {
        throw new IllegalStateException("No migration from " + oldVersion + " to " + newVersion);
    }

    JSArray readAll() {
        JSArray rows = new JSArray();
        addRows(rows, "kind <> 'saved'", null, null);
        addRows(rows, "kind = 'saved'", "at DESC", String.valueOf(SAVED_LOADED));
        return rows;
    }

    void write(JSArray put, JSArray remove) throws JSONException {
        SQLiteDatabase db = getWritableDatabase();
        db.beginTransaction();
        try {
            for (int i = 0; i < put.length(); i++) {
                JSONObject row = put.getJSONObject(i);
                ContentValues values = new ContentValues();
                values.put("kind", row.getString("kind"));
                values.put("id", row.getString("id"));
                values.put("data", row.getString("data"));
                values.put("at", row.optLong("at"));
                db.insertWithOnConflict(TABLE, null, values, SQLiteDatabase.CONFLICT_REPLACE);
            }
            for (int i = 0; i < remove.length(); i++) {
                JSONObject row = remove.getJSONObject(i);
                db.delete(TABLE, "kind = ? AND id = ?", new String[] { row.getString("kind"), row.getString("id") });
            }
            db.setTransactionSuccessful();
        } finally {
            db.endTransaction();
        }
    }

    private void addRows(JSArray rows, String where, String orderBy, String limit) {
        String[] columns = { "kind", "id", "data" };
        try (Cursor cursor = getReadableDatabase().query(TABLE, columns, where, null, null, null, orderBy, limit)) {
            while (cursor.moveToNext()) {
                rows.put(new JSObject().put("kind", cursor.getString(0)).put("id", cursor.getString(1)).put("data", cursor.getString(2)));
            }
        }
    }
}
