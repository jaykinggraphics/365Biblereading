package com.dailyword365.app;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Intent;
import android.os.Build;

import androidx.annotation.NonNull;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;

import com.capacitorjs.plugins.pushnotifications.MessagingService;
import com.google.firebase.messaging.RemoteMessage;

import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;

public class DailyWordMessagingService extends MessagingService {
    private static final String CHANNEL_ID = "daily_word_updates";
    private static final AtomicInteger NEXT_NOTIFICATION_ID =
        new AtomicInteger((int) (System.currentTimeMillis() & 0x7fffffff));

    @Override
    public void onMessageReceived(@NonNull RemoteMessage remoteMessage) {
        // Keep Capacitor's normal token/message callbacks working.
        super.onMessageReceived(remoteMessage);

        Map<String, String> data = remoteMessage.getData();
        String title = data.get("title");
        String body = data.get("body");

        if (title == null || title.trim().isEmpty()) title = "365 Daily Word";
        if (body == null) body = "";
        if (body.trim().isEmpty()) return;

        postSystemNotification(remoteMessage, title, body, data);
    }

    @Override
    public void onNewToken(@NonNull String token) {
        super.onNewToken(token);
    }

    private void postSystemNotification(
        RemoteMessage remoteMessage,
        String title,
        String body,
        Map<String, String> data
    ) {
        createNotificationChannel();

        final int notificationId = NEXT_NOTIFICATION_ID.updateAndGet(
            current -> current == Integer.MAX_VALUE ? 1 : current + 1
        );

        Intent launchIntent = getPackageManager().getLaunchIntentForPackage(getPackageName());
        PendingIntent contentIntent = null;

        if (launchIntent != null && !"none".equals(data.get("clickAction"))) {
            launchIntent.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            if (remoteMessage.getMessageId() != null) {
                launchIntent.putExtra("google.message_id", remoteMessage.getMessageId());
            }
            for (Map.Entry<String, String> entry : data.entrySet()) {
                launchIntent.putExtra(entry.getKey(), entry.getValue());
            }
            contentIntent = PendingIntent.getActivity(
                this,
                notificationId,
                launchIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
            );
        }

        int smallIcon = getApplicationInfo().icon;
        if (smallIcon == 0) smallIcon = android.R.drawable.ic_dialog_info;

        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(smallIcon)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_MESSAGE)
            .setAutoCancel(true)
            .setDefaults(NotificationCompat.DEFAULT_ALL);

        if (contentIntent != null) builder.setContentIntent(contentIntent);

        try {
            NotificationManagerCompat.from(this).notify(notificationId, builder.build());
        } catch (SecurityException ignored) {
            // The user may have disabled notification permission in Android settings.
        }
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;

        NotificationManager manager = getSystemService(NotificationManager.class);
        if (manager == null) return;

        NotificationChannel channel = new NotificationChannel(
            CHANNEL_ID,
            "Daily Word Updates",
            NotificationManager.IMPORTANCE_HIGH
        );
        channel.setDescription("Daily Word Bible reading and important updates.");
        manager.createNotificationChannel(channel);
    }
}
