package app.zire.timer;

import android.Manifest;
import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.ActivityNotFoundException;
import android.content.ComponentName;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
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
    /** Pedido de permissão feito sozinho na primeira abertura. */
    private static final int ASK_FIRST = 3;
    /** Pedido feito pelo botão "Avisar na saída". */
    private static final int ASK_BUTTON = 4;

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
        ShiftStore store = new ShiftStore(this);
        if (store.remindersOn() && !ExitReminder.isAllowed(this) && store.shouldAskPermission()) askPermission(ASK_FIRST);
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
        remindersChanged(); // a permissão pode ter mudado nas configurações do Android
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
    public void onRequestPermissionsResult(int request, String[] permissions, int[] results) {
        // Recusada de vez, o Android nem mostra a pergunta: só resta a tela de configurações.
        if (request == ASK_BUTTON && !ExitReminder.isAllowed(this)
                && !(Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS))) {
            openNotificationSettings();
        }
        remindersChanged();
    }

    /** Até o Android 12 não há pergunta: as notificações só ficam bloqueadas pelas configurações. */
    private void askPermission(int request) {
        boolean canAsk = Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED;
        if (canAsk) requestPermissions(new String[] {Manifest.permission.POST_NOTIFICATIONS}, request);
        else if (request == ASK_BUTTON) openNotificationSettings();
    }

    private void openNotificationSettings() {
        startActivity(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName()));
    }

    /** Refaz o agendamento e avisa a página (src/services/reminders.js). */
    private void remindersChanged() {
        ExitReminder.schedule(this);
        web.evaluateJavascript("window.dispatchEvent(new Event('zire-reminders'))", null);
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
            Shift before = store.load();
            Shift shift;
            try {
                shift = Shift.of(date, entry, min, max, offset);
            } catch (IllegalArgumentException e) {
                return;
            }
            store.save(shift, false);
            if (!shift.sameExit(before)) ExitReminder.clear(MainActivity.this);
            ExitReminder.schedule(MainActivity.this);
            TimerWidget.refresh(MainActivity.this);
        }

        /** Lembretes de saída: "on", "off" (desativados pela pessoa) ou "denied" (falta a permissão do Android). */
        @JavascriptInterface
        public String reminders() {
            if (!new ShiftStore(MainActivity.this).remindersOn()) return "off";
            return ExitReminder.isAllowed(MainActivity.this) ? "on" : "denied";
        }

        /** Liga ou desliga; se faltar a permissão, pede. A página recebe o evento "zire-reminders" no fim. */
        @JavascriptInterface
        public void setReminders(boolean on) {
            runOnUiThread(() -> {
                new ShiftStore(MainActivity.this).setReminders(on);
                if (!on) ExitReminder.clear(MainActivity.this);
                if (on && !ExitReminder.isAllowed(MainActivity.this)) askPermission(ASK_BUTTON);
                else remindersChanged();
            });
        }

        /** Versão instalada, ex.: "1.1.0". */
        @JavascriptInterface
        public String version() {
            return Config.VERSION;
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
