package net.fathernotimegames.blockbenchtablet;

import android.app.Activity;
import android.app.ActivityManager;
import android.app.AlertDialog;
import android.app.ApplicationExitInfo;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.DocumentsContract;
import android.provider.OpenableColumns;
import android.util.Base64;
import android.util.Log;
import android.view.ViewGroup;
import android.webkit.JavascriptInterface;
import android.webkit.MimeTypeMap;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.EditText;
import android.widget.Toast;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.io.OutputStreamWriter;
import java.nio.charset.StandardCharsets;
import java.text.DateFormat;
import java.util.Collections;
import java.util.Date;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

public final class EditorActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String ROOT = "/editor/";
    private static final int OPEN_MODEL = 1;
    private static final int SAVE_MODEL = 2;
    private static final int RECENT_LIMIT = 20;
    private static final int READ_GRANT = Intent.FLAG_GRANT_READ_URI_PERMISSION;
    private final ExecutorService fileWriter = Executors.newSingleThreadExecutor();
    private WebView editor;
    private ValueCallback<Uri[]> openCallback;
    private static final int FOLDER = 3;
    private static final int ACCESS = READ_GRANT | Intent.FLAG_GRANT_WRITE_URI_PERMISSION;
    private volatile String picked = "[]";
    private String pendingProject;
    private String pendingProjectName;
    private boolean binaryExport;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        editor = new WebView(this);
        editor.getSettings().setJavaScriptEnabled(true);
        editor.getSettings().setDomStorageEnabled(true);
        editor.getSettings().setUseWideViewPort(true);
        editor.getSettings().setAllowFileAccess(false);
        editor.addJavascriptInterface(new ProjectStorage(), "TabletProjectStorage");
        editor.setWebViewClient(new LocalEditorClient());
        editor.setWebChromeClient(new DocumentChooser());
        setContentView(editor);
        editor.loadUrl("https://" + HOST + ROOT + "index.html");
    }

    private boolean editorReady() {
        return editor != null && !isDestroyed() && !isFinishing();
    }

    private void destroyEditor() {
        WebView old = editor;
        editor = null;
        if (old == null) return;
        if (old.getParent() instanceof ViewGroup) ((ViewGroup) old.getParent()).removeView(old);
        old.destroy();
    }

    private final class LocalEditorClient extends WebViewClient {
        @Override
        public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            if (view != editor) return true;
            openCallback = null;
            destroyEditor();
            String reason = detail.didCrash() ? "The editor renderer crashed."
                    : "Android stopped the editor renderer.";
            projectPreferences().edit().putString("rendererReason", reason)
                    .putLong("rendererTime", System.currentTimeMillis()).apply();
            if (!isFinishing() && !isDestroyed()) {
                new AlertDialog.Builder(EditorActivity.this)
                        .setTitle("Editor interrupted")
                        .setMessage(reason + " Reopen and check Recover and Autosaves for your latest work.")
                        .setCancelable(false)
                        .setPositiveButton("Reopen", (dialog, which) -> recreate())
                        .setNegativeButton("Close", (dialog, which) -> finish()).show();
            }
            return true;
        }

        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            return loadBundledAsset(request.getUrl());
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            return true;
        }
    }

    private final class DocumentChooser extends WebChromeClient {
        @Override
        public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                FileChooserParams params) {
            if (openCallback != null || pendingProject != null) {
                callback.onReceiveValue(null);
                return true;
            }
            openCallback = callback;
            Intent picker = new Intent(Intent.ACTION_OPEN_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("*/*")
                    .putExtra(Intent.EXTRA_ALLOW_MULTIPLE,
                            params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
            try {
                startActivityForResult(picker, OPEN_MODEL);
            } catch (ActivityNotFoundException error) {
                finishOpen(null);
                notifyUser("Android's document picker is unavailable.");
            }
            return true;
        }
    }


    private WebResourceResponse loadBundledAsset(Uri uri) {
        String path = uri.getPath();
        if (!"https".equals(uri.getScheme()) || !HOST.equals(uri.getAuthority())
                || path == null || !path.startsWith(ROOT) || path.contains("..")) {
            return missingResource();
        }
        String extension = MimeTypeMap.getFileExtensionFromUrl(uri.toString());
        String mime;
        switch (extension) {
            case "js":
            case "mjs":
                mime = "text/javascript";
                break;
            case "json":
            case "webmanifest":
                mime = "application/json";
                break;
            case "wasm":
                mime = "application/wasm";
                break;
            default:
                mime = MimeTypeMap.getSingleton().getMimeTypeFromExtension(extension);
        }
        try {
            return new WebResourceResponse(mime == null ? "application/octet-stream" : mime,
                    "UTF-8", 200, "OK",
                    Collections.singletonMap("Content-Security-Policy", "frame-src 'none'; object-src 'none'; base-uri 'none'"),
                    getAssets().open(path.substring(1)));
        } catch (IOException error) {
            return missingResource();
        }
    }

    private WebResourceResponse missingResource() {
        return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found",
                Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
    }

    private String lastExit() {
        SharedPreferences prefs = projectPreferences();
        long time = prefs.getLong("rendererTime", 0);
        String reason = prefs.getString("rendererReason", "");
        if (Build.VERSION.SDK_INT >= 30) {
            try {
                ActivityManager manager = getSystemService(ActivityManager.class);
                for (ApplicationExitInfo exit : manager.getHistoricalProcessExitReasons(null, 0, 12)) {
                    if (!getApplicationInfo().processName.equals(exit.getProcessName())
                            || exit.getTimestamp() <= time) continue;
                    String label = switch (exit.getReason()) {
                        case ApplicationExitInfo.REASON_LOW_MEMORY -> "Android reported low memory.";
                        case ApplicationExitInfo.REASON_CRASH -> "Android reported an app crash.";
                        case ApplicationExitInfo.REASON_CRASH_NATIVE -> "Android reported a native crash.";
                        case ApplicationExitInfo.REASON_ANR -> "The app stopped responding.";
                        case ApplicationExitInfo.REASON_SIGNALED -> "Process ended by signal " + exit.getStatus() + ".";
                        case ApplicationExitInfo.REASON_EXCESSIVE_RESOURCE_USAGE -> "Android reported high resource use.";
                        default -> null;
                    };
                    if (label != null) {
                        reason = label;
                        time = exit.getTimestamp();
                    }
                }
            } catch (RuntimeException unavailable) {
                Log.w("BlockbenchTablet", "Exit history unavailable", unavailable);
            }
        }
        if (time == 0) return "No recent crash or memory termination was recorded.";
        return DateFormat.getDateTimeInstance().format(new Date(time)) + "\n" + reason;
    }

    private final class ProjectStorage {
        @JavascriptInterface
        public void showLastExit() {
            runOnUiThread(() -> {
                if (!editorReady()) return;
                fileWriter.execute(() -> {
                    String report = lastExit();
                    runOnUiThread(() -> {
                        if (editorReady()) new AlertDialog.Builder(EditorActivity.this)
                                .setTitle("Last app interruption").setMessage(report)
                                .setPositiveButton("OK", null).show();
                    });
                });
            });
        }

        @JavascriptInterface
        public String recentProjects() {
            return recentDocuments().toString();
        }

        @JavascriptInterface
        public void openRecent(String documentId) {
            runOnUiThread(() -> {
                if (!editorReady() || openCallback != null || pendingProject != null) {
                    return;
                }
                JSONArray recent = recentDocuments();
                for (int index = 0; index < recent.length(); index++) {
                    JSONObject entry = recent.optJSONObject(index);
                    if (entry != null && entry.optString("id").equals(documentId)) {
                        Uri uri = Uri.parse(documentId);
                        String name = entry.optString("name");
                        fileWriter.execute(() -> readRecent(uri, name));
                        return;
                    }
                }
            });
        }

        @JavascriptInterface
        public String pickedModels() {
            return picked;
        }

        @JavascriptInterface
        public void saveModel(String name, String content, String target) {
            runOnUiThread(() -> {
                if (!editorReady()) return;
                if (pendingProject != null || openCallback != null) {
                    editor.evaluateJavascript("window.dispatchEvent(new CustomEvent('tablet-model-saved'))", null);
                    return;
                }
                pendingProject = content;
                pendingProjectName = name;
                JSONArray recent = recentDocuments();
                for (int i = 0; i < recent.length(); i++) {
                    if (target.equals(recent.optJSONObject(i).optString("id"))) {
                        fileWriter.execute(() -> confirmModel(Uri.parse(target)));
                        return;
                    }
                }
                nameModel(lastFolder());
            });
        }

        @JavascriptInterface
        public void saveProject(String name, String content, boolean binary) {
            runOnUiThread(() -> {
                if (!editorReady()) {
                    return;
                }
                if (pendingProject != null || openCallback != null) {
                    finishSave(false, "Another file operation is already open.");
                    return;
                }
                pendingProject = content;
                pendingProjectName = name;
                binaryExport = binary;
                Intent picker = new Intent(Intent.ACTION_CREATE_DOCUMENT)
                        .addCategory(Intent.CATEGORY_OPENABLE)
                        .setType("application/octet-stream")
                        .putExtra(Intent.EXTRA_TITLE, name);
                try {
                    startActivityForResult(picker, SAVE_MODEL);
                } catch (ActivityNotFoundException error) {
                    pendingProject = null;
                    finishSave(false, "Android's document picker is unavailable.");
                }
            });
        }
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (!editorReady()) return;
        if (request == OPEN_MODEL) {
            Uri[] opened = result == RESULT_OK ? selectedDocuments(data) : null;
            JSONArray selection = new JSONArray();
            if (opened != null) {
                for (Uri uri : opened) {
                    String name = documentName(uri, null);
                    rememberDocument(uri, name, data.getFlags());
                    try {
                        selection.put(new JSONObject().put("name", name).put("id", uri.toString()));
                    } catch (JSONException error) {
                        selection.put(JSONObject.NULL);
                    }
                }
            }
            picked = selection.toString();
            finishOpen(opened);
        } else if (request == FOLDER && pendingProject != null) {
            Uri folder = result == RESULT_OK && data != null ? data.getData() : null;
            if (folder == null) {
                endModel(null, null);
                return;
            }
            try {
                getContentResolver().takePersistableUriPermission(folder, ACCESS);
                projectPreferences().edit().putString("folder", folder.toString()).apply();
                nameModel(folder);
            } catch (SecurityException error) {
                endModel(null, "Select a writable project folder.");
            }
        } else if (request == SAVE_MODEL && pendingProject != null) {
            Uri destination = result == RESULT_OK && data != null ? data.getData() : null;
            if (destination == null) {
                pendingProject = null;
                finishSave(false, null);
                return;
            }
            String content = pendingProject;
            String name = pendingProjectName;
            int flags = data.getFlags();
            boolean binary = binaryExport;
            fileWriter.execute(() -> writeProject(destination, content, name, flags, binary));
        }
    }

    private void chooseFolder() {
        Intent picker = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE)
                .addFlags(ACCESS | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION
                        | Intent.FLAG_GRANT_PREFIX_URI_PERMISSION);
        String last = projectPreferences().getString("folder", null);
        if (last != null) picker.putExtra(DocumentsContract.EXTRA_INITIAL_URI, Uri.parse(last));
        try {
            startActivityForResult(picker, FOLDER);
        } catch (ActivityNotFoundException error) {
            endModel(null, "Android's folder picker is unavailable.");
        }
    }

    private void nameModel(Uri folder) {
        if (!editorReady()) return;
        if (folder == null) {
            chooseFolder();
            return;
        }
        EditText input = new EditText(this);
        input.setSingleLine();
        input.setText(pendingProjectName.replaceFirst("(?i)\\.bbmodel$", ""));
        input.selectAll();
        new AlertDialog.Builder(this)
                .setTitle("Save project as")
                .setMessage("Folder: " + DocumentsContract.getTreeDocumentId(folder)
                        + "\nFile name (.bbmodel)")
                .setView(input)
                .setNeutralButton("Change folder", (d, which) -> {
                    String name = input.getText().toString().trim();
                    if (!name.isEmpty()) pendingProjectName = name;
                    chooseFolder();
                })
                .setNegativeButton("Cancel", (d, which) -> endModel(null, null))
                .setOnCancelListener(d -> endModel(null, null))
                .setPositiveButton("Save", (d, which) -> {
                    String name = input.getText().toString().trim().replaceFirst("(?i)\\.bbmodel$", "");
                    if (name.isEmpty() || name.contains("/") || name.contains("\\")) {
                        notifyUser("Enter a file name without slashes.");
                        nameModel(folder);
                        return;
                    }
                    pendingProjectName = name + ".bbmodel";
                    fileWriter.execute(() -> findOrCreate(folder, pendingProjectName));
                }).show();
    }

    private void findOrCreate(Uri folder, String name) {
        try {
            String root = DocumentsContract.getTreeDocumentId(folder);
            Uri children = DocumentsContract.buildChildDocumentsUriUsingTree(folder, root);
            String[] fields = {DocumentsContract.Document.COLUMN_DOCUMENT_ID, OpenableColumns.DISPLAY_NAME,
                    DocumentsContract.Document.COLUMN_MIME_TYPE};
            Uri found = null;
            try (Cursor rows = getContentResolver().query(children, fields, null, null, null)) {
                if (rows == null || rows.getExtras().getBoolean(DocumentsContract.EXTRA_LOADING)
                        || rows.getExtras().containsKey(DocumentsContract.EXTRA_ERROR)) {
                    throw new IOException("Folder unavailable");
                }
                while (rows.moveToNext()) {
                    if (!name.equalsIgnoreCase(rows.getString(1))) continue;
                    if (found != null || DocumentsContract.Document.MIME_TYPE_DIR.equals(rows.getString(2))) {
                        throw new IOException("Ambiguous destination");
                    }
                    found = DocumentsContract.buildDocumentUriUsingTree(folder, rows.getString(0));
                }
            }
            if (found != null) {
                confirmModel(found);
                return;
            }
            Uri parent = DocumentsContract.buildDocumentUriUsingTree(folder, root);
            Uri created = DocumentsContract.createDocument(getContentResolver(), parent,
                    "application/octet-stream", name);
            if (created == null) throw new IOException("Cannot create document");
            writeModel(created, false);
        } catch (IOException | RuntimeException error) {
            Log.w("BlockbenchTablet", "Cannot save in folder", error);
            runOnUiThread(() -> endModel(null, "Could not create file. Try another name or folder."));
        }
    }

    private void confirmModel(Uri uri) {
        String name = documentName(uri, null);
        runOnUiThread(() -> {
            if (!editorReady()) return;
            if (name == null || !name.equalsIgnoreCase(pendingProjectName)
                    || checkCallingOrSelfUriPermission(uri, Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
                    != android.content.pm.PackageManager.PERMISSION_GRANTED) {
                notifyUser("Original file unavailable or read-only. Choose a destination.");
                chooseFolder();
                return;
            }
            new AlertDialog.Builder(this)
                    .setTitle("Overwrite " + name + "?")
                    .setMessage("Replace the existing project?\n" + (DocumentsContract.isDocumentUri(this, uri)
                            ? DocumentsContract.getDocumentId(uri) : uri.getLastPathSegment()))
                    .setNegativeButton("Cancel", (d, which) -> endModel(null, null))
                    .setOnCancelListener(d -> endModel(null, null))
                    .setNeutralButton("Save as…", (d, which) -> nameModel(lastFolder()))
                    .setPositiveButton("Overwrite", (d, which) ->
                            fileWriter.execute(() -> writeModel(uri, true))).show();
        });
    }

    private void writeModel(Uri uri, boolean replacing) {
        File copy = null;
        boolean writing = false;
        try {
            if (replacing) {
                // Some providers truncate on open. Preserve a rollback copy first.
                copy = File.createTempFile("previous-", ".bbmodel", getCacheDir());
                try (InputStream original = getContentResolver().openInputStream(uri);
                        OutputStream backup = new FileOutputStream(copy)) {
                    transfer(original, backup);
                }
            }
            try (OutputStream stream = getContentResolver().openOutputStream(uri, "wt")) {
                if (stream == null) throw new IOException("Cannot open file");
                writing = true;
                writeText(stream, pendingProject);
                stream.flush();
            }
            String name = documentName(uri, pendingProjectName);
            runOnUiThread(() -> {
                if (!editorReady()) return;
                updateRecent(uri, name);
                endModel(uri, null);
            });
        } catch (IOException | RuntimeException error) {
            Log.e("BlockbenchTablet", "Project write failed", error);
            String failure = "Could not save. Try Save Project As.";
            try {
                if (!replacing) {
                    DocumentsContract.deleteDocument(getContentResolver(), uri);
                } else if (writing) {
                    try (InputStream backup = new FileInputStream(copy);
                            OutputStream original = getContentResolver().openOutputStream(uri, "wt")) {
                        transfer(backup, original);
                    }
                }
            } catch (IOException | RuntimeException rollback) {
                Log.e("BlockbenchTablet", "Rollback failed", rollback);
                if (replacing) {
                    copy = null;
                    failure = "Restore failed. Save to a different file before closing.";
                }
            }
            String message = failure;
            runOnUiThread(() -> endModel(null, message));
        } finally {
            if (copy != null) copy.delete();
        }
    }

    // Bound temporary encoding buffers even for projects with large embedded textures.
    private static void writeText(OutputStream stream, String content) throws IOException {
        OutputStreamWriter writer = new OutputStreamWriter(stream, StandardCharsets.UTF_8);
        for (int offset = 0; offset < content.length(); offset += 16384) {
            writer.write(content, offset, Math.min(16384, content.length() - offset));
        }
        writer.flush();
    }

    private static void transfer(InputStream in, OutputStream out) throws IOException {
        if (in == null || out == null) throw new IOException("Stream unavailable");
        byte[] buffer = new byte[32768];
        int count;
        while ((count = in.read(buffer)) != -1) out.write(buffer, 0, count);
    }

    private Uri lastFolder() {
        String folder = projectPreferences().getString("folder", null);
        return folder == null ? null : Uri.parse(folder);
    }

    private void endModel(Uri uri, String error) {
        pendingProject = null;
        if (!editorReady()) return;
        String detail = uri == null ? "null" : "{id:" + JSONObject.quote(uri.toString())
                + ",name:" + JSONObject.quote(documentName(uri, pendingProjectName)) + "}";
        editor.evaluateJavascript("window.dispatchEvent(new CustomEvent('tablet-model-saved',"
                + "{detail:" + detail + "}))", null);
        if (error != null) notifyUser(error);
    }

    private Uri[] selectedDocuments(Intent data) {
        if (data == null) {
            return null;
        }
        if (data.getClipData() == null) {
            return data.getData() == null ? null : new Uri[] {data.getData()};
        }
        Uri[] documents = new Uri[data.getClipData().getItemCount()];
        for (int index = 0; index < documents.length; index++) {
            documents[index] = data.getClipData().getItemAt(index).getUri();
        }
        return documents;
    }

    private void writeProject(Uri destination, String content, String name, int flags, boolean binary) {
        try (OutputStream stream = getContentResolver().openOutputStream(destination, "wt")) {
            if (stream == null) {
                throw new IOException("Document provider returned no output stream");
            }
            if (binary) {
                // Decode aligned groups of four characters to limit temporary memory.
                final int chunk = 64 * 1024;
                for (int offset = 0; offset < content.length(); offset += chunk) {
                    String part = content.substring(offset, Math.min(offset + chunk, content.length()));
                    stream.write(Base64.decode(part, Base64.NO_WRAP));
                }
            } else {
                writeText(stream, content);
            }
            stream.flush();
        } catch (IOException | RuntimeException error) {
            Log.e("BlockbenchTablet", "Could not save project", error);
            runOnUiThread(() -> completeWrite(false));
            return;
        }
        runOnUiThread(() -> {
            if (name.toLowerCase(Locale.ROOT).endsWith(".bbmodel")) {
                rememberDocument(destination, name, flags);
            }
            completeWrite(true);
        });
    }

    private SharedPreferences projectPreferences() {
        return getSharedPreferences("projects", MODE_PRIVATE);
    }

    private JSONArray recentDocuments() {
        try {
            return new JSONArray(projectPreferences().getString("recent", "[]"));
        } catch (JSONException error) {
            Log.w("BlockbenchTablet", "Could not decode recent projects", error);
            return new JSONArray();
        }
    }

    private String documentName(Uri uri, String fallback) {
        try (Cursor cursor = getContentResolver().query(
                uri, new String[] {OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (cursor != null && cursor.moveToFirst() && cursor.getString(0) != null) {
                return cursor.getString(0);
            }
        } catch (RuntimeException error) {
            Log.w("BlockbenchTablet", "Could not read document name", error);
        }
        return fallback;
    }

    private void rememberDocument(Uri uri, String fallback, int flags) {
        if (uri == null || !"content".equals(uri.getScheme()) || (flags & READ_GRANT) == 0) {
            return;
        }
        String name = documentName(uri, fallback);
        if (name == null || !name.toLowerCase(Locale.ROOT).endsWith(".bbmodel")) {
            return;
        }
        try {
            getContentResolver().takePersistableUriPermission(uri, flags & ACCESS);
            updateRecent(uri, name);
        } catch (SecurityException error) {
            Log.w("BlockbenchTablet", "Provider does not allow reopening this document", error);
        }
    }

    private void updateRecent(Uri uri, String name) {
        String id = uri.toString();
        JSONArray previous = recentDocuments();
        JSONArray next = new JSONArray();
        try {
            next.put(new JSONObject().put("id", id).put("name", name));
            for (int index = 0; index < previous.length(); index++) {
                JSONObject entry = previous.optJSONObject(index);
                if (entry == null || entry.optString("id").equals(id)) {
                    continue;
                }
                if (next.length() < RECENT_LIMIT) {
                    next.put(entry);
                } else {
                    try {
                        getContentResolver().releasePersistableUriPermission(
                                Uri.parse(entry.getString("id")), ACCESS);
                    } catch (SecurityException error) {
                        Log.d("BlockbenchTablet", "Document permission already expired", error);
                    }
                }
            }
        } catch (JSONException error) {
            Log.w("BlockbenchTablet", "Could not update recent projects", error);
            return;
        }
        projectPreferences().edit().putString("recent", next.toString()).apply();
        if (editorReady()) {
            editor.evaluateJavascript("window.dispatchEvent(new Event('tablet-recent-changed'))", null);
        }
    }

    private void readRecent(Uri uri, String name) {
        try (InputStream stream = getContentResolver().openInputStream(uri)) {
            if (stream == null) {
                throw new IOException("Document provider returned no input stream");
            }
            InputStreamReader reader = new InputStreamReader(stream, StandardCharsets.UTF_8);
            StringBuilder content = new StringBuilder();
            char[] buffer = new char[8192];
            int length;
            while ((length = reader.read(buffer)) != -1) {
                content.append(buffer, 0, length);
            }
            String displayName = documentName(uri, name);
            runOnUiThread(() -> {
                if (editorReady()) {
                    updateRecent(uri, displayName);
                    editor.evaluateJavascript("window.dispatchEvent(new CustomEvent('tablet-open-project',"
                            + "{detail:{id:" + JSONObject.quote(uri.toString())
                            + ",name:" + JSONObject.quote(displayName)
                            + ",content:" + JSONObject.quote(content.toString()) + "}}))", null);
                }
            });
        } catch (IOException | RuntimeException error) {
            Log.w("BlockbenchTablet", "Could not reopen recent project", error);
            runOnUiThread(() -> {
                if (editorReady()) {
                    notifyUser("Could not reopen this project. Use Open Model to locate it.");
                }
            });
        }
    }

    private void completeWrite(boolean saved) {
        pendingProject = null;
        if (editorReady()) {
            finishSave(saved, saved ? null : "Could not write the file.");
        }
    }

    private void finishOpen(Uri[] result) {
        if (openCallback != null) {
            ValueCallback<Uri[]> callback = openCallback;
            openCallback = null;
            callback.onReceiveValue(result);
        }
    }

    private void finishSave(boolean saved, String error) {
        editor.evaluateJavascript("window.dispatchEvent(new CustomEvent('tablet-project-save',"
                + "{detail:" + saved + "}))", null);
        if (error != null) {
            notifyUser(error);
        }
    }

    private void notifyUser(String text) {
        Toast.makeText(this, text, Toast.LENGTH_LONG).show();
    }

    @Override
    protected void onDestroy() {
        finishOpen(null);
        fileWriter.shutdown();
        destroyEditor();
        super.onDestroy();
    }
}
