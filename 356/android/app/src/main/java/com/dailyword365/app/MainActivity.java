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
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.activity.OnBackPressedCallback;
import androidx.annotation.NonNull;
import androidx.core.app.ActivityCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private static final int REQ_POST_NOTIFICATIONS = 9001;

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

    public class DailyWordAndroidBridge {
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
