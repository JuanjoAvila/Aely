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
 * Usuario y contraseña de MyInvestor SOLO en este móvil, cifrados con una clave AES-256-GCM del
 * Android Keystore (no exportable: ni root sin el hardware ni una copia de prefs la descifran).
 * Opt-in explícito desde la tarjeta de MyInvestor; se borran al desconectar o con «Olvidar».
 * La app tiene allowBackup=false, y aunque no lo tuviera el texto cifrado no sirve sin la clave.
 *
 * Por qué existe (pieza 4, 01/12/2026): MyInvestor corta la sesión a las 10,0 h del login aunque
 * el refresh funcione (21 de 24 sesiones medidas). Solo un login nuevo la alarga.
 * NUNCA: al servidor, a logs, a la web. La web solo pide «haz login» y recibe la respuesta de MI.
 */
final class MiCredStore {
    private static final String ALIAS = "aely_mi_creds_v1";
    private static final String PREFS = "mi_creds";
    private static final char SEP = '\u0000';

    private MiCredStore() {}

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

    static synchronized void save(Context ctx, String customerId, String password) throws Exception {
        byte[] plain = (customerId + SEP + password).getBytes(StandardCharsets.UTF_8);
        try {
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.ENCRYPT_MODE, key(true));
            byte[] ct = c.doFinal(plain);
            prefs(ctx).edit()
                    .putString("iv", Base64.encodeToString(c.getIV(), Base64.NO_WRAP))
                    .putString("ct", Base64.encodeToString(ct, Base64.NO_WRAP))
                    .putLong("at", System.currentTimeMillis())
                    .commit();
        } finally {
            Arrays.fill(plain, (byte) 0);
        }
    }

    /** {customerId, password} o null si no hay o no se pueden descifrar (clave borrada, móvil restaurado…). */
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
            int i = s.indexOf(SEP);
            if (i <= 0 || i == s.length() - 1) return null;
            return new String[]{s.substring(0, i), s.substring(i + 1)};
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
