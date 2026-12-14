package net.fathernotimegames.blockbenchtablet;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.util.Log;
import android.webkit.JavascriptInterface;
import android.webkit.MimeTypeMap;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public final class EditorActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String ROOT = "/editor/";
    private static final int OPEN_MODEL = 1;
    private static final int SAVE_MODEL = 2;
    private final ExecutorService fileWriter = Executors.newSingleThreadExecutor();
    private WebView editor;
    private ValueCallback<Uri[]> openCallback;
    private String pendingProject;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        editor = new WebView(this);
        editor.getSettings().setJavaScriptEnabled(true);
        editor.getSettings().setDomStorageEnabled(true);
        editor.getSettings().setAllowFileAccess(false);
        editor.addJavascriptInterface(new ProjectStorage(), "TabletProjectStorage");
        editor.setWebViewClient(new LocalEditorClient());
        editor.setWebChromeClient(new DocumentChooser());
        setContentView(editor);
        editor.loadUrl("https://" + HOST + ROOT + "index.html");
    }

    private final class LocalEditorClient extends WebViewClient {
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

    private final class ProjectStorage {
        @JavascriptInterface
        public void saveProject(String name, String content) {
            runOnUiThread(() -> {
                if (isDestroyed() || isFinishing()) {
                    return;
                }
                if (pendingProject != null || openCallback != null) {
                    finishSave(false, "Another file operation is already open.");
                    return;
                }
                pendingProject = content;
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
        if (request == OPEN_MODEL) {
            finishOpen(result == RESULT_OK ? selectedDocuments(data) : null);
        } else if (request == SAVE_MODEL && pendingProject != null) {
            Uri destination = result == RESULT_OK && data != null ? data.getData() : null;
            if (destination == null) {
                pendingProject = null;
                finishSave(false, null);
                return;
            }
            String content = pendingProject;
            fileWriter.execute(() -> writeProject(destination, content));
        }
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

    private void writeProject(Uri destination, String content) {
        try (OutputStream stream = getContentResolver().openOutputStream(destination, "wt")) {
            if (stream == null) {
                throw new IOException("Document provider returned no output stream");
            }
            stream.write(content.getBytes(StandardCharsets.UTF_8));
            stream.flush();
        } catch (IOException | SecurityException error) {
            Log.e("BlockbenchTablet", "Could not save project", error);
            runOnUiThread(() -> completeWrite(false));
            return;
        }
        runOnUiThread(() -> completeWrite(true));
    }

    private void completeWrite(boolean saved) {
        pendingProject = null;
        if (!isDestroyed()) {
            finishSave(saved, saved ? null : "Could not write the project file.");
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
        editor.removeJavascriptInterface("TabletProjectStorage");
        editor.destroy();
        super.onDestroy();
    }
}
