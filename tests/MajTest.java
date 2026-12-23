import fr.monpoele.app.UpdateCore;
import java.io.File;
import java.util.*;

/** Suit la chaîne de mise à jour d'un téléphone : <build de l'APK> <dossier> <url>... (une url par lancement), affiche la version active. */
public class MajTest {
    public static void main(String[] a) throws Exception {
        final Map<String, String> m = new HashMap<String, String>();
        UpdateCore.Store st = new UpdateCore.Store() {
            public String get(String k) { return m.get(k); }
            public void put(String k, String v) { if (v == null) m.remove(k); else m.put(k, v); }
        };
        File root = new File(a[1]); root.mkdirs();
        for (int i = 2; i < a.length; i++) {
            UpdateCore u = new UpdateCore(st, root, Integer.parseInt(a[0]), "apk", a[i]);
            u.onStart();
            String r = u.check();
            if ("new".equals(r)) u.onStart();
            u.bootOk();
            System.out.println(r + " " + u.currentBuild() + " " + u.nameOf(u.currentBuild()));
        }
    }
}
