package com.dailyword365.app;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.view.View;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import androidx.biometric.BiometricManager;
import androidx.biometric.BiometricPrompt;
import org.json.JSONArray;
import org.json.JSONObject;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.activity.OnBackPressedCallback;
import androidx.annotation.NonNull;
import androidx.core.app.ActivityCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.app.NotificationCompat;
import android.app.PendingIntent;
import java.util.concurrent.atomic.AtomicInteger;
import androidx.core.content.ContextCompat;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private static final int REQ_POST_NOTIFICATIONS = 9001;
    private static final String BIOMETRIC_PREFS = "dw_biometric_login";
    private static final String BIOMETRIC_KEY_ALIAS = "daily_word_biometric_refresh_v1";
    private static final String AUTOFILL_PREFS = "dw_autofill_logins_v1";
    private static final String AUTOFILL_KEY_ALIAS = "daily_word_autofill_aes_v1";
    private final Object autofillLock = new Object();
    private static final AtomicInteger NEXT_FOREGROUND_NOTIFICATION_ID = new AtomicInteger((int) (System.currentTimeMillis() & 0x7fffffff));

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        createDailyWordNotificationChannel();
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
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                webView.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_YES);
            }
            webView.addJavascriptInterface(new DailyWordAndroidBridge(), "DailyWordAndroid");
        }

        final OnBackPressedCallback backCallback = new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView activeWebView = getBridge() != null ? getBridge().getWebView() : null;
                if (activeWebView == null) {
                    setEnabled(false);
                    getOnBackPressedDispatcher().onBackPressed();
                    if (!isFinishing()) {
                        setEnabled(true);
                    }
                    return;
                }

                String closeModalScript =
                    "(function(){" +
                    "var selectors=[" +
                    "'#dwPushPromptModal [data-dw-push-close]'," +
                    "'#dwGuideChoiceModal:not([hidden]) #dwGuideChoiceClose'," +
                    "'#exploreCommunityAuthModal:not([hidden]) .explore-community-auth-close'," +
                    "'.community-dialog.show [data-dialog-close]'," +
                    "'.community-modal.show .community-modal-close'," +
                    "'.daily-feature-modal.show .daily-feature-close'," +
                    "'.daily-poster-modal.show .daily-poster-close'," +
                    "'#bibleCompareVerseModal:not([hidden]) #bibleCompareClose'," +
                    "'#loginErrorModal:not([hidden]) #loginErrorClose'," +
                    "'#phoneCountryModal:not([hidden]) #closePhoneCountryModal'," +
                    "'#registerPhotoModal:not([hidden]) .photo-modal-close'," +
                    "'#photoModal:not([hidden]) .photo-modal-close'," +
                    "'#profileNotice:not([hidden]) #profileNoticeClose'," +
                    "'#quickActionsMenu.show #quickActionsClose'" +
                    "];" +
                    "for(var i=0;i<selectors.length;i++){" +
                    "var el=document.querySelector(selectors[i]);" +
                    "if(el){el.click();return 'closed';}" +
                    "}" +
                    "return 'none';" +
                    "})()";

                activeWebView.evaluateJavascript(closeModalScript, value -> {
                    if ("\"closed\"".equals(value)) {
                        return;
                    }
                    if (activeWebView.canGoBack()) {
                        activeWebView.goBack();
                        return;
                    }
                    setEnabled(false);
                    getOnBackPressedDispatcher().onBackPressed();
                    if (!isFinishing()) {
                        setEnabled(true);
                    }
                });
            }
        };
        getOnBackPressedDispatcher().addCallback(this, backCallback);
    }

    @Override
    public void onResume() {
        super.onResume();
        dispatchNotificationSyncToWebView();
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, @NonNull String[] permissions, @NonNull int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQ_POST_NOTIFICATIONS) {
            dispatchNotificationSyncToWebView();
        }
    }

    private void createDailyWordNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                "daily_word_updates",
                "Daily Word Updates",
                NotificationManager.IMPORTANCE_HIGH
            );
            channel.setDescription("Daily Bible reading, verse of the day, and important Daily Word updates.");
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager != null) {
                manager.createNotificationChannel(channel);
            }
        }
    }

    private void dispatchNotificationSyncToWebView() {
        WebView webView = getBridge() != null ? getBridge().getWebView() : null;
        if (webView == null) return;
        boolean enabled = NotificationManagerCompat.from(this).areNotificationsEnabled();
        webView.post(() -> webView.evaluateJavascript(
            "window.dispatchEvent(new CustomEvent('dw:android-notification-sync',{detail:{enabled:" + enabled + "}}));",
            null
        ));
    }

    private void launchAppNotificationSettings() {
        Intent intent = new Intent();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            intent.setAction(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
            intent.putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName());
        } else {
            intent.setAction(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
            intent.setData(Uri.fromParts("package", getPackageName(), null));
        }
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        startActivity(intent);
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

    private boolean isTrustedAppPage() {
        String url = getCurrentWebUrlSafe();
        return url.startsWith("https://365biblereading.pages.dev/")
            || url.equals("https://365biblereading.pages.dev")
            || url.startsWith("https://localhost/")
            || url.equals("https://localhost")
            || url.startsWith("capacitor://localhost/")
            || url.equals("capacitor://localhost");
    }

    private boolean isBiometricLoginPage() {
        return isTrustedAppPage();
    }

    private boolean isStrongBiometricAvailable() {
        return new BiometricManagerCompat(this).isAvailable();
    }

    private static class BiometricManagerCompat {
        private final MainActivity activity;
        BiometricManagerCompat(MainActivity activity) { this.activity = activity; }
        boolean isAvailable() {
            return BiometricManager.from(activity).canAuthenticate(
                BiometricManager.Authenticators.BIOMETRIC_STRONG
            ) == BiometricManager.BIOMETRIC_SUCCESS;
        }
    }

    private SharedPreferences biometricPreferences() {
        return getSharedPreferences(BIOMETRIC_PREFS, MODE_PRIVATE);
    }

    private SecretKey getOrCreateBiometricKey() throws Exception {
        KeyStore keyStore = KeyStore.getInstance("AndroidKeyStore");
        keyStore.load(null);
        if (keyStore.containsAlias(BIOMETRIC_KEY_ALIAS)) {
            return (SecretKey) keyStore.getKey(BIOMETRIC_KEY_ALIAS, null);
        }
        KeyGenerator generator = KeyGenerator.getInstance(
            KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore"
        );
        KeyGenParameterSpec spec = new KeyGenParameterSpec.Builder(
            BIOMETRIC_KEY_ALIAS,
            KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT
        )
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .build();
        generator.init(spec);
        return generator.generateKey();
    }

    private Cipher createBiometricCipher(boolean encrypt) throws Exception {
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        SecretKey key = getOrCreateBiometricKey();
        if (encrypt) {
            cipher.init(Cipher.ENCRYPT_MODE, key);
        } else {
            byte[] iv = Base64.decode(
                biometricPreferences().getString("iv", ""),
                Base64.NO_WRAP
            );
            cipher.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(128, iv));
        }
        return cipher;
    }

    private void dispatchBiometricEvent(String eventName, String detailJson) {
        WebView webView = getBridge() != null ? getBridge().getWebView() : null;
        if (webView == null) return;
        String script = "window.dispatchEvent(new CustomEvent(" +
            JSONObject.quote(eventName) + ",{detail:" + detailJson + "}));";
        webView.post(() -> webView.evaluateJavascript(script, null));
    }

    private void showBiometricPrompt(boolean encrypt, String refreshToken) {
        if (!isBiometricLoginPage() || !isStrongBiometricAvailable()) {
            dispatchBiometricEvent("dw:android-biometric-error",
                "{message:" + JSONObject.quote("A supported fingerprint or face biometric is not available on this device.") + "}");
            return;
        }
        try {
            Cipher cipher = createBiometricCipher(encrypt);
            BiometricPrompt prompt = new BiometricPrompt(
                this,
                androidx.core.content.ContextCompat.getMainExecutor(this),
                new BiometricPrompt.AuthenticationCallback() {
                    @Override
                    public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result) {
                        super.onAuthenticationSucceeded(result);
                        try {
                            Cipher authenticatedCipher = result.getCryptoObject().getCipher();
                            if (encrypt) {
                                byte[] encrypted = authenticatedCipher.doFinal(
                                    refreshToken.getBytes(StandardCharsets.UTF_8)
                                );
                                biometricPreferences().edit()
                                    .putString("iv", Base64.encodeToString(authenticatedCipher.getIV(), Base64.NO_WRAP))
                                    .putString("token", Base64.encodeToString(encrypted, Base64.NO_WRAP))
                                    .apply();
                                dispatchBiometricEvent("dw:android-biometric-enabled", "{success:true}");
                            } else {
                                byte[] encrypted = Base64.decode(
                                    biometricPreferences().getString("token", ""),
                                    Base64.NO_WRAP
                                );
                                String token = new String(
                                    authenticatedCipher.doFinal(encrypted),
                                    StandardCharsets.UTF_8
                                );
                                dispatchBiometricEvent("dw:android-biometric-token",
                                    "{refreshToken:" + JSONObject.quote(token) + "}");
                            }
                        } catch (Exception error) {
                            biometricPreferences().edit().clear().apply();
                            dispatchBiometricEvent("dw:android-biometric-error",
                                "{message:" + JSONObject.quote("Fingerprint login needs to be set up again. Please sign in with your password.") + "}");
                        }
                    }

                    @Override
                    public void onAuthenticationError(int errorCode, CharSequence errString) {
                        super.onAuthenticationError(errorCode, errString);
                        dispatchBiometricEvent("dw:android-biometric-error",
                            "{message:" + JSONObject.quote(String.valueOf(errString)) + "}");
                    }
                }
            );
            BiometricPrompt.PromptInfo info = new BiometricPrompt.PromptInfo.Builder()
                .setTitle(encrypt ? "Enable 365 Daily Word fingerprint login" : "Sign in to 365 Daily Word")
                .setSubtitle(encrypt ? "Confirm your fingerprint to enable quick login" : "Verify your fingerprint to continue")
                .setNegativeButtonText("Cancel")
                .setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG)
                .build();
            prompt.authenticate(info, new BiometricPrompt.CryptoObject(cipher));
        } catch (Exception error) {
            dispatchBiometricEvent("dw:android-biometric-error",
                "{message:" + JSONObject.quote("Unable to start biometric authentication on this device.") + "}");
        }
    }

    private void updateBiometricRefreshToken(String refreshToken) {
        if (!isBiometricLoginPage() || refreshToken == null || refreshToken.isEmpty()) return;
        try {
            Cipher cipher = createBiometricCipher(true);
            byte[] encrypted = cipher.doFinal(refreshToken.getBytes(StandardCharsets.UTF_8));
            biometricPreferences().edit()
                .putString("iv", Base64.encodeToString(cipher.getIV(), Base64.NO_WRAP))
                .putString("token", Base64.encodeToString(encrypted, Base64.NO_WRAP))
                .apply();
        } catch (Exception ignored) {
            // Keep the last encrypted token if the refresh cannot be stored.
        }
    }

    private void clearBiometricCredentials() {
        biometricPreferences().edit().clear().apply();
        try {
            KeyStore keyStore = KeyStore.getInstance("AndroidKeyStore");
            keyStore.load(null);
            if (keyStore.containsAlias(BIOMETRIC_KEY_ALIAS)) keyStore.deleteEntry(BIOMETRIC_KEY_ALIAS);
        } catch (Exception ignored) {}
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
        if (!isTrustedAppPage() || identifier == null || password == null) return false;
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
        if (!isTrustedAppPage()) return "[]";
        synchronized (autofillLock) {
            return readAutofillArrayLocked().toString();
        }
    }

    private boolean removeAutofillCredentialInternal(String identifier) {
        if (!isTrustedAppPage() || identifier == null) return false;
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

    public class DailyWordAndroidBridge {
        @JavascriptInterface
        public boolean isBiometricAvailable() {
            return isBiometricLoginPage() && isStrongBiometricAvailable();
        }

        @JavascriptInterface
        public boolean hasBiometricLogin() {
            return isBiometricLoginPage() &&
                !biometricPreferences().getString("token", "").isEmpty() &&
                !biometricPreferences().getString("iv", "").isEmpty();
        }

        @JavascriptInterface
        public boolean enableBiometricLogin(String refreshToken) {
            if (!isBiometricLoginPage() || refreshToken == null || refreshToken.isEmpty() || refreshToken.length() > 4096) return false;
            runOnUiThread(() -> showBiometricPrompt(true, refreshToken));
            return true;
        }

        @JavascriptInterface
        public boolean authenticateBiometricLogin() {
            if (!isBiometricLoginPage() || !hasBiometricLogin() || !isStrongBiometricAvailable()) return false;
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

        @JavascriptInterface
        public void showForegroundPushNotification(String title, String body) {
            final String safeTitle = (title == null || title.trim().isEmpty())
                ? "365 Daily Word" : title.trim();
            final String safeBody = (body == null) ? "" : body.trim();
            final int notificationId = NEXT_FOREGROUND_NOTIFICATION_ID.updateAndGet(
                current -> current == Integer.MAX_VALUE ? 1 : current + 1
            );

            runOnUiThread(() -> {
                if (!NotificationManagerCompat.from(MainActivity.this).areNotificationsEnabled()) return;
                try {
                    Intent launchIntent = getPackageManager().getLaunchIntentForPackage(getPackageName());
                    PendingIntent contentIntent = null;
                    if (launchIntent != null) {
                        launchIntent.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
                        contentIntent = PendingIntent.getActivity(
                            MainActivity.this,
                            notificationId,
                            launchIntent,
                            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                        );
                    }

                    int smallIcon = getApplicationInfo().icon;
                    if (smallIcon == 0) smallIcon = android.R.drawable.ic_dialog_info;

                    NotificationCompat.Builder builder = new NotificationCompat.Builder(
                        MainActivity.this, "daily_word_updates"
                    )
                        .setSmallIcon(smallIcon)
                        .setContentTitle(safeTitle)
                        .setContentText(safeBody)
                        .setStyle(new NotificationCompat.BigTextStyle().bigText(safeBody))
                        .setPriority(NotificationCompat.PRIORITY_HIGH)
                        .setCategory(NotificationCompat.CATEGORY_MESSAGE)
                        .setAutoCancel(true)
                        .setDefaults(NotificationCompat.DEFAULT_ALL);

                    if (contentIntent != null) builder.setContentIntent(contentIntent);
                    NotificationManagerCompat.from(MainActivity.this).notify(notificationId, builder.build());
                } catch (SecurityException ignored) {
                    // Notification permission may have been revoked while the app was open.
                }
            });
        }

        @JavascriptInterface
        public boolean areNotificationsEnabled() {
            return NotificationManagerCompat.from(MainActivity.this).areNotificationsEnabled();
        }

        @JavascriptInterface
        public void openNotificationSettings() {
            runOnUiThread(MainActivity.this::launchAppNotificationSettings);
        }

        @JavascriptInterface
        public void requestOrOpenNotifications() {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    int granted = ContextCompat.checkSelfPermission(
                        MainActivity.this,
                        Manifest.permission.POST_NOTIFICATIONS
                    );
                    if (granted != PackageManager.PERMISSION_GRANTED) {
                        boolean askedBefore = getPreferences(MODE_PRIVATE).getBoolean("dw_notif_asked", false);
                        if (!askedBefore || ActivityCompat.shouldShowRequestPermissionRationale(
                            MainActivity.this,
                            Manifest.permission.POST_NOTIFICATIONS
                        )) {
                            getPreferences(MODE_PRIVATE).edit().putBoolean("dw_notif_asked", true).apply();
                            ActivityCompat.requestPermissions(
                                MainActivity.this,
                                new String[]{Manifest.permission.POST_NOTIFICATIONS},
                                REQ_POST_NOTIFICATIONS
                            );
                            return;
                        }
                    }
                }
                launchAppNotificationSettings();
            });
        }
    }
}
