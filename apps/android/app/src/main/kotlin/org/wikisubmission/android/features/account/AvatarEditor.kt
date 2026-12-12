package org.wikisubmission.android.features.account

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.media.ExifInterface
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.gestures.detectTransformGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.requiredSize
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.sizeIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.PathFillType
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.CustomAccessibilityAction
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.customActions
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import java.io.ByteArrayOutputStream
import java.io.IOException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.wikisubmission.android.R
import org.wikisubmission.android.design.BarWord
import org.wikisubmission.android.design.Chip
import org.wikisubmission.android.design.Detents
import org.wikisubmission.android.design.GlassAction
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.Sheet
import org.wikisubmission.android.design.SheetBar
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color

/**
 * The picture's editor, from the pencil on Settings' account card, as the iOS app's `AvatarEditor`:
 * the picture at its size, Use default where one was chosen, the six tones, the first letter or
 * the first and last where the name has both, and a photo, moved and scaled before it is used.
 * Save puts the made picture or the photo in `avatars`; Cancel leaves the picture as it was.
 */
@Composable
fun AvatarEditor(onClose: () -> Unit) {
  val account = LocalAccount.current
  val context = LocalContext.current
  val profile by account.profile.collectAsStateWithLifecycle()
  val user by account.user.collectAsStateWithLifecycle()
  val scope = rememberCoroutineScope()
  val name = monogramName(profile, user?.email)
  val twoNames = initials(name).size > 1
  val start = profile?.avatarStyle ?: AvatarStyle(AvatarTone.picked(name.orEmpty()), AvatarLetters.One)
  var tone by remember { mutableStateOf(start.tone) }
  // Both letters asked of a name that now has one word stand as the one.
  var letters by remember { mutableStateOf(if (twoNames) start.letters else AvatarLetters.One) }
  // Whether anything was chosen since the sheet opened, which turns the preview to it.
  var making by remember { mutableStateOf(false) }
  var photo by remember { mutableStateOf<Photo?>(null) }
  var adjusting by remember { mutableStateOf<Bitmap?>(null) }
  var reading by remember { mutableStateOf(false) }
  var saving by remember { mutableStateOf(false) }
  var failure by remember { mutableStateOf<String?>(null) }
  val unreadable = stringResource(R.string.photo_unreadable)
  val notSaved = stringResource(R.string.not_saved)
  val style = AvatarStyle(tone, letters)
  val showsArt = photo == null && (making || profile?.avatarStyle != null || account.pictureUrl(profile) == null)
  val canSave = !saving && !reading && (photo != null || (making && profile?.avatarStyle != style))

  fun choose() {
    making = true
    photo = null
    failure = null
  }

  val pick =
    rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri ->
      if (uri == null) return@rememberLauncherForActivityResult
      reading = true
      failure = null
      scope.launch {
        val working = withContext(Dispatchers.IO) { AvatarPhoto.working(context, uri) }
        reading = false
        if (working == null) failure = unreadable else adjusting = working
      }
    }

  fun save() {
    saving = true
    failure = null
    scope.launch {
      try {
        val made = photo
        if (made != null) {
          account.setAvatar(made.data, AvatarFile.Jpeg, null)
        } else {
          val art = withContext(Dispatchers.Default) { renderArt(style, monogram(name, letters)) }
          account.setAvatar(art, AvatarFile.Png, style)
        }
        saving = false
        onClose()
      } catch (failed: IOException) {
        failure = notSaved
        saving = false
      }
    }
  }

  fun clear() {
    saving = true
    failure = null
    scope.launch {
      try {
        account.clearAvatar()
        saving = false
        onClose()
      } catch (failed: IOException) {
        failure = notSaved
        saving = false
      }
    }
  }

  // Full height, as the system's photo editors stand: choosing a picture is a task, not a glance.
  Sheet(onDismiss = onClose, detents = Detents.Large, held = saving) {
    SheetBar(
      stringResource(R.string.picture),
      leading = { BarWord(stringResource(R.string.cancel), onClose, enabled = !saving) },
      trailing = {
        if (saving) CircularProgressIndicator(Modifier.size(WSTokens.Icon.md), strokeWidth = WSTokens.hairline * 2)
        else BarWord(stringResource(R.string.save), ::save, enabled = canSave)
      },
    )
    Column(
      Modifier.fillMaxWidth().weight(1f).verticalScroll(rememberScrollState()).navigationBarsPadding()
        .padding(horizontal = WSTokens.Space.sheetMargin)
        .padding(top = WSTokens.Space.md, bottom = WSTokens.Space.lg),
      horizontalAlignment = Alignment.CenterHorizontally,
      verticalArrangement = Arrangement.spacedBy(WSTokens.Space.md),
    ) {
      // The picture at its size, whole, with its ring.
      Box(
        Modifier.padding(vertical = WSTokens.Space.sm).size(WSTokens.Figure.card).clip(CircleShape)
          .border(WSTokens.hairline, WSTokens.Color.hairline1.color, CircleShape),
        contentAlignment = Alignment.Center,
      ) {
        val made = photo
        when {
          made != null -> Image(made.shown, contentDescription = null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
          showsArt -> AvatarArt(tone, monogram(name, letters), WSTokens.Figure.card)
          else -> Avatar(WSTokens.Figure.card, ringed = false)
        }
        if (reading) CircularProgressIndicator(Modifier.size(WSTokens.Icon.lg), strokeWidth = WSTokens.hairline * 2)
      }
      if (profile?.avatarPath != null) {
        GlassAction(stringResource(R.string.use_default), null, ::clear, enabled = !saving && !reading)
      }
      // The six tones, round swatches; the one chosen ringed in the first ink, never the accent.
      Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs, Alignment.CenterHorizontally)) {
        for (option in AvatarTone.entries) {
          val chosen = showsArt && option == tone
          Box(
            Modifier.weight(1f, fill = false).sizeIn(maxWidth = WSTokens.Space.hit).aspectRatio(1f)
              .clip(CircleShape)
              .border(WSTokens.hairline * 2, if (chosen) WSTokens.Color.ink1.color else androidx.compose.ui.graphics.Color.Transparent, CircleShape)
              .selectable(chosen, role = Role.RadioButton) {
                tone = option
                choose()
              }
              .semantics { contentDescription = option.name }
              .padding(if (chosen) WSTokens.hairline * 4 else WSTokens.hairline * 0)
              .clip(CircleShape)
              .background(option.tone.color),
          )
        }
      }
      if (twoNames) {
        Row(horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) {
          Chip(stringResource(R.string.letters_first), showsArt && letters == AvatarLetters.One, {
            letters = AvatarLetters.One
            choose()
          })
          Chip(stringResource(R.string.letters_first_and_last), showsArt && letters == AvatarLetters.Two, {
            letters = AvatarLetters.Two
            choose()
          })
        }
      }
      PhotoSlot(enabled = !saving && !reading) { pick.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) }
      failure?.let { RoleText(it, WSTokens.Role.subhead, tone = WSTokens.Color.danger, align = TextAlign.Center) }
    }
  }
  adjusting?.let { image ->
    AvatarCropper(
      image,
      onUse = { crop ->
        adjusting = null
        reading = true
        failure = null
        scope.launch {
          val prepared = withContext(Dispatchers.Default) { AvatarPhoto.jpeg(image, crop) }
          reading = false
          val shown = prepared?.let { BitmapFactory.decodeByteArray(it, 0, it.size) }
          if (prepared == null || shown == null) failure = unreadable else photo = Photo(shown.asImageBitmap(), prepared)
        }
      },
      onCancel = { adjusting = null },
    )
  }
}

/** A photo made ready, as it shows and as it is sent. */
private class Photo(val shown: ImageBitmap, val data: ByteArray)

/**
 * A photo, apart from the made picture's choices: an empty slot to fill, a dashed hairline at the
 * card's radius on the page with the glyph and the words at its center, picking from anywhere in it.
 */
@Composable
private fun PhotoSlot(enabled: Boolean, onClick: () -> Unit) {
  val line = WSTokens.Color.hairline2.color
  val density = LocalDensity.current
  val dash = with(density) { WSTokens.Space.xs.toPx() }
  val width = with(density) { WSTokens.hairline.toPx() }
  val radius = with(density) { WSTokens.Radius.card.toPx() }
  Column(
    Modifier.padding(top = WSTokens.Space.md).fillMaxWidth()
      .clip(RoundedCornerShape(WSTokens.Radius.card))
      .drawBehind {
        drawRoundRect(line, cornerRadius = CornerRadius(radius), style = Stroke(width, pathEffect = PathEffect.dashPathEffect(floatArrayOf(dash, dash))))
      }
      .clickable(enabled = enabled, role = Role.Button, onClick = onClick)
      .padding(vertical = WSTokens.Space.lg),
    horizontalAlignment = Alignment.CenterHorizontally,
    verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs),
  ) {
    Icon(painterResource(R.drawable.photo_glyph), contentDescription = null, Modifier.size(WSTokens.Icon.lg), tint = WSTokens.Color.ink2.color)
    RoleText(stringResource(R.string.choose_photo), WSTokens.Role.label, tone = WSTokens.Color.ink2)
  }
}

/**
 * Move and Scale, as Contacts sets a photo and the iOS app's `AvatarCropper`: the photo in a
 * square, dimmed outside the circle a picture is shown in, with a hairline round it, so what shows
 * inside is what is kept. A drag moves it, a pinch zooms it, from filling the circle to four times
 * that, and a double tap goes between filling and twice as close. Use Photo hands back the square
 * kept, in the image's pixels; Cancel goes back with nothing.
 */
@Composable
private fun AvatarCropper(image: Bitmap, onUse: (android.graphics.Rect) -> Unit, onCancel: () -> Unit) {
  val bitmap = remember(image) { image.asImageBitmap() }
  val crop = remember(image) { Crop(image.width.toFloat(), image.height.toFloat()) }
  var zoom by remember { mutableFloatStateOf(1f) }
  var offsetX by remember { mutableFloatStateOf(0f) }
  var offsetY by remember { mutableFloatStateOf(0f) }
  val scrim = WSTokens.Color.sheetScrim.color
  val rim = WSTokens.Color.mediaGlassHi.color
  val zoomIn = stringResource(R.string.zoom_in)
  val zoomOut = stringResource(R.string.zoom_out)

  fun setZoom(value: Float) {
    zoom = crop.bounded(value)
    val (x, y) = crop.clamped(offsetX, offsetY, zoom)
    offsetX = x
    offsetY = y
  }

  Sheet(onDismiss = onCancel, detents = Detents.Large) {
    SheetBar(
      stringResource(R.string.move_and_scale),
      leading = { BarWord(stringResource(R.string.cancel), onCancel) },
      trailing = { BarWord(stringResource(R.string.use_photo), { onUse(crop.square(offsetX, offsetY, zoom)) }) },
    )
    BoxWithConstraints(Modifier.fillMaxWidth().weight(1f).padding(WSTokens.Space.pageMargin), contentAlignment = Alignment.Center) {
      val side = minOf(maxWidth, maxHeight)
      val sidePx = with(LocalDensity.current) { side.toPx() }
      val scale = sidePx * zoom / crop.short
      Box(
        Modifier.size(side).clipToBounds()
          .pointerInput(crop) {
            detectTransformGestures { _, pan, gesture, _ ->
              zoom = crop.bounded(zoom * gesture)
              val (x, y) = crop.clamped(offsetX + pan.x / sidePx, offsetY + pan.y / sidePx, zoom)
              offsetX = x
              offsetY = y
            }
          }
          .pointerInput(crop) { detectTapGestures(onDoubleTap = { setZoom(if (zoom > 1.01f) 1f else CLOSE_ZOOM) }) }
          .semantics {
            contentDescription = "Photo"
            customActions = listOf(CustomAccessibilityAction(zoomIn) { setZoom(zoom * 1.5f); true }, CustomAccessibilityAction(zoomOut) { setZoom(zoom / 1.5f); true })
          },
        contentAlignment = Alignment.Center,
      ) {
        val density = LocalDensity.current
        Image(
          bitmap,
          contentDescription = null,
          Modifier.requiredSize(with(density) { (crop.width * scale).toDp() }, with(density) { (crop.height * scale).toDp() })
            .graphicsLayer {
              translationX = offsetX * sidePx
              translationY = offsetY * sidePx
            },
          contentScale = ContentScale.FillBounds,
        )
        Canvas(Modifier.fillMaxSize()) {
          val cutout = Path().apply {
            fillType = PathFillType.EvenOdd
            addRect(androidx.compose.ui.geometry.Rect(Offset.Zero, size))
            addOval(androidx.compose.ui.geometry.Rect(Offset.Zero, size))
          }
          drawPath(cutout, scrim)
          drawCircle(rim, style = Stroke(WSTokens.hairline.toPx()))
        }
      }
    }
  }
}

/** The square kept from a photo at a zoom and an offset, in the photo's pixels, as the iOS app works it out. */
internal class Crop(val width: Float, val height: Float) {
  val short = maxOf(1f, minOf(width, height))

  fun bounded(value: Float) = value.coerceIn(1f, MAX_ZOOM)

  /** The offset kept so the square stays inside the photo: half of what the photo overhangs it on each axis, in the square's sides. */
  fun clamped(x: Float, y: Float, zoom: Float): Pair<Float, Float> {
    val limitX = maxOf(0f, (width * zoom / short - 1) / 2)
    val limitY = maxOf(0f, (height * zoom / short - 1) / 2)
    return x.coerceIn(-limitX, limitX) to y.coerceIn(-limitY, limitY)
  }

  /** The square shown: the short side over the zoom, about the point the offset puts at the center. */
  fun square(x: Float, y: Float, zoom: Float): android.graphics.Rect {
    val (keptX, keptY) = clamped(x, y, zoom)
    val edge = short / zoom
    val centerX = width / 2 - keptX * edge
    val centerY = height / 2 - keptY * edge
    val left = (centerX - edge / 2).toInt().coerceAtLeast(0)
    val top = (centerY - edge / 2).toInt().coerceAtLeast(0)
    val side = edge.toInt().coerceAtMost(minOf(width.toInt() - left, height.toInt() - top))
    return android.graphics.Rect(left, top, left + side, top + side)
  }
}

private const val MAX_ZOOM = 4f
private const val CLOSE_ZOOM = 2f

/**
 * A picture made ready for the `avatars` bucket on the phone, as the bucket asks: the square the
 * person kept, 512 on a side, encoded anew, which leaves the original's metadata (its location
 * among it) behind.
 */
internal object AvatarPhoto {
  /** Under the bucket's 1 MiB limit with room to spare. */
  private const val LIMIT = 1_000_000

  /**
   * The photo to move and scale, upright as its orientation says, or null where it cannot be
   * read. Decoded already scaled, so a large photo is never held whole: its short side at four
   * times the upload's or more, which the closest zoom still fills.
   */
  fun working(context: Context, uri: Uri): Bitmap? =
    runCatching {
      val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
      context.contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, bounds) }
      val short = minOf(bounds.outWidth, bounds.outHeight)
      if (short <= 0) return null
      var sample = 1
      while (short / (sample * 2) >= AVATAR_SIDE * 4) sample *= 2
      val decoded = context.contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, BitmapFactory.Options().apply { inSampleSize = sample }) } ?: return null
      val orientation = context.contentResolver.openInputStream(uri)?.use { ExifInterface(it).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL) } ?: ExifInterface.ORIENTATION_NORMAL
      val turn = Matrix().apply {
        when (orientation) {
          ExifInterface.ORIENTATION_ROTATE_90 -> postRotate(90f)
          ExifInterface.ORIENTATION_ROTATE_180 -> postRotate(180f)
          ExifInterface.ORIENTATION_ROTATE_270 -> postRotate(270f)
          ExifInterface.ORIENTATION_FLIP_HORIZONTAL -> postScale(-1f, 1f)
          ExifInterface.ORIENTATION_FLIP_VERTICAL -> postScale(1f, -1f)
        }
      }
      if (turn.isIdentity) decoded else Bitmap.createBitmap(decoded, 0, 0, decoded.width, decoded.height, turn, true)
    }.getOrNull()

  /** The square kept as a JPEG at the upload's side, on white where the photo is clear, or null where it cannot be made. */
  fun jpeg(image: Bitmap, crop: android.graphics.Rect): ByteArray? =
    runCatching {
      if (crop.width() <= 0 || crop.height() <= 0) return null
      val square = Bitmap.createBitmap(image, crop.left, crop.top, crop.width(), crop.height())
      val canvas = Bitmap.createBitmap(AVATAR_SIDE, AVATAR_SIDE, Bitmap.Config.ARGB_8888)
      android.graphics.Canvas(canvas).apply {
        drawColor(android.graphics.Color.WHITE)
        drawBitmap(square, null, android.graphics.Rect(0, 0, AVATAR_SIDE, AVATAR_SIDE), android.graphics.Paint(android.graphics.Paint.FILTER_BITMAP_FLAG))
      }
      for (quality in listOf(85, 70, 55)) {
        val out = ByteArrayOutputStream()
        canvas.compress(Bitmap.CompressFormat.JPEG, quality, out)
        if (out.size() <= LIMIT) return out.toByteArray()
      }
      null
    }.getOrNull()
}
