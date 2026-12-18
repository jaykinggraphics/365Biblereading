package com.dailyword365.admin;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.activity.OnBackPressedCallback;
import androidx.annotation.NonNull;
import androidx.biometric.BiometricManager;
import androidx.biometric.BiometricPrompt;
import androidx.core.content.ContextCompat;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.BridgeActivity;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

public class MainActivity extends BridgeActivity {
    private static final String ADMIN_ORIGIN = "https://365biblereading.pages.dev/admin/";
    private static final String BIOMETRIC_PREFS = "dw_admin_biometric_login";
    private static final String BIOMETRIC_KEY_ALIAS = "daily_word_admin_biometric_v1";
    private static final String AUTOFILL_PREFS = "dw_admin_autofill_logins_v1";
    private static final String AUTOFILL_KEY_ALIAS = "daily_word_admin_autofill_v1";
    private final Object autofillLock = new Object();
    private static final int MAX_DOWNLOAD_BYTES = 16 * 1024 * 1024;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        WindowCompat.setDecorFitsSystemWindows(getWindow(), true);
        View rootView = findViewById(android.R.id.content);
        if (rootView != null) {
            ViewCompat.setOnApplyWindowInsetsListener(rootView, (v, windowInsets) -> {
                Insets bars = windowInsets.getInsets(
                    WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
                );
                Insets ime = windowInsets.getInsets(WindowInsetsCompat.Type.ime());
                int bottomInset = Math.max(bars.bottom, ime.bottom);
                v.setPadding(bars.left, bars.top, bars.right, bottomInset);
                return WindowInsetsCompat.CONSUMED;
            });
        }

        WebView webView = getBridge() != null ? getBridge().getWebView() : null;
        if (webView != null) {
            WebSettings settings = webView.getSettings();
            settings.setDomStorageEnabled(true);
            settings.setDatabaseEnabled(true);
            settings.setCacheMode(WebSettings.LOAD_DEFAULT);
            settings.setAllowFileAccess(true);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                webView.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_YES);
            }
            webView.addJavascriptInterface(new DailyWordAdminAndroidBridge(), "DailyWordAdminAndroid");
        }

        final OnBackPressedCallback backCallback = new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView activeWebView = getBridge() != null ? getBridge().getWebView() : null;
                if (activeWebView == null) {
                    setEnabled(false);
                    getOnBackPressedDispatcher().onBackPressed();
                    if (!isFinishing()) setEnabled(true);
                    return;
                }

                String adminBackScript =
                    "(function(){" +
                    "try{" +
                    "if(window.DW&&window.DW.Android&&typeof window.DW.Android.handleBackPress==='function'){" +
                    "return window.DW.Android.handleBackPress();" +
                    "}" +
                    "}catch(e){}" +
                    "return 'none';" +
                    "})()";

                activeWebView.evaluateJavascript(adminBackScript, value -> {
                    if ("\"closed\"".equals(value) || "\"navigated\"".equals(value)) {
                        return;
                    }
                    if (activeWebView.canGoBack()) {
                        activeWebView.goBack();
                        return;
                    }
                    setEnabled(false);
                    getOnBackPressedDispatcher().onBackPressed();
                    if (!isFinishing()) setEnabled(true);
                });
            }
        };
        getOnBackPressedDispatcher().addCallback(this, backCallback);
    }

    private String getCurrentWebUrlSafe() {
        WebView webView = getBridge() != null ? getBridge().getWebView() : null;
        if (webView == null) return "";
        if (android.os.Looper.myLooper() == android.os.Looper.getMainLooper()) {
            String u = webView.getUrl();
            return u != null ? u : "";
        }
        final String[] holder = new String[] { "" };
        final java.util.concurrent.CountDownLatch latch = new java.util.concurrent.CountDownLatch(1);
        runOnUiThread(() -> {
            try {
                String u = webView.getUrl();
                if (u != null) holder[0] = u;
            } finally {
                latch.countDown();
            }
        });
        try {
            latch.await(400, java.util.concurrent.TimeUnit.MILLISECONDS);
        } catch (InterruptedException ignored) {
            Thread.currentThread().interrupt();
        }
        return holder[0];
    }

    private boolean isAdminLoginContext() {
        String url = getCurrentWebUrlSafe();
        return url.startsWith("https://365biblereading.pages.dev/admin")
            || url.startsWith("https://localhost/admin")
            || url.startsWith("capacitor://localhost/admin");
    }

    private boolean isStrongBiometricAvailable() {
        BiometricManager manager = BiometricManager.from(this);
        int res = manager.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG);
        return res == BiometricManager.BIOMETRIC_SUCCESS;
    }

    private SharedPreferences biometricPreferences() {
        return getSharedPreferences(BIOMETRIC_PREFS, MODE_PRIVATE);
    }

    private SecretKey getOrCreateBiometricKey() throws Exception {
        KeyStore keyStore = KeyStore.getInstance("AndroidKeyStore");
        keyStore.load(null);
        if (keyStore.containsAlias(BIOMETRIC_KEY_ALIAS)) {
            KeyStore.Entry entry = keyStore.getEntry(BIOMETRIC_KEY_ALIAS, null);
            if (entry instanceof KeyStore.SecretKeyEntry) {
                return ((KeyStore.SecretKeyEntry) entry).getSecretKey();
            }
        }
        KeyGenerator keyGenerator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        KeyGenParameterSpec spec = new KeyGenParameterSpec.Builder(
            BIOMETRIC_KEY_ALIAS,
            KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT
        )
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .build();
        keyGenerator.init(spec);
        return keyGenerator.generateKey();
    }

    private Cipher createBiometricCipher(boolean encryptMode) throws Exception {
        SecretKey key = getOrCreateBiometricKey();
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        if (encryptMode) {
            cipher.init(Cipher.ENCRYPT_MODE, key);
        } else {
            String ivBase64 = biometricPreferences().getString("iv", "");
            if (ivBase64.isEmpty()) throw new IllegalStateException("Missing IV");
            byte[] iv = Base64.decode(ivBase64, Base64.NO_WRAP);
            cipher.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(128, iv));
        }
        return cipher;
    }

    private void dispatchBiometricEvent(String eventName, String detailJson) {
        WebView webView = getBridge() != null ? getBridge().getWebView() : null;
        if (webView == null) return;
        webView.post(() -> webView.evaluateJavascript(
            "window.dispatchEvent(new CustomEvent(" + JSONObject.quote(eventName) + ",{detail:" + detailJson + "}));",
            null
        ));
    }

    private void showBiometricPrompt(boolean encrypt, String refreshToken) {
        if (!isAdminLoginContext() || !isStrongBiometricAvailable()) {
            dispatchBiometricEvent("dw:android-biometric-error",
                "{message:" + JSONObject.quote("Fingerprint authentication is not available on this device.") + "}");
            return;
        }
        try {
            Cipher cipher = createBiometricCipher(encrypt);
            BiometricPrompt prompt = new BiometricPrompt(
                this,
                ContextCompat.getMainExecutor(this),
                new BiometricPrompt.AuthenticationCallback() {
                    @Override
                    public void onAuthenticationSucceeded(@NonNull BiometricPrompt.AuthenticationResult result) {
                        super.onAuthenticationSucceeded(result);
                        Cipher authCipher = result.getCryptoObject() != null ? result.getCryptoObject().getCipher() : null;
                        if (authCipher == null) {
                            dispatchBiometricEvent("dw:android-biometric-error",
                                "{message:" + JSONObject.quote("Unable to verify fingerprint credential.") + "}");
                            return;
                        }
                        try {
                            if (encrypt) {
                                byte[] encrypted = authCipher.doFinal(refreshToken.getBytes(StandardCharsets.UTF_8));
                                biometricPreferences().edit()
                                    .putString("iv", Base64.encodeToString(authCipher.getIV(), Base64.NO_WRAP))
                                    .putString("token", Base64.encodeToString(encrypted, Base64.NO_WRAP))
                                    .apply();
                                dispatchBiometricEvent("dw:android-biometric-success", "{encrypt:true}");
                            } else {
                                String encToken = biometricPreferences().getString("token", "");
                                byte[] decoded = Base64.decode(encToken, Base64.NO_WRAP);
                                byte[] plain = authCipher.doFinal(decoded);
                                String token = new String(plain, StandardCharsets.UTF_8);
                                dispatchBiometricEvent(
                                    "dw:android-biometric-success",
                                    "{encrypt:false,refreshToken:" + JSONObject.quote(token) + "}"
                                );
                            }
                        } catch (Exception err) {
                            clearBiometricCredentials();
                            dispatchBiometricEvent("dw:android-biometric-error",
                                "{message:" + JSONObject.quote("Fingerprint login needs to be set up again. Please sign in with your password.") + "}");
                        }
                    }

                    @Override
                    public void onAuthenticationError(int errorCode, @NonNull CharSequence errString) {
                        super.onAuthenticationError(errorCode, errString);
                        if (errorCode != BiometricPrompt.ERROR_USER_CANCELED &&
                            errorCode != BiometricPrompt.ERROR_NEGATIVE_BUTTON) {
                            dispatchBiometricEvent("dw:android-biometric-error",
                                "{message:" + JSONObject.quote(String.valueOf(errString)) + "}");
                        }
                    }
                }
            );
            BiometricPrompt.PromptInfo info = new BiometricPrompt.PromptInfo.Builder()
                .setTitle(encrypt ? "Enable Admin fingerprint unlock" : "Sign in to Daily Word Admin")
                .setSubtitle(encrypt ? "Confirm your fingerprint for quick admin sign-in" : "Verify your fingerprint to continue")
                .setNegativeButtonText("Cancel")
                .setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG)
                .build();
            prompt.authenticate(info, new BiometricPrompt.CryptoObject(cipher));
        } catch (Exception err) {
            dispatchBiometricEvent("dw:android-biometric-error",
                "{message:" + JSONObject.quote("Unable to start biometric authentication on this device.") + "}");
        }
    }

    private void updateBiometricRefreshToken(String refreshToken) {
        if (!isAdminLoginContext() || refreshToken == null || refreshToken.isEmpty()) return;
        try {
            Cipher cipher = createBiometricCipher(true);
            byte[] encrypted = cipher.doFinal(refreshToken.getBytes(StandardCharsets.UTF_8));
            biometricPreferences().edit()
                .putString("iv", Base64.encodeToString(cipher.getIV(), Base64.NO_WRAP))
                .putString("token", Base64.encodeToString(encrypted, Base64.NO_WRAP))
                .apply();
        } catch (Exception err) {
            try {
                KeyStore keyStore = KeyStore.getInstance("AndroidKeyStore");
                keyStore.load(null);
                if (keyStore.containsAlias(BIOMETRIC_KEY_ALIAS)) {
                    keyStore.deleteEntry(BIOMETRIC_KEY_ALIAS);
                }
                Cipher cipher = createBiometricCipher(true);
                byte[] encrypted = cipher.doFinal(refreshToken.getBytes(StandardCharsets.UTF_8));
                biometricPreferences().edit()
                    .putString("iv", Base64.encodeToString(cipher.getIV(), Base64.NO_WRAP))
                    .putString("token", Base64.encodeToString(encrypted, Base64.NO_WRAP))
                    .apply();
            } catch (Exception ignored) {
                // Keep existing token if regeneration fails.
            }
        }
    }

    private void clearBiometricCredentials() {
        biometricPreferences().edit().clear().apply();
        try {
            KeyStore keyStore = KeyStore.getInstance("AndroidKeyStore");
            keyStore.load(null);
            if (keyStore.containsAlias(BIOMETRIC_KEY_ALIAS)) {
                keyStore.deleteEntry(BIOMETRIC_KEY_ALIAS);
            }
        } catch (Exception ignored) {
            // ignore
        }
    }

    private boolean saveToDownloads(String rawFilename, String rawMimeType, String base64Data) {
        if (base64Data == null || base64Data.isEmpty()) return false;
        String safeName = (rawFilename == null || rawFilename.trim().isEmpty())
            ? "daily-word-export"
            : rawFilename.trim().replaceAll("[^a-zA-Z0-9._-]+", "_");
        String mimeType = (rawMimeType == null || rawMimeType.trim().isEmpty())
            ? "application/octet-stream"
            : rawMimeType.trim();

        byte[] bytes;
        try {
            bytes = Base64.decode(base64Data, Base64.DEFAULT);
        } catch (Exception err) {
            return false;
        }
        if (bytes.length == 0 || bytes.length > MAX_DOWNLOAD_BYTES) {
            return false;
        }

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ContentResolver resolver = getContentResolver();
                ContentValues values = new ContentValues();
                values.put(MediaStore.Downloads.DISPLAY_NAME, safeName);
                values.put(MediaStore.Downloads.MIME_TYPE, mimeType);
                values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Daily Word Admin");
                Uri uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                if (uri == null) return false;
                try (OutputStream out = resolver.openOutputStream(uri)) {
                    if (out == null) return false;
                    out.write(bytes);
                    out.flush();
                }
                return true;
            } else {
                File dir = new File(
                    Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS),
                    "Daily Word Admin"
                );
                if (!dir.exists() && !dir.mkdirs()) return false;
                File outFile = new File(dir, safeName);
                try (FileOutputStream out = new FileOutputStream(outFile)) {
                    out.write(bytes);
                    out.flush();
                }
                return true;
            }
        } catch (Exception err) {
            return false;
        }
    }

    private SharedPreferences autofillPreferences() {
        return getSharedPreferences(AUTOFILL_PREFS, MODE_PRIVATE);
    }

    private SecretKey getOrCreateAutofillKey() throws Exception {
        KeyStore keyStore = KeyStore.getInstance("AndroidKeyStore");
        keyStore.load(null);
        if (keyStore.containsAlias(AUTOFILL_KEY_ALIAS)) {
            KeyStore.Entry entry = keyStore.getEntry(AUTOFILL_KEY_ALIAS, null);
            if (entry instanceof KeyStore.SecretKeyEntry) {
                return ((KeyStore.SecretKeyEntry) entry).getSecretKey();
            }
        }
        KeyGenerator generator = KeyGenerator.getInstance(
            KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore"
        );
        KeyGenParameterSpec spec = new KeyGenParameterSpec.Builder(
            AUTOFILL_KEY_ALIAS,
            KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT
        )
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .build();
        generator.init(spec);
        return generator.generateKey();
    }

    private JSONArray readAutofillArrayLocked() {
        String enc = autofillPreferences().getString("accounts", "");
        String ivB64 = autofillPreferences().getString("iv", "");
        if (enc.isEmpty() || ivB64.isEmpty()) return new JSONArray();
        try {
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, getOrCreateAutofillKey(), new GCMParameterSpec(128, Base64.decode(ivB64, Base64.NO_WRAP)));
            String json = new String(cipher.doFinal(Base64.decode(enc, Base64.NO_WRAP)), StandardCharsets.UTF_8);
            return new JSONArray(json);
        } catch (Exception ignored) {
            return new JSONArray();
        }
    }

    private boolean writeAutofillArrayLocked(JSONArray list) {
        try {
            if (list.length() == 0) {
                autofillPreferences().edit().clear().apply();
                return true;
            }
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE, getOrCreateAutofillKey());
            byte[] encrypted = cipher.doFinal(list.toString().getBytes(StandardCharsets.UTF_8));
            autofillPreferences().edit()
                .putString("iv", Base64.encodeToString(cipher.getIV(), Base64.NO_WRAP))
                .putString("accounts", Base64.encodeToString(encrypted, Base64.NO_WRAP))
                .apply();
            return true;
        } catch (Exception ignored) {
            return false;
        }
    }

    private boolean saveAutofillCredentialInternal(String identifier, String password, String label) {
        if (!isAdminLoginContext() || identifier == null || password == null) return false;
        String cleanId = identifier.trim();
        if (cleanId.isEmpty() || password.isEmpty() || cleanId.length() > 320 || password.length() > 1024) return false;
        String cleanLabel = (label == null || label.trim().isEmpty()) ? cleanId : label.trim();
        synchronized (autofillLock) {
            try {
                JSONArray existing = readAutofillArrayLocked();
                JSONArray next = new JSONArray();
                JSONObject entry = new JSONObject();
                entry.put("identifier", cleanId);
                entry.put("password", password);
                entry.put("label", cleanLabel);
                entry.put("updatedAt", System.currentTimeMillis());
                next.put(entry);
                for (int i = 0; i < existing.length() && next.length() < 5; i++) {
                    JSONObject item = existing.optJSONObject(i);
                    if (item == null) continue;
                    String existingId = item.optString("identifier", "").trim();
                    if (!existingId.isEmpty() && !existingId.equalsIgnoreCase(cleanId)) {
                        next.put(item);
                    }
                }
                return writeAutofillArrayLocked(next);
            } catch (Exception ignored) {
                return false;
            }
        }
    }

    private String getAutofillCredentialsJson() {
        if (!isAdminLoginContext()) return "[]";
        synchronized (autofillLock) {
            return readAutofillArrayLocked().toString();
        }
    }

    private boolean removeAutofillCredentialInternal(String identifier) {
        if (!isAdminLoginContext() || identifier == null) return false;
        String cleanId = identifier.trim();
        if (cleanId.isEmpty()) return false;
        synchronized (autofillLock) {
            JSONArray existing = readAutofillArrayLocked();
            JSONArray next = new JSONArray();
            for (int i = 0; i < existing.length(); i++) {
                JSONObject item = existing.optJSONObject(i);
                if (item == null) continue;
                if (!item.optString("identifier", "").trim().equalsIgnoreCase(cleanId)) {
                    next.put(item);
                }
            }
            return writeAutofillArrayLocked(next);
        }
    }

    public class DailyWordAdminAndroidBridge {
        @JavascriptInterface
        public boolean isAdminAndroidApp() {
            return true;
        }

        @JavascriptInterface
        public boolean saveBase64File(String filename, String mimeType, String base64Data) {
            return saveToDownloads(filename, mimeType, base64Data);
        }

        @JavascriptInterface
        public boolean openExternalUrl(String rawUrl) {
            if (rawUrl == null || rawUrl.trim().isEmpty()) return false;
            String trimmed = rawUrl.trim();
            if (!trimmed.startsWith("https://") && !trimmed.startsWith("http://")) {
                return false;
            }
            runOnUiThread(() -> {
                try {
                    Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(trimmed));
                    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(intent);
                } catch (Exception ignored) {
                    // ignore missing browser
                }
            });
            return true;
        }

        @JavascriptInterface
        public boolean isBiometricAvailable() {
            return isAdminLoginContext() && isStrongBiometricAvailable();
        }

        @JavascriptInterface
        public boolean hasBiometricLogin() {
            return isAdminLoginContext() &&
                !biometricPreferences().getString("token", "").isEmpty() &&
                !biometricPreferences().getString("iv", "").isEmpty();
        }

        @JavascriptInterface
        public boolean enableBiometricLogin(String refreshToken) {
            if (!isAdminLoginContext() || refreshToken == null || refreshToken.isEmpty() || refreshToken.length() > 4096) {
                return false;
            }
            runOnUiThread(() -> showBiometricPrompt(true, refreshToken));
            return true;
        }

        @JavascriptInterface
        public boolean authenticateBiometricLogin() {
            if (!isAdminLoginContext() || !hasBiometricLogin() || !isStrongBiometricAvailable()) {
                return false;
            }
            runOnUiThread(() -> showBiometricPrompt(false, null));
            return true;
        }

        @JavascriptInterface
        public void updateBiometricRefreshToken(String refreshToken) {
            runOnUiThread(() -> MainActivity.this.updateBiometricRefreshToken(refreshToken));
        }

        @JavascriptInterface
        public void clearBiometricLogin() {
            runOnUiThread(MainActivity.this::clearBiometricCredentials);
        }

        @JavascriptInterface
        public boolean saveAutofillLogin(String identifier, String password, String label) {
            return saveAutofillCredentialInternal(identifier, password, label);
        }

        @JavascriptInterface
        public String getAutofillLogins() {
            return getAutofillCredentialsJson();
        }

        @JavascriptInterface
        public boolean removeAutofillLogin(String identifier) {
            return removeAutofillCredentialInternal(identifier);
        }
    }
}
