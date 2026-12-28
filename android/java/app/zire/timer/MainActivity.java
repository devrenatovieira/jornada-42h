package app.zire.timer;

import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.ActivityNotFoundException;
import android.content.ComponentName;
import android.content.Intent;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.ZoneId;

/** O Zire Timer (o próprio site, que também funciona offline) com uma ponte para o widget. */
public final class MainActivity extends Activity {
    private static final int PICK_FILE = 1;
    private static final int SAVE_FILE = 2;

    private WebView web;
    private View fullscreenView;
    private WebChromeClient.CustomViewCallback fullscreenCallback;
    private ValueCallback<Uri[]> fileCallback;
    private String fileToSave = "";

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        web.setBackgroundColor(0xFF021D16);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false); // o vídeo do logo, sem som, começa sozinho
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        web.addJavascriptInterface(new Bridge(), "ZireAndroid");
        web.setWebViewClient(new Browser());
        web.setWebChromeClient(new Chrome());
        setContentView(web);
        if (state == null || web.restoreState(state) == null) web.loadUrl(Config.APP_URL);
    }

    @Override
    protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        web.saveState(state);
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
    }

    @Override
    protected void onPause() {
        web.onPause();
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        web.destroy();
        super.onDestroy();
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (fullscreenView != null) fullscreenCallback.onCustomViewHidden();
        else if (web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        Uri uri = result == RESULT_OK && data != null ? data.getData() : null;
        if (request == PICK_FILE && fileCallback != null) {
            fileCallback.onReceiveValue(uri == null ? null : new Uri[] {uri});
            fileCallback = null;
        } else if (request == SAVE_FILE && uri != null) {
            try (OutputStream out = getContentResolver().openOutputStream(uri)) {
                out.write(fileToSave.getBytes(StandardCharsets.UTF_8));
            } catch (IOException e) {
                android.widget.Toast.makeText(this, R.string.save_failed, android.widget.Toast.LENGTH_LONG).show();
            }
        }
    }

    /** Só o próprio site abre aqui (e enxerga a ponte); o resto vai para o navegador. */
    private final class Browser extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            if (request.getUrl().toString().startsWith(Config.APP_URL)) return false;
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, request.getUrl()));
            } catch (ActivityNotFoundException ignored) {
                // nenhum app abre este endereço
            }
            return true;
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
            // Só na primeira abertura: depois o Service Worker atende sem internet.
            if (request.isForMainFrame()) {
                view.loadDataWithBaseURL(null, getString(R.string.offline_page, Config.APP_URL), "text/html", "utf-8", null);
            }
        }
    }

    private final class Chrome extends WebChromeClient {
        /** Sem o ícone cinza de "play" enquanto o vídeo do logo carrega. */
        @Override
        public Bitmap getDefaultVideoPoster() {
            return Bitmap.createBitmap(1, 1, Bitmap.Config.ARGB_8888);
        }

        @Override
        public void onShowCustomView(View view, CustomViewCallback callback) {
            fullscreenView = view;
            fullscreenCallback = callback;
            ((FrameLayout) getWindow().getDecorView()).addView(view, new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
            setBarsHidden(true);
        }

        @Override
        public void onHideCustomView() {
            if (fullscreenView == null) return;
            ((ViewGroup) fullscreenView.getParent()).removeView(fullscreenView);
            fullscreenView = null;
            setBarsHidden(false);
        }

        @Override
        public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
            if (fileCallback != null) fileCallback.onReceiveValue(null);
            fileCallback = callback;
            try {
                startActivityForResult(params.createIntent(), PICK_FILE);
                return true;
            } catch (ActivityNotFoundException e) {
                fileCallback = null;
                return false;
            }
        }
    }

    @SuppressWarnings("deprecation")
    private void setBarsHidden(boolean hidden) {
        getWindow().getDecorView().setSystemUiVisibility(hidden
                ? View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                : View.SYSTEM_UI_FLAG_VISIBLE);
    }

    /** Usada por src/services/widget.js. Os métodos rodam fora da thread da tela. */
    private final class Bridge {
        /** Chegada de hoje guardada no widget, "HH:MM" (vazio se não houver). */
        @JavascriptInterface
        public String arrival() {
            Shift shift = new ShiftStore(MainActivity.this).load();
            return shift.isToday(Instant.now(), ZoneId.systemDefault()) ? Shift.format(shift.entry) : "";
        }

        /** A chegada veio do botão do widget e a página ainda não confirmou que a gravou. */
        @JavascriptInterface
        public boolean arrivalPending() {
            return new ShiftStore(MainActivity.this).isPending();
        }

        @JavascriptInterface
        public void confirmArrival() {
            ShiftStore store = new ShiftStore(MainActivity.this);
            store.save(store.load(), false);
        }

        /** Chegada de hoje ("" se não houver), janela de entrada e adiantamento do relógio do ponto. */
        @JavascriptInterface
        public void setShift(String date, String entry, String min, String max, int offset) {
            ShiftStore store = new ShiftStore(MainActivity.this);
            if (store.isPending()) return; // a página ainda vai ler a chegada do widget
            try {
                store.save(Shift.of(date, entry, min, max, offset), false);
            } catch (IllegalArgumentException e) {
                return;
            }
            TimerWidget.refresh(MainActivity.this);
        }

        /** Pede ao sistema para colocar o widget na tela inicial. */
        @JavascriptInterface
        public boolean addWidget() {
            AppWidgetManager manager = getSystemService(AppWidgetManager.class);
            return manager.isRequestPinAppWidgetSupported()
                    && manager.requestPinAppWidget(new ComponentName(MainActivity.this, TimerWidget.class), null, null);
        }

        /** O WebView não baixa arquivos criados na página: a pessoa escolhe onde salvar. */
        @JavascriptInterface
        public void saveJson(String name, String content) {
            runOnUiThread(() -> {
                fileToSave = content;
                startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT)
                        .addCategory(Intent.CATEGORY_OPENABLE)
                        .setType("application/json")
                        .putExtra(Intent.EXTRA_TITLE, name), SAVE_FILE);
            });
        }
    }
}
