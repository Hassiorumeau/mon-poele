package fr.monpoele.app;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Mises à jour automatiques des pages de l'appli (sans Android : testable sur un PC).
 *
 * Le dossier « mise-a-jour » du dépôt GitHub contient version.json et les fichiers de la version, dans leur propre dossier :
 *   {"build": 8, "name": "1.7", "dir": "v8", "files": {"app.js": "<sha256>", "index.html": "<sha256>", ...}}
 * Un dossier par version : GitHub garde les fichiers 5 minutes en cache, deux versions ne doivent pas se mélanger.
 * L'appli télécharge une version plus récente dans un dossier à part, vérifie chaque fichier (sha256),
 * puis l'active à la prochaine ouverture. Si elle ne démarre pas (pas de bootOk), retour à la version d'avant.
 */
public class UpdateCore {
    /** Suivi d'un téléchargement : found() quand une nouvelle version est trouvée, puis progress(0..100). */
    public interface Listener {
        void found(int build, String name);
        void progress(int percent);
    }

    public interface Store {
        String get(String k);
        void put(String k, String v);
    }

    public static final String K_ACTIVE = "upd.active", K_PREV = "upd.prev", K_READY = "upd.ready",
            K_TRYING = "upd.trying", K_TRIES = "upd.tries", K_BAD = "upd.bad", K_STATE = "upd.state",
            K_ERROR = "upd.error", K_LAST = "upd.last";
    /** Seule source des mises à jour : le dépôt GitHub public de l'appli (rien à saisir sur le téléphone). */
    public static final String GITHUB = "https://raw.githubusercontent.com/Hassiorumeau/mon-poele/main/mise-a-jour/";
    static final Pattern NAME_OK = Pattern.compile("^[A-Za-z0-9._-]+(/[A-Za-z0-9._-]+)*$");

    final Store st;
    final File root;          // dossier privé de l'appli, contient www-<build>/
    final int bundledBuild;   // version incluse dans l'APK
    final String bundledName;
    final String base;        // adresse du dossier des mises à jour, terminée par /

    public UpdateCore(Store st, File root, int bundledBuild, String bundledName, String base) {
        this.base = base; this.st = st; this.root = root; this.bundledBuild = bundledBuild; this.bundledName = bundledName;
    }

    int num(String k) { try { return Integer.parseInt(st.get(k)); } catch (Exception e) { return 0; } }
    void set(String k, int v) { st.put(k, v == 0 ? null : String.valueOf(v)); }

    /** Version téléchargée en service (0 = celle de l'APK). */
    public int activeBuild() { return num(K_ACTIVE); }
    public int currentBuild() { int a = activeBuild(); return a > 0 ? a : bundledBuild; }
    public File activeDir() { int a = activeBuild(); return a > 0 ? new File(root, "www-" + a) : null; }

    /**
     * À appeler à chaque démarrage, avant de charger la page.
     * Active une version prête, ou revient en arrière si la dernière n'a pas démarré.
     */
    public void onStart() {
        int a = activeBuild();
        // APK plus récent que la version téléchargée : on reprend celle de l'APK
        if (a > 0 && (a <= bundledBuild || !new File(root, "www-" + a + "/index.html").exists())) { set(K_ACTIVE, 0); set(K_TRYING, 0); a = 0; }
        int trying = num(K_TRYING);
        if (trying > 0 && trying == a) {
            int tries = num(K_TRIES);
            if (tries >= 2) { rollback(); }
            else set(K_TRIES, tries + 1);
        }
        int ready = num(K_READY);
        if (ready > currentBuild() && ready != num(K_BAD) && new File(root, "www-" + ready + "/index.html").exists()) {
            set(K_PREV, activeBuild());
            set(K_ACTIVE, ready);
            set(K_READY, 0);
            set(K_TRYING, ready);
            set(K_TRIES, 1);
        }
        cleanup();
    }

    /** La page a démarré correctement. */
    public void bootOk() {
        if (num(K_TRYING) == activeBuild()) { set(K_TRYING, 0); set(K_TRIES, 0); }
    }

    /** La version active ne démarre pas : retour à la précédente, et cette version est écartée. */
    public void rollback() {
        int a = activeBuild();
        if (a == 0) return;
        st.put(K_BAD, String.valueOf(a));
        int prev = num(K_PREV);
        set(K_ACTIVE, prev > bundledBuild && new File(root, "www-" + prev + "/index.html").exists() ? prev : 0);
        set(K_TRYING, 0); set(K_TRIES, 0);
        st.put(K_STATE, "bad");
    }

    public boolean hasReady() { int r = num(K_READY); return r > currentBuild(); }

    /** Vérifie l'adresse de mise à jour et télécharge une version plus récente. Renvoie l'état. */
    public String check() { return check(null); }

    /** Numéro de la version publiée (sans rien télécharger d'autre), ou -1 si injoignable. */
    public int peek() {
        st.put(K_LAST, String.valueOf(System.currentTimeMillis()));
        try {
            String json = new String(get(base + "version.json?t=" + System.currentTimeMillis(), 200 * 1024, 5000), "UTF-8");
            int build = Integer.parseInt(field(json, "build"));
            boolean newer = build > currentBuild() && !String.valueOf(build).equals(st.get(K_BAD));
            done(newer ? "available" : "ok");
            return build;
        } catch (Exception e) {
            st.put(K_ERROR, e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage());
            st.put(K_STATE, "error");
            return -1;
        }
    }

    public synchronized String check(Listener l) {
        st.put(K_LAST, String.valueOf(System.currentTimeMillis()));
        try {
            String json = new String(get(base + "version.json?t=" + System.currentTimeMillis(), 200 * 1024, 5000), "UTF-8");
            int build = Integer.parseInt(field(json, "build"));
            Map<String, String> files = files(json);
            Map<String, String> sizes = files(json, "sizes", "\\d+");
            if (files.isEmpty() || !files.containsKey("index.html")) throw new IOException("version.json incomplet");
            int known = Math.max(currentBuild(), num(K_READY));
            if (build <= known || String.valueOf(build).equals(st.get(K_BAD))) { done("ok"); return "ok"; }
            if (l != null) { l.found(build, field(json, "name")); l.progress(0); }
            long total = 0, doneBytes = 0;
            for (String n : files.keySet()) { try { total += Long.parseLong(sizes.get(n)); } catch (Exception e) { total = 0; break; } }
            int count = 0;
            String dir0 = field(json, "dir");
            if (!dir0.isEmpty() && (!NAME_OK.matcher(dir0).matches() || dir0.contains(".."))) throw new IOException("dossier refusé : " + dir0);
            String from = dir0.isEmpty() ? base : base + dir0 + "/";
            File tmp = new File(root, "www-" + build + ".tmp");
            deleteTree(tmp);
            for (Map.Entry<String, String> f : files.entrySet()) {
                String name = f.getKey();
                if (!NAME_OK.matcher(name).matches() || name.contains("..")) throw new IOException("nom de fichier refusé : " + name);
                byte[] data = get(from + name + "?v=" + build, 8 * 1024 * 1024, 15000);
                if (!sha256(data).equalsIgnoreCase(f.getValue())) throw new IOException("fichier abîmé : " + name);
                File out = new File(tmp, name);
                out.getParentFile().mkdirs();
                FileOutputStream o = new FileOutputStream(out);
                try { o.write(data); } finally { o.close(); }
                count++; doneBytes += data.length;
                if (l != null) l.progress((int) Math.min(100, total > 0 ? doneBytes * 100 / total : count * 100L / files.size()));
            }
            File dir = new File(root, "www-" + build);
            deleteTree(dir);
            if (!tmp.renameTo(dir)) throw new IOException("enregistrement impossible");
            st.put("upd.name." + build, field(json, "name"));
            set(K_READY, build);
            done("new");
            return "new";
        } catch (Exception e) {
            st.put(K_ERROR, e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage());
            st.put(K_STATE, "error");
            return "error";
        }
    }

    void done(String state) { st.put(K_STATE, state); st.put(K_ERROR, null); }

    public String nameOf(int build) {
        if (build <= 0 || build == bundledBuild) return bundledName;
        String n = st.get("upd.name." + build);
        return n == null || n.isEmpty() ? String.valueOf(build) : n;
    }

    /** Garde seulement les dossiers utiles (active, précédente, prête). */
    void cleanup() {
        File[] list = root.listFiles();
        if (list == null) return;
        for (File f : list) {
            String n = f.getName();
            if (!n.startsWith("www-")) continue;
            String b = n.substring(4);
            if (b.equals(String.valueOf(activeBuild())) || b.equals(st.get(K_PREV)) || b.equals(st.get(K_READY))) continue;
            deleteTree(f);
        }
    }

    static void deleteTree(File f) {
        if (f == null || !f.exists()) return;
        File[] c = f.listFiles();
        if (c != null) for (File x : c) deleteTree(x);
        f.delete();
    }

    static byte[] get(String url, int max, int timeout) throws IOException {
        if (!url.startsWith("https://") && !url.startsWith("http://127.0.0.1") && !url.startsWith("http://localhost"))
            throw new IOException("adresse non sécurisée (https obligatoire)");
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(timeout);
        c.setReadTimeout(timeout);
        c.setUseCaches(false);
        c.setInstanceFollowRedirects(true);
        try {
            int code = c.getResponseCode();
            if (code != 200) throw new IOException("erreur " + code + " sur " + url.replaceAll("\\?.*$", "").replaceAll("^.*/", ""));
            InputStream in = c.getInputStream();
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[16384];
            int n;
            while ((n = in.read(buf)) > 0) {
                out.write(buf, 0, n);
                if (out.size() > max) throw new IOException("fichier trop gros");
            }
            in.close();
            return out.toByteArray();
        } finally { c.disconnect(); }
    }

    static String sha256(byte[] d) throws Exception {
        byte[] h = MessageDigest.getInstance("SHA-256").digest(d);
        StringBuilder sb = new StringBuilder();
        for (byte b : h) sb.append(String.format("%02x", b));
        return sb.toString();
    }

    /** Lecture simple de version.json (pas de bibliothèque JSON hors Android). */
    static String field(String json, String key) {
        Matcher m = Pattern.compile("\"" + key + "\"\\s*:\\s*(\"([^\"]*)\"|(-?\\d+))").matcher(json);
        if (!m.find()) return "";
        return m.group(2) != null ? m.group(2) : m.group(3);
    }

    static Map<String, String> files(String json) { return files(json, "files", "\"([0-9a-fA-F]{64})\""); }

    static Map<String, String> files(String json, String key, String valueRe) {
        Map<String, String> r = new LinkedHashMap<String, String>();
        Matcher blk = Pattern.compile("\"" + key + "\"\\s*:\\s*\\{([^}]*)\\}").matcher(json);
        if (!blk.find()) return r;
        Matcher m = Pattern.compile("\"([^\"]+)\"\\s*:\\s*\"?(" + valueRe.replace("\"", "") + ")\"?").matcher(blk.group(1));
        while (m.find()) r.put(m.group(1), m.group(2));
        return r;
    }

    /** Pour les tests : liste les clés. */
    static String dump(Map<String, String> m) {
        StringBuilder sb = new StringBuilder();
        for (Iterator<String> it = m.keySet().iterator(); it.hasNext();) { String k = it.next(); sb.append(k).append('=').append(m.get(k)).append(' '); }
        return sb.toString();
    }
}
