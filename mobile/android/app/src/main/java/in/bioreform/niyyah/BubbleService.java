package in.bioreform.niyyah;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.PixelFormat;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.IBinder;
import android.provider.Settings;
import android.util.DisplayMetrics;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.ImageView;
import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;

/**
 * The Niyyah bubble: a small round button that floats over other apps, at the user's request.
 * Tap to add a task, hold to ask Niyyah, drag to move. Stop it from its notification or from Settings.
 */
public class BubbleService extends Service {
    public static volatile boolean running = false;
    static final String ACTION_STOP = "in.bioreform.niyyah.BUBBLE_STOP";
    static final String BASE = "https://niyyah-iota.vercel.app";
    private static final int NOTE_ID = 4711;

    private WindowManager wm;
    private View bubble;
    private WindowManager.LayoutParams lp;

    @Override
    public IBinder onBind(Intent intent) { return null; }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && ACTION_STOP.equals(intent.getAction())) {
            stopSelf();
            return START_NOT_STICKY;
        }
        goForeground();
        if (bubble == null && Settings.canDrawOverlays(this)) showBubble();
        running = true;
        return START_STICKY;
    }

    private void goForeground() {
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && nm.getNotificationChannel("bubble") == null) {
            NotificationChannel ch = new NotificationChannel("bubble", "Niyyah bubble", NotificationManager.IMPORTANCE_MIN);
            ch.setDescription("Keeps the quick-add bubble on screen");
            nm.createNotificationChannel(ch);
        }
        Intent stop = new Intent(this, BubbleService.class).setAction(ACTION_STOP);
        PendingIntent stopPi = PendingIntent.getService(this, 1, stop, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        Notification n = new NotificationCompat.Builder(this, "bubble")
            .setSmallIcon(R.drawable.ic_stat_niyyah)
            .setContentTitle("Niyyah bubble is on")
            .setContentText("Tap the bubble to add a task. Hold it to ask Niyyah.")
            .setPriority(NotificationCompat.PRIORITY_MIN)
            .setOngoing(true)
            .addAction(0, "Hide bubble", stopPi)
            .build();
        int type = Build.VERSION.SDK_INT >= 34 ? ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE : 0;
        ServiceCompat.startForeground(this, NOTE_ID, n, type);
    }

    private int dp(int v) { return Math.round(v * getResources().getDisplayMetrics().density); }

    private void showBubble() {
        wm = (WindowManager) getSystemService(WINDOW_SERVICE);
        int size = dp(56);

        FrameLayout root = new FrameLayout(this);
        GradientDrawable circle = new GradientDrawable();
        circle.setShape(GradientDrawable.OVAL);
        circle.setColor(0xFF0B7A5E);
        root.setBackground(circle);
        root.setElevation(dp(6));
        ImageView icon = new ImageView(this);
        icon.setImageResource(R.mipmap.ic_launcher_foreground);
        icon.setScaleType(ImageView.ScaleType.CENTER_CROP);
        root.addView(icon, new FrameLayout.LayoutParams(size, size));
        root.setContentDescription("Niyyah. Tap to add a task, hold to ask.");

        lp = new WindowManager.LayoutParams(size, size,
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
            PixelFormat.TRANSLUCENT);
        lp.gravity = Gravity.TOP | Gravity.START;
        DisplayMetrics dm = getResources().getDisplayMetrics();
        lp.x = dm.widthPixels - size - dp(8);
        lp.y = dm.heightPixels / 3;

        root.setOnTouchListener(new View.OnTouchListener() {
            float downX, downY; int startX, startY; long downAt; boolean moved;
            @Override
            public boolean onTouch(View v, MotionEvent e) {
                switch (e.getAction()) {
                    case MotionEvent.ACTION_DOWN:
                        downX = e.getRawX(); downY = e.getRawY(); startX = lp.x; startY = lp.y; downAt = System.currentTimeMillis(); moved = false;
                        return true;
                    case MotionEvent.ACTION_MOVE:
                        float dx = e.getRawX() - downX, dy = e.getRawY() - downY;
                        if (Math.abs(dx) > dp(6) || Math.abs(dy) > dp(6)) moved = true;
                        if (moved) { lp.x = startX + (int) dx; lp.y = startY + (int) dy; wm.updateViewLayout(v, lp); }
                        return true;
                    case MotionEvent.ACTION_UP:
                        if (moved) {
                            // settle against the nearest side, out of the way
                            int w = getResources().getDisplayMetrics().widthPixels;
                            lp.x = (lp.x + size / 2 < w / 2) ? dp(8) : w - size - dp(8);
                            wm.updateViewLayout(v, lp);
                        } else {
                            boolean held = System.currentTimeMillis() - downAt > 450;
                            open(held ? "/?ask=1" : "/?compose=task");
                        }
                        return true;
                    default:
                        return false;
                }
            }
        });
        bubble = root;
        wm.addView(bubble, lp);
    }

    private void open(String path) {
        Intent i = new Intent(this, MainActivity.class)
            .setAction(Intent.ACTION_VIEW)
            .setData(Uri.parse(BASE + path))
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT);
        startActivity(i);
    }

    @Override
    public void onDestroy() {
        running = false;
        if (bubble != null && wm != null) {
            try { wm.removeView(bubble); } catch (Exception ignored) { }
        }
        bubble = null;
        super.onDestroy();
    }
}
