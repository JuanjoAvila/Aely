package com.micartera.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;

import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.util.Arrays;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/**
 * Usuario, contraseña y (opcional) semilla TOTP de DEGIRO SOLO en este móvil, cifrados con una
 * clave AES-256-GCM del Android Keystore (no exportable). Mismo esquema que MiCredStore (pieza 4).
 * Opt-in explícito en la hoja de DEGIRO; se borran al desconectar. Pieza 7, 01/12/2026: sin esto
 * una sesión de DEGIRO caducada pide clave + código cada vez; con esto el worker vuelve a entrar.
 * NUNCA: al servidor, a logs, a la web.
 */
final class DgCredStore {
    private static final String ALIAS = "aely_dg_creds_v1";
    private static final String PREFS = "dg_creds";
    private static final char SEP = '\u0000';

    private DgCredStore() {}

    private static SharedPreferences prefs(Context ctx) {
        return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    private static SecretKey key(boolean create) throws Exception {
        KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        if (!ks.containsAlias(ALIAS)) {
            if (!create) return null;
            KeyGenerator kg = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
            kg.init(new KeyGenParameterSpec.Builder(ALIAS,
                    KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                    .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                    .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                    .setKeySize(256)
                    .build());
            return kg.generateKey();
        }
        return (SecretKey) ks.getKey(ALIAS, null);
    }

    static synchronized void save(Context ctx, String user, String password, String seed) throws Exception {
        byte[] plain = (user + SEP + password + SEP + (seed == null ? "" : seed)).getBytes(StandardCharsets.UTF_8);
        try {
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.ENCRYPT_MODE, key(true));
            byte[] ct = c.doFinal(plain);
            prefs(ctx).edit()
                    .putString("iv", Base64.encodeToString(c.getIV(), Base64.NO_WRAP))
                    .putString("ct", Base64.encodeToString(ct, Base64.NO_WRAP))
                    .putLong("at", System.currentTimeMillis())
                    .putBoolean("seed", seed != null && !seed.isEmpty())
                    .commit();
        } finally {
            Arrays.fill(plain, (byte) 0);
        }
    }

    /** {usuario, contraseña, semilla ("" si no hay)} o null si no hay o no se pueden descifrar (clave borrada, móvil restaurado…). */
    static synchronized String[] load(Context ctx) {
        SharedPreferences p = prefs(ctx);
        String iv = p.getString("iv", null), ct = p.getString("ct", null);
        if (iv == null || ct == null) return null;
        byte[] plain = null;
        try {
            SecretKey k = key(false);
            if (k == null) return null;
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.DECRYPT_MODE, k, new GCMParameterSpec(128, Base64.decode(iv, Base64.NO_WRAP)));
            plain = c.doFinal(Base64.decode(ct, Base64.NO_WRAP));
            String s = new String(plain, StandardCharsets.UTF_8);
            int i = s.indexOf(SEP), j = i < 0 ? -1 : s.indexOf(SEP, i + 1);
            if (i <= 0 || j < 0 || j == i + 1) return null;
            return new String[]{s.substring(0, i), s.substring(i + 1, j), s.substring(j + 1)};
        } catch (Exception e) {
            return null;
        } finally {
            if (plain != null) Arrays.fill(plain, (byte) 0);
        }
    }

    static boolean saved(Context ctx) {
        SharedPreferences p = prefs(ctx);
        return p.contains("ct") && p.contains("iv");
    }

    static boolean hasSeed(Context ctx) {
        return prefs(ctx).getBoolean("seed", false);
    }

    static long savedAt(Context ctx) {
        return prefs(ctx).getLong("at", 0);
    }

    static synchronized void clear(Context ctx) {
        prefs(ctx).edit().clear().commit();
        try {
            KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
            ks.load(null);
            if (ks.containsAlias(ALIAS)) ks.deleteEntry(ALIAS);
        } catch (Exception ignored) {}
    }
}
