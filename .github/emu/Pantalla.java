package test.ficticio;
/** Apunta en el registro el enlace que recibe y lo enseña. Sirve para la app y para el navegador ficticios. */
public class Pantalla extends android.app.Activity {
    @Override protected void onCreate(android.os.Bundle b) { super.onCreate(b); mira(getIntent()); }
    @Override protected void onNewIntent(android.content.Intent i) { super.onNewIntent(i); mira(i); }
    private void mira(android.content.Intent i) {
        String u = i == null ? null : i.getDataString();
        android.util.Log.i("FICTICIO", "ABRE " + getPackageName() + " " + u);
        android.widget.TextView t = new android.widget.TextView(this);
        t.setText("\n\n\n\n" + getPackageName() + "\n\n" + u); t.setTextSize(22); t.setPadding(40, 200, 40, 40); setContentView(t);
    }
}
