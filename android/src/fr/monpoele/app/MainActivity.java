package fr.monpoele.app;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.res.ColorStateList;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.Typeface;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.os.Handler;
import android.os.Looper;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.Charset;
import java.util.HashMap;
import java.util.Map;
import org.json.JSONObject;

/**
 * Mon Poêle : l'application web (dossier assets/www) affichée dans une WebView.
 * Les fichiers sont servis depuis l'APK sous https://appassets.androidplatform.net/
 * (origine sécurisée : stockage local et WebSocket chiffré vers flespi fonctionnent).
 */
public class MainActivity extends Activity {
    static final String HOST = "appassets.androidplatform.net";
    static final String BASE = "https://" + HOST + "/index.html";
    static final Charset UTF8 = Charset.forName("UTF-8");

    static final long RELAUNCH_AFTER = 3600L * 1000; // revenue après 1 h en arrière-plan : on refait le lancement complet

    WebView web;
    SharedPreferences prefs;
    UpdateCore upd;
    final Handler ui = new Handler(Looper.getMainLooper());
    long pausedAt = 0;
    boolean launching = false;
    // Écran de lancement Android (avant les pages) : sert à la mise à jour
    View cover; TextView coverMsg, coverPct; ProgressBar coverBar;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        prefs = getSharedPreferences("monpoele", MODE_PRIVATE);
        int bBuild = 0; String bName = "1.0";
        try {
            JSONObject v = new JSONObject(new String(readAll(getAssets().open("www/version.json")), UTF8));
            bBuild = v.optInt("build", 0); bName = v.optString("name", bName);
        } catch (Exception e) { /* pas de version.json */ }
        upd = new UpdateCore(new UpdateCore.Store() {
            public String get(String k) { return prefs.getString(k, null); }
            public void put(String k, String v) {
                if (v == null) prefs.edit().remove(k).commit(); else prefs.edit().putString(k, v).commit();
            }
        }, getFilesDir(), bBuild, bName, UpdateCore.GITHUB);
        upd.onStart();

        web = new WebView(this);
        FrameLayout root = new FrameLayout(this);
        root.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        root.addView(buildCover(), new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(root);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setUserAgentString(s.getUserAgentString() + " MonPoeleApp/" + version());

        web.addJavascriptInterface(new Bridge(), "MonPoeleAndroid");
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
                Uri u = req.getUrl();
                if (!HOST.equals(u.getHost())) return null;
                String path = u.getPath();
                if (path == null || path.equals("/") || path.isEmpty()) path = "/index.html";
                try {
                    InputStream in = null;
                    File dir = upd.activeDir();
                    if (dir != null) {
                        File f = new File(dir, path.substring(1));
                        if (f.isFile() && f.getCanonicalPath().startsWith(dir.getCanonicalPath() + File.separator)) in = new FileInputStream(f);
                    }
                    if (in == null) in = getAssets().open("www" + path);
                    Map<String, String> headers = new HashMap<String, String>();
                    headers.put("Cache-Control", "no-cache");
                    return new WebResourceResponse(mime(path), "utf-8", 200, "OK", headers, in);
                } catch (IOException e) {
                    return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found",
                            new HashMap<String, String>(), new ByteArrayInputStream(new byte[0]));
                }
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                // Les pages ont leur propre écran « Chargement en cours… » : on retire l'écran Android
                if (cover != null) cover.setVisibility(View.GONE);
                // Garde-fou : si une version téléchargée ne démarre pas en 25 s, retour à la précédente
                final int tried = upd.activeBuild();
                if (tried > 0 && tried == intPref(UpdateCore.K_TRYING)) {
                    ui.postDelayed(new Runnable() {
                        public void run() {
                            if (tried == upd.activeBuild() && tried == intPref(UpdateCore.K_TRYING)) {
                                upd.rollback();
                                web.loadUrl(BASE);
                            }
                        }
                    }, 25000);
                }
            }

            @SuppressWarnings("deprecation")
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                Uri u = Uri.parse(url);
                if (HOST.equals(u.getHost())) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception e) { /* aucune appli */ }
                return true;
            }
        });

        launch(hashFrom(getIntent()));
    }

    boolean night() {
        return (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
    }

    TextView text(String t, float sp, int color, boolean bold) {
        TextView v = new TextView(this);
        v.setText(t); v.setTextSize(TypedValue.COMPLEX_UNIT_SP, sp); v.setTextColor(color);
        v.setGravity(Gravity.CENTER);
        if (bold) v.setTypeface(Typeface.DEFAULT_BOLD);
        return v;
    }

    int dp(int v) { return (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics()); }

    /** Écran affiché au lancement : 🔥 Mon Poêle, puis « Mise à jour en cours… » et la barre si une mise à jour s'installe. */
    View buildCover() {
        boolean n = night();
        int bg = n ? 0xFF1B1612 : 0xFFFFF7F0, fg = n ? 0xFFF6ECE2 : 0xFF3A2414, muted = n ? 0xFFB5A493 : 0xFF8A6F5A, orange = 0xFFFF7A1A;
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);
        box.setBackgroundColor(bg);
        box.setPadding(dp(40), 0, dp(40), 0);
        box.setClickable(true); // bloque les appuis pendant la mise à jour
        box.addView(text("🔥", 64, fg, false));
        TextView title = text("Mon Poêle", 26, fg, true);
        title.setPadding(0, dp(8), 0, dp(24));
        box.addView(title);
        coverMsg = text("", 18, fg, false);
        box.addView(coverMsg);
        coverBar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        coverBar.setMax(100);
        coverBar.setProgressTintList(ColorStateList.valueOf(orange));
        coverBar.setProgressBackgroundTintList(ColorStateList.valueOf(n ? 0xFF43291A : 0xFFFFE0C8));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(14));
        lp.topMargin = dp(18);
        box.addView(coverBar, lp);
        coverPct = text("", 15, muted, false);
        coverPct.setPadding(0, dp(8), 0, 0);
        box.addView(coverPct);
        showBar(false);
        cover = box;
        return box;
    }

    void showBar(boolean on) {
        int v = on ? View.VISIBLE : View.GONE;
        coverBar.setVisibility(v); coverPct.setVisibility(v);
        if (!on) coverMsg.setText("");
    }

    /**
     * Lancement : la mise à jour se fait seulement ici, avant le chargement des pages.
     * Si une nouvelle version est publiée, elle est téléchargée avec la barre de progression, puis l'appli démarre dessus.
     */
    void launch(final String hash) {
        if (launching) return;
        launching = true;
        cover.setVisibility(View.VISIBLE);
        showBar(false);
        new Thread(new Runnable() {
            public void run() {
                final String res = upd.check(new UpdateCore.Listener() {
                    public void found(int build, String name) {
                        ui.post(new Runnable() { public void run() {
                            showBar(true);
                            coverMsg.setText("Mise à jour en cours…");
                            coverBar.setProgress(0); coverPct.setText("0 %");
                        } });
                    }
                    public void progress(final int pct) {
                        ui.post(new Runnable() { public void run() { coverBar.setProgress(pct); coverPct.setText(pct + " %"); } });
                    }
                });
                ui.post(new Runnable() { public void run() {
                    if ("new".equals(res)) {
                        upd.onStart(); // installe la version téléchargée
                        coverBar.setProgress(100); coverPct.setText("100 %");
                        coverMsg.setText("Mise à jour terminée ✓");
                        ui.postDelayed(new Runnable() { public void run() { openPages(hash); } }, 800);
                    } else if ("error".equals(res) && coverBar.getVisibility() == View.VISIBLE) {
                        // le téléchargement a échoué en cours de route : on garde la version actuelle
                        coverMsg.setText("Mise à jour impossible pour le moment. L'appli démarre normalement.");
                        coverPct.setText("");
                        ui.postDelayed(new Runnable() { public void run() { openPages(hash); } }, 2500);
                    } else {
                        openPages(hash); // rien de nouveau, ou serveur injoignable : démarrage normal
                    }
                } });
            }
        }).start();
    }

    void openPages(String hash) {
        launching = false;
        web.loadUrl(BASE + hash);
    }

    int intPref(String k) { try { return Integer.parseInt(prefs.getString(k, "0")); } catch (Exception e) { return 0; } }

    @Override
    protected void onResume() {
        super.onResume();
        // Revenue après plus d'une heure en arrière-plan : nouveau lancement complet (mise à jour éventuelle puis chargement)
        if (pausedAt > 0 && System.currentTimeMillis() - pausedAt > RELAUNCH_AFTER) launch("");
        pausedAt = 0;
    }

    @Override
    protected void onPause() {
        super.onPause();
        pausedAt = System.currentTimeMillis();
    }

    static byte[] readAll(InputStream in) throws IOException {
        java.io.ByteArrayOutputStream o = new java.io.ByteArrayOutputStream();
        byte[] b = new byte[8192]; int n;
        while ((n = in.read(b)) > 0) o.write(b, 0, n);
        in.close();
        return o.toByteArray();
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    /** Ouverture par un lien monpoele:setup=… : on passe le code à l'appli. */
    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        String code = codeFrom(intent);
        if (code != null) {
            web.evaluateJavascript("window.monpoeleApplyCode && window.monpoeleApplyCode('" + code + "')", null);
        }
    }

    @Override
    public void onBackPressed() {
        web.evaluateJavascript("(window.monpoeleBack && window.monpoeleBack()) ? 1 : 0", new ValueCallback<String>() {
            @Override
            public void onReceiveValue(String v) {
                if (!"1".equals(v)) moveTaskToBack(true);
            }
        });
    }

    @Override
    protected void onDestroy() {
        if (web != null) web.destroy();
        super.onDestroy();
    }

    /** Code de configuration (lettres base64url seulement) trouvé dans l'intention, ou null. */
    static String codeFrom(Intent intent) {
        if (intent == null || intent.getData() == null) return null;
        String s = intent.getData().toString();
        int i = s.indexOf("setup=");
        if (i < 0) return null;
        String c = s.substring(i + 6).replaceAll("[^A-Za-z0-9_-].*$", "");
        return c.length() >= 8 ? c : null;
    }

    static String hashFrom(Intent intent) {
        String c = codeFrom(intent);
        return c == null ? "" : "#setup=" + c;
    }

    static String mime(String path) {
        String p = path.toLowerCase();
        if (p.endsWith(".html")) return "text/html";
        if (p.endsWith(".js")) return "application/javascript";
        if (p.endsWith(".css")) return "text/css";
        if (p.endsWith(".png")) return "image/png";
        if (p.endsWith(".svg")) return "image/svg+xml";
        if (p.endsWith(".json") || p.endsWith(".webmanifest")) return "application/json";
        return "application/octet-stream";
    }

    String version() {
        try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionName; }
        catch (Exception e) { return "1"; }
    }

    /** Fonctions Android appelées par l'appli (window.MonPoeleAndroid). */
    class Bridge {
        @JavascriptInterface
        public String readClipboard() {
            try {
                ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                if (cm == null || !cm.hasPrimaryClip()) return "";
                ClipData clip = cm.getPrimaryClip();
                if (clip == null || clip.getItemCount() == 0) return "";
                CharSequence t = clip.getItemAt(0).coerceToText(MainActivity.this);
                return t == null ? "" : t.toString();
            } catch (Exception e) { return ""; }
        }

        @JavascriptInterface
        public void copy(final String text) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                    if (cm != null) cm.setPrimaryClip(ClipData.newPlainText("Mon Poêle", text));
                }
            });
        }

        @JavascriptInterface
        public void share(final String text) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    Intent send = new Intent(Intent.ACTION_SEND);
                    send.setType("text/plain");
                    send.putExtra(Intent.EXTRA_TEXT, text);
                    try { startActivity(Intent.createChooser(send, "Envoyer le code")); } catch (Exception e) { /* rien */ }
                }
            });
        }

        /** Enregistre un fichier texte dans Téléchargements. Renvoie "ok" ou "". */
        @JavascriptInterface
        public String saveFile(String name, String content) {
            byte[] data = content.getBytes(UTF8);
            try {
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentResolver r = getContentResolver();
                    ContentValues v = new ContentValues();
                    v.put("_display_name", name);
                    v.put("mime_type", "application/json");
                    v.put("relative_path", "Download/");
                    Uri uri = r.insert(Uri.parse("content://media/external/downloads"), v);
                    if (uri == null) return "";
                    OutputStream o = r.openOutputStream(uri);
                    if (o == null) return "";
                    o.write(data); o.close();
                    return "ok";
                }
                File dir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
                if (!dir.exists() && !dir.mkdirs()) return "";
                FileOutputStream f = new FileOutputStream(new File(dir, name));
                f.write(data); f.close();
                return "ok";
            } catch (Exception e) { return ""; }
        }

        @JavascriptInterface
        public String version() { return MainActivity.this.version(); }

        /* Copie des réglages de l'appli (clés monpoele.*) dans la mémoire d'Android */
        @JavascriptInterface
        public void storeSet(String k, String v) { if (k != null && k.startsWith("monpoele.")) prefs.edit().putString("ls:" + k, v).commit(); }

        @JavascriptInterface
        public void storeRemove(String k) { if (k != null) prefs.edit().remove("ls:" + k).commit(); }

        @JavascriptInterface
        public String storeAll() {
            JSONObject o = new JSONObject();
            try {
                for (Map.Entry<String, ?> e : prefs.getAll().entrySet())
                    if (e.getKey().startsWith("ls:") && e.getValue() instanceof String) o.put(e.getKey().substring(3), e.getValue());
            } catch (Exception e) { /* rien */ }
            return o.toString();
        }

        /* Mises à jour */
        @JavascriptInterface
        public String updateInfo() {
            JSONObject o = new JSONObject();
            try {
                int b = upd.currentBuild();
                o.put("build", b); o.put("name", upd.nameOf(b));
                o.put("state", prefs.getString(UpdateCore.K_STATE, ""));
                o.put("error", prefs.getString(UpdateCore.K_ERROR, ""));
                o.put("lastCheck", Long.parseLong(prefs.getString(UpdateCore.K_LAST, "0")));
                o.put("ready", upd.hasReady());
            } catch (Exception e) { /* rien */ }
            return o.toString();
        }

        /** Vérifie s'il existe une version plus récente, sans la télécharger (elle s'installera au prochain lancement). */
        @JavascriptInterface
        public void checkUpdate() {
            new Thread(new Runnable() {
                public void run() {
                    upd.peek();
                    ui.post(new Runnable() {
                        public void run() { web.evaluateJavascript("window.monpoeleUpdateState && window.monpoeleUpdateState()", null); }
                    });
                }
            }).start();
        }

        /** « Mettre à jour maintenant » : refait le lancement (écran de mise à jour puis chargement). */
        @JavascriptInterface
        public void updateNow() {
            ui.post(new Runnable() { public void run() { launch(""); } });
        }

        @JavascriptInterface
        public void bootOk() { upd.bootOk(); }
    }
}
