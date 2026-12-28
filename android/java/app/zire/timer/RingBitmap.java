package app.zire.timer;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Shader;

/** Círculo do timer, como o do site: 60 traços, trilha e o arco que encolhe até a saída. */
final class RingBitmap {
    private static final int SIZE = 480;
    private static final float CENTER = SIZE / 2f;
    private static final int LIME = 0xFFC8E64A;

    private RingBitmap() {}

    /** @param remaining parte do turno que falta, de 0 a 1 */
    static Bitmap draw(float remaining) {
        Bitmap bitmap = Bitmap.createBitmap(SIZE, SIZE, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bitmap);
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        paint.setStyle(Paint.Style.STROKE);
        paint.setStrokeCap(Paint.Cap.ROUND);

        paint.setColor(LIME);
        paint.setStrokeWidth(4);
        for (int i = 0; i < 60; i++) {
            paint.setAlpha(i < Math.round(remaining * 60) ? 230 : 50);
            canvas.drawLine(CENTER, 8, CENTER, i % 5 == 0 ? 24 : 18, paint);
            canvas.rotate(6, CENTER, CENTER);
        }

        RectF box = new RectF(46, 46, SIZE - 46, SIZE - 46);
        paint.setStrokeWidth(26);
        paint.setColor(0x47000000);
        canvas.drawOval(box, paint);
        paint.setColor(0xFF000000);
        paint.setShader(new LinearGradient(0, 0, SIZE, SIZE, 0xFF5FE3A1, LIME, Shader.TileMode.CLAMP));
        canvas.drawArc(box, -90, 360 * remaining, false, paint);
        return bitmap;
    }
}
