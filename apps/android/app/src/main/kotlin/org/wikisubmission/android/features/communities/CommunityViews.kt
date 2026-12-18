package org.wikisubmission.android.features.communities

import android.content.ClipData
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import androidx.annotation.DrawableRes
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.blur
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLinkStyles
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withLink
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.delay
import org.wikisubmission.android.R
import org.wikisubmission.android.backend.AppConfig
import org.wikisubmission.android.design.PictureLight
import org.wikisubmission.android.design.Remote
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.TagPill
import org.wikisubmission.android.design.floatingGlass
import org.wikisubmission.android.design.pictureFrame
import org.wikisubmission.android.design.rememberRemoteImage
import org.wikisubmission.android.design.rowPress
import org.wikisubmission.android.features.quran.VerseKey
import org.wikisubmission.tokens.TextRole
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color


/** The gap between a row's title and its line under it, as the iOS app's rows keep it. */
private val LineGap: Dp = 2.dp // tokens-allow: the iOS rows' two-point gap under a title

/** What a community's card shows, as the iOS app's `CommunityCard` takes it from a community, a vicinity or a group online. */
data class CardFace(
  /** The city, or a vicinity's name. */
  val title: String,
  /** Its state (its country in a region of many), or where a vicinity's places are; on its own page, its state and country. */
  val place: String,
  val picture: String?,
  val places: Int = 0,
  val people: Int = 0,
  val events: Int = 0,
  val near: Boolean = false,
  val yours: Boolean = false,
  /** It heads the community's own page: its name is the page's title, so no pills stand on it. */
  val heading: Boolean = false,
  /** A chevron in its bottom trailing corner, after its mark: on a vicinity's page, where it says the card opens. */
  val leads: Boolean = false,
  /** A softer line beneath where it is, on its own page: the vicinity it is read with. */
  val note: String? = null,
  /** How many communities a vicinity's card holds; none for one place. */
  val held: Int = 0,
) {
  companion object {
    /** `named`, in a region of many countries, says its country where it would say its state. */
    fun of(c: Community, ref: CommunityReads.Reference, near: Boolean = false, yours: Boolean = false, heading: Boolean = false, named: Boolean = false) =
      CardFace(
        title = c.city,
        place = if (heading) c.located else if (named) c.countryName else c.state,
        picture = c.picture,
        places = ref.locationCounts[c.id] ?: 0,
        people = ref.contactCounts[c.id] ?: 0,
        events = c.gatherings().size,
        near = near,
        yours = yours,
        heading = heading,
        note = if (heading) ref.vicinities.firstOrNull { it.id == c.vicinity }?.title else null,
      )

    /** A vicinity as the site's tile sets it: its name, where its places are, on its own picture or the first any of them has, with their counts together. */
    fun of(v: Community.Vicinity, members: List<Community>, ref: CommunityReads.Reference, near: Boolean = false, yours: Boolean = false) =
      CardFace(
        title = v.title,
        place = Community.vicinityWhere(members),
        picture = v.picture ?: members.firstNotNullOfOrNull { it.picture },
        places = members.sumOf { ref.locationCounts[it.id] ?: 0 },
        people = members.sumOf { ref.contactCounts[it.id] ?: 0 },
        events = members.sumOf { it.gatherings().size },
        near = near,
        yours = yours,
        held = if (members.size > 1) members.size else 0,
      )
  }
}

/**
 * A community as one large card, as the iOS app's `CommunityCard` and the site's tile: its picture
 * or the plain fill, its city at the head with its state beneath, its counts above them at the
 * trailing end, and at the foot the seal and Selected where it is the reader's own, or Nearby
 * within a drive. While its picture loads the card is the plain fill with no words; the words come
 * in with the picture. Under the name the picture melts out of focus, and a shade as dark as each
 * band of the picture is light keeps white words legible (`PictureLight`).
 */
@Composable
fun CommunityCard(face: CardFace, modifier: Modifier = Modifier) {
  val shape = RoundedCornerShape(WSTokens.Radius.card)
  val remote by rememberRemoteImage(face.picture)
  val image = (remote as? Remote.Loaded)?.image
  val waiting = face.picture != null && remote is Remote.Loading
  val pictured = face.picture != null && remote !is Remote.Failed
  // Its width over its height as drawn, wider than the gallery's once it stands its full height.
  var aspect by remember { mutableFloatStateOf(WSTokens.Aspect.gallery) }
  var shade by remember(face.picture) { mutableStateOf(face.picture?.let { PictureLight.known(it, aspect) } ?: PictureLight.unmeasured) }
  LaunchedEffect(image, aspect) {
    val url = face.picture ?: return@LaunchedEffect
    if (image != null) PictureLight.measure(image, url, aspect)?.let { shade = it }
  }
  val head by animateFloatAsState(shade.head, tween(WSTokens.Motion.Duration.settle), label = "head")
  val foot by animateFloatAsState(shade.foot, tween(WSTokens.Motion.Duration.settle), label = "foot")
  val shown by animateFloatAsState(if (waiting) 0f else 1f, tween(WSTokens.Motion.Duration.settle), label = "words")
  val label = cardLabel(face)
  Box(
    modifier.pictureFrame().onSizeChanged { aspect = PictureLight.aspect(it.width, it.height) }.clip(shape).background(WSTokens.Color.fill.color).clearAndSetSemantics {
      contentDescription = label
    },
  ) {
    if (image != null) {
      Image(image, null, Modifier.matchParentSize().alpha(shown), contentScale = ContentScale.Crop)
      // A lightly blurred copy over the head band, easing out well before the middle.
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        Image(
          image,
          null,
          Modifier.matchParentSize()
            .alpha(shown)
            .graphicsLayer { compositingStrategy = CompositingStrategy.Offscreen }
            .drawWithContent {
              drawContent()
              drawRect(Brush.verticalGradient(*BLUR_STOPS), blendMode = BlendMode.DstIn)
            }
            .blur(WSTokens.Space.xs),
          contentScale = ContentScale.Crop,
        )
      }
    }
    if (pictured && !waiting) {
      val rtl = LocalLayoutDirection.current == LayoutDirection.Rtl
      Box(
        Modifier.matchParentSize().drawBehind {
          drawRect(Brush.verticalGradient(*shadeStops(head, foot)))
          // A vignette leaning to the head's leading corner, where the name begins: an ellipse 120%
          // of the card across and 85% down, centered on that corner, as the site draws it.
          val center = Offset(if (rtl) size.width * 0.88f else size.width * 0.12f, 0f)
          val across = size.width * 1.2f
          val down = size.height * 0.85f
          scale(1f, down / across, center) {
            drawCircle(Brush.radialGradient(*VIGNETTE, center = center, radius = across), across, center)
          }
        },
      )
    }
    val ink = if (pictured) WSTokens.Color.accentInk else WSTokens.Color.ink1
    Column(Modifier.fillMaxWidth().align(Alignment.TopStart).padding(WSTokens.Space.md).alpha(shown), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) {
      if (!face.heading) {
        // Drawn up a step closer to the corner than the name stands, as the site's tile has them.
        Box(Modifier.fillMaxWidth().offset(x = WSTokens.Space.md - WSTokens.Space.sm, y = WSTokens.Space.sm - WSTokens.Space.md), contentAlignment = Alignment.TopEnd) { Pills(face) }
      }
      Column(verticalArrangement = Arrangement.spacedBy(LineGap)) {
        RoleText(face.title, WSTokens.Role.title, tone = ink)
        val second = if (pictured) WSTokens.Color.accentInk else WSTokens.Color.ink2
        if (face.place.isNotEmpty()) RoleText(face.place, WSTokens.Role.subhead, Modifier.alpha(if (pictured) 0.78f else 1f), tone = second, weight = FontWeight.Light)
        face.note?.let { RoleText(it, WSTokens.Role.subhead, Modifier.alpha(0.66f), tone = second, weight = FontWeight.Light) }
      }
    }
    if (!face.heading) {
      Row(
        Modifier.fillMaxWidth().align(Alignment.BottomStart).padding(WSTokens.Space.sm).alpha(shown),
        horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs),
        verticalAlignment = Alignment.Bottom,
      ) {
        if (face.held > 0) {
          CountPill(inset = WSTokens.Space.sm) {
            RoleText(if (face.held == 1) stringResource(R.string.cm_one_place) else stringResource(R.string.cm_places, face.held), WSTokens.Role.caption, tone = WSTokens.Color.ink2, weight = FontWeight.Light, maxLines = 1)
          }
        }
        Spacer(Modifier.weight(1f))
        if (face.yours || face.near) {
          CountPill(inset = WSTokens.Space.sm) {
            Row(horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs / 2), verticalAlignment = Alignment.CenterVertically) {
              if (face.yours) Seal(WSTokens.Icon.sm)
              RoleText(stringResource(if (face.yours) R.string.cm_selected else R.string.cm_nearby), WSTokens.Role.caption, maxLines = 1)
            }
          }
        }
        if (face.leads) {
          CountPill { Icon(painterResource(R.drawable.chevron_forward), null, Modifier.size(WSTokens.Icon.sm), tint = WSTokens.Color.ink1.color) }
        }
      }
    }
  }
}

@Composable
private fun cardLabel(face: CardFace): String =
  listOf(
    face.title,
    if (face.yours) stringResource(R.string.community_yours) else "",
    face.place,
    if (face.near && !face.yours) stringResource(R.string.cm_nearby) else "",
    if (face.places > 0) stringResource(R.string.cm_places, face.places) else "",
    if (face.people > 0) stringResource(R.string.cm_to_reach, face.people) else "",
    if (face.events > 0) stringResource(R.string.cm_events, face.events) else "",
  ).filter { it.isNotEmpty() }.joinToString(", ")

/** How many places, people to reach and gatherings, each a glyph and its count in a small pill; Reach out where there is nothing to count. */
@Composable
private fun Pills(face: CardFace) {
  Row(horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) {
    if (face.places == 0 && face.people == 0 && face.events == 0) {
      CountPill { RoleText(stringResource(R.string.cm_reach_out), WSTokens.Role.caption, tone = WSTokens.Color.ink2, weight = FontWeight.Light, maxLines = 1) }
    }
    if (face.places > 0) Count(R.drawable.place_glyph, face.places)
    if (face.people > 0) Count(R.drawable.person, face.people)
    if (face.events > 0) Count(R.drawable.calendar_glyph, face.events)
  }
}

@Composable
private fun Count(@DrawableRes glyph: Int, number: Int) {
  CountPill {
    Row(horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs / 2), verticalAlignment = Alignment.CenterVertically) {
      Icon(painterResource(glyph), null, Modifier.size(WSTokens.Icon.sm * 0.75f), tint = WSTokens.Color.ink2.color)
      RoleText("$number", WSTokens.Role.caption, tone = WSTokens.Color.ink2, weight = FontWeight.Light, maxLines = 1, features = "tnum")
    }
  }
}

/** A count's compact pill, as the iOS app's `countPill`: the caption on the floating glass, an icon's height. */
@Composable
private fun CountPill(inset: Dp = WSTokens.Space.xs, content: @Composable () -> Unit) {
  Box(Modifier.height(WSTokens.Icon.md).clip(CircleShape).floatingGlass(CircleShape).padding(horizontal = inset), contentAlignment = Alignment.Center) { content() }
}

/** The seal in the success green, as the site draws it. */
@Composable
fun Seal(size: Dp) {
  Icon(painterResource(R.drawable.verified_glyph), null, Modifier.size(size), tint = WSTokens.Color.success.color)
}

private val BLUR_STOPS = arrayOf(0f to Color.Black, 0.1f to Color.Black.copy(alpha = 0.8f), 0.22f to Color.Black.copy(alpha = 0.45f), 0.32f to Color.Black.copy(alpha = 0.15f), 0.4f to Color.Transparent)

private val VIGNETTE =
  arrayOf(0f to Color.Black.copy(alpha = 0.42f), 0.18f to Color.Black.copy(alpha = 0.36f), 0.36f to Color.Black.copy(alpha = 0.26f), 0.56f to Color.Black.copy(alpha = 0.14f), 0.76f to Color.Black.copy(alpha = 0.05f), 1f to Color.Transparent)

/** Each end eases out over many steps, a smooth curve rather than a band with an edge. */
private fun shadeStops(head: Float, foot: Float): Array<Pair<Float, Color>> {
  fun black(a: Float) = Color.Black.copy(alpha = a.coerceIn(0f, 1f))
  return arrayOf(
    0f to black(head), 0.08f to black(head * 0.92f), 0.17f to black(head * 0.74f), 0.27f to black(head * 0.5f), 0.37f to black(head * 0.27f), 0.46f to black(head * 0.1f),
    0.54f to Color.Transparent, 0.64f to Color.Transparent, 0.76f to black(foot * 0.36f), 0.88f to black(foot * 0.74f), 1f to black(foot),
  )
}

/** A country's flag at a row's leading edge, as the site's `Flag`: four by three, a hairline round it, the band's tone until it loads. */
@Composable
fun FlagImage(url: String?, width: Dp = WSTokens.Space.lg) {
  val shape = RoundedCornerShape(WSTokens.Radius.control * 0.4f)
  val remote by rememberRemoteImage(url)
  Box(Modifier.size(width, width * 3 / 4).clip(shape).background(WSTokens.Color.band.color).border(WSTokens.hairline, WSTokens.Color.hairline1.color, shape)) {
    (remote as? Remote.Loaded)?.let { Image(it.image, null, Modifier.matchParentSize(), contentScale = ContentScale.Crop) }
  }
}

/** A community's picture as a row's thumb, a hit square, the fill until it loads. */
@Composable
fun CommunityThumb(url: String?) {
  val shape = RoundedCornerShape(WSTokens.Radius.control)
  val remote by rememberRemoteImage(url)
  Box(Modifier.size(WSTokens.Space.hit).clip(shape).background(WSTokens.Color.fill.color).border(WSTokens.hairline, WSTokens.Color.hairline1.color, shape)) {
    (remote as? Remote.Loaded)?.let { Image(it.image, null, Modifier.matchParentSize(), contentScale = ContentScale.Crop) }
  }
}

/** Nearby beside a city within a drive of the kept city: the caption in capitals in the accent on its wash. */
@Composable
fun NearYouPill() {
  RoleText(
    stringResource(R.string.cm_nearby).uppercase(),
    WSTokens.Role.caption,
    Modifier.background(WSTokens.Color.accentWash.color, CircleShape).padding(horizontal = WSTokens.Space.xs, vertical = LineGap),
    tone = WSTokens.Color.accent,
    weight = FontWeight.SemiBold,
    maxLines = 1,
  )
}

/** A place's row in a list of communities: its flag, its name with Nearby beside it, and its lines beneath in the third ink. */
@Composable
fun CommunityRow(flag: String?, title: String, lines: List<String>, near: Boolean, onClick: () -> Unit) {
  Row(
    Modifier.fillMaxWidth().rowPress(onClick = onClick).padding(horizontal = WSTokens.Space.pageMargin, vertical = WSTokens.Space.sm),
    horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.md),
    verticalAlignment = Alignment.CenterVertically,
  ) {
    FlagImage(flag)
    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(LineGap)) {
      Row(horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs), verticalAlignment = Alignment.CenterVertically) {
        RoleText(title, WSTokens.Role.label)
        if (near) NearYouPill()
      }
      for (line in lines.filter { it.isNotEmpty() }) RoleText(line, WSTokens.Role.subhead, tone = WSTokens.Color.ink3)
    }
    Chevron()
  }
}

@Composable
fun Chevron() {
  Icon(painterResource(R.drawable.chevron_forward), null, Modifier.size(WSTokens.Icon.sm), tint = WSTokens.Color.ink3.color)
}

/** The platform's own mark, as the site's `BrandGlyph`; a platform without one is the people of a group. */
@DrawableRes
fun OnlineCommunity.mark(): Int =
  when (platform) {
    "discord" -> R.drawable.discord_mark
    "whatsapp" -> R.drawable.whatsapp_mark
    "facebook" -> R.drawable.facebook_mark
    "reddit" -> R.drawable.reddit_mark
    else -> R.drawable.person
  }

/** A group online as a row: its platform's mark, its name, where it is based and its tags as pills, and the chevron. */
@Composable
fun OnlineRow(group: OnlineCommunity, city: String?, onClick: () -> Unit) {
  Row(
    Modifier.fillMaxWidth().rowPress(onClick = onClick).padding(horizontal = WSTokens.Space.pageMargin, vertical = WSTokens.Space.sm)
      .semantics(mergeDescendants = true) { contentDescription = "${group.name}, ${group.platformName}" },
    horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.md),
    verticalAlignment = Alignment.CenterVertically,
  ) {
    Box(Modifier.size(WSTokens.Space.lg, WSTokens.Space.lg * 3 / 4), contentAlignment = Alignment.Center) {
      Icon(painterResource(group.mark()), null, Modifier.size(WSTokens.Icon.md), tint = WSTokens.Color.ink2.color)
    }
    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs / 2)) {
      RoleText(group.name, WSTokens.Role.label)
      if (city != null || group.tags.isNotEmpty()) TagPills(group.tags, city?.let { stringResource(R.string.cm_based_in, it) })
    }
    Chevron()
  }
}

/** Short words as pills, a gathering's or a group's tags, wrapping as words do; where a group is based leads, outlined apart. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun TagPills(tags: List<String>, place: String? = null, lead: (@Composable () -> Unit)? = null) {
  FlowRow(horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) {
    lead?.invoke()
    if (place != null) {
      Row(
        Modifier.border(WSTokens.hairline, WSTokens.Color.hairline2.color, CircleShape).padding(horizontal = WSTokens.Space.sm, vertical = WSTokens.Space.xs / 2),
        horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs / 2),
        verticalAlignment = Alignment.CenterVertically,
      ) {
        Icon(painterResource(R.drawable.place_glyph), null, Modifier.size(WSTokens.Icon.sm * 0.75f), tint = WSTokens.Color.ink2.color)
        RoleText(place, WSTokens.Role.caption, tone = WSTokens.Color.ink2, weight = FontWeight.Medium, maxLines = 1)
      }
    }
    for (tag in tags) TagPill(tag)
  }
}

/**
 * The chip saying how long until a gathering meets (`untilWords`), outlined apart from its tags;
 * Now, while it is under way, is the live state, the accent on its wash. Read again each minute.
 */
@Composable
fun UntilChip(starts: java.time.Instant, zone: java.time.ZoneId, repeats: Boolean) {
  var now by remember { mutableStateOf(java.time.Instant.now()) }
  LaunchedEffect(starts) {
    while (true) {
      now = java.time.Instant.now()
      delay(60_000L - now.toEpochMilli() % 60_000L)
    }
  }
  val live = !starts.isAfter(now)
  RoleText(
    Community.Meetup.untilWords(starts, now, zone, repeats),
    WSTokens.Role.caption,
    Modifier.then(if (live) Modifier.background(WSTokens.Color.accentWash.color, CircleShape) else Modifier.border(WSTokens.hairline, WSTokens.Color.hairline2.color, CircleShape))
      .padding(horizontal = WSTokens.Space.sm, vertical = WSTokens.Space.xs / 2),
    tone = if (live) WSTokens.Color.accent else WSTokens.Color.ink2,
    weight = FontWeight.Medium,
    maxLines = 1,
  )
}

/** One person and the ways to reach them, each a row that opens what it names; Discord, whose name opens nothing, copies it. */
@Composable
fun ReachRows(contact: Contact, named: Boolean = true) {
  Column(if (named) Modifier.padding(vertical = WSTokens.Space.xs) else Modifier, verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) {
    if (named) RoleText(contact.shortName, WSTokens.Role.label)
    contact.phone?.takeIf { it.isNotEmpty() }?.let { WayRow(R.drawable.message_glyph, Contact.shown(it), "sms:${it.filter { c -> !c.isWhitespace() }}") }
    contact.email?.takeIf { it.isNotEmpty() }?.let { WayRow(R.drawable.mail_glyph, it, "mailto:$it") }
    contact.instagram?.takeIf { it.isNotEmpty() }?.let {
      val handle = it.removePrefix("@")
      WayRow(R.drawable.camera_glyph, "@$handle", "https://instagram.com/$handle")
    }
    contact.discord?.takeIf { it.isNotEmpty() }?.let { WayRow(R.drawable.discord_mark, "Discord: $it", null, copies = it) }
  }
}

/** One way to reach a person or a place: its glyph, then the address in the accent, which opens it, or copies it where nothing opens it. */
@Composable
fun WayRow(@DrawableRes glyph: Int, text: String, url: String?, copies: String? = null) {
  val context = LocalContext.current
  val hint = stringResource(R.string.cm_copies_name)
  Row(
    Modifier.rowPress(bleeds = false, onClickLabel = if (copies != null) hint else null) {
      if (url != null) context.view(url) else if (copies != null) context.copy(copies)
    },
    horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
    verticalAlignment = Alignment.CenterVertically,
  ) {
    Box(Modifier.width(WSTokens.Icon.lg), contentAlignment = Alignment.Center) {
      Icon(painterResource(glyph), null, Modifier.size(WSTokens.Icon.sm), tint = WSTokens.Color.ink3.color)
    }
    RoleText(text, WSTokens.Role.subhead, tone = WSTokens.Color.accent, maxLines = 1)
  }
}

/** Opens an address in what handles it: a page, a mail, a call, a message. */
fun Context.view(url: String) {
  runCatching { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
}

fun Context.copy(text: String) {
  val clip = getSystemService(Context.CLIPBOARD_SERVICE) as android.content.ClipboardManager
  clip.setPrimaryClip(ClipData.newPlainText(text, text))
}

fun Context.shareLink(url: String, subject: String? = null) {
  val send = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, url)
  subject?.let { send.putExtra(Intent.EXTRA_SUBJECT, it) }
  startActivity(Intent.createChooser(send, null).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
}

/** A mail to us whose subject names the community's city, so the request says where it is from. */
fun touchMail(subject: String): String = "mailto:${AppConfig.contactEmail}?subject=${Uri.encode(subject)}"

/** Words with one address in them set as its link, in the accent. */
@Composable
fun linked(words: String, address: String, url: String): AnnotatedString =
  buildAnnotatedString {
    val at = words.indexOf(address)
    if (at < 0) {
      append(words)
      return@buildAnnotatedString
    }
    append(words.substring(0, at))
    withLink(LinkAnnotation.Url(url, linkStyle())) { append(address) }
    append(words.substring(at + address.length))
  }

@Composable
fun linkStyle() = TextLinkStyles(SpanStyle(color = WSTokens.Color.accent.color))

/** Where the footnote stands: the directory of many, or one listing's own page. */
enum class NoticeScope { Directory, Listing }

/**
 * The footnote the communities close on, under a hairline, as the iOS app's `CommunitiesNotice`:
 * whose a listing is, lightly, with the verse to read it by, which opens in its sheet, then the way
 * to write to us. A listing WikiSubmission vouches for (its disclaimer off) keeps only the way to write.
 */
@Composable
fun CommunitiesNotice(scope: NoticeScope, disclaimer: Boolean = true, onVerse: (VerseKey) -> Unit) {
  val key = VerseKey(17, 36)
  val whose = stringResource(if (scope == NoticeScope.Directory) R.string.cm_notice_directory else R.string.cm_notice_listing)
  val close = stringResource(R.string.cm_notice_close)
  val listed = stringResource(R.string.cm_notice_listed)
  val standard = stringResource(R.string.cm_notice_standard)
  val write = stringResource(R.string.cm_notice_write)
  val tail = stringResource(R.string.cm_notice_tail)
  val words =
    buildAnnotatedString {
      if (disclaimer) {
        append(whose)
        withLink(LinkAnnotation.Clickable("verse", linkStyle()) { onVerse(key) }) { append(key.toString()) }
        append(close)
      }
      append(listed)
      withLink(LinkAnnotation.Url(AppConfig.siteUrl.trimEnd('/') + "/listing-standard", linkStyle())) { append(standard) }
      append(". ")
      withLink(LinkAnnotation.Url("mailto:${AppConfig.contactEmail}", linkStyle())) { append(write) }
      append(tail)
    }
  Column(Modifier.fillMaxWidth().padding(vertical = WSTokens.Space.sm)) {
    Box(Modifier.fillMaxWidth().height(WSTokens.hairline).background(WSTokens.Color.hairline1.color))
    RoleText(words, WSTokens.Role.caption, Modifier.padding(top = WSTokens.Space.md), tone = WSTokens.Color.ink2)
  }
}

/** The hairline between a page's sections. */
@Composable
fun Hairline() {
  Box(Modifier.fillMaxWidth().height(WSTokens.hairline).background(WSTokens.Color.hairline1.color))
}

/**
 * One detail hung from its section's title on the page's tree, as the iOS app's `Branch`: the
 * trunk through the first line and the branch off it to the detail, a rounded turn for the last;
 * below, the trunk runs on to the next. `role` is the first line's, whose middle the branch meets;
 * a `control` (a button on its own line, as the iOS app's `ControlBranch`) is met at its own middle.
 */
@Composable
fun Modifier.branch(last: Boolean, compact: Boolean = false, role: TextRole = if (compact) WSTokens.Role.body else WSTokens.Role.lead, control: Boolean = false): Modifier {
  val ink = WSTokens.Color.ink3.color
  val density = LocalDensity.current
  val rtl = LocalLayoutDirection.current == LayoutDirection.Rtl
  val line = with(density) { role.lineHeight.sp.toPx() }
  val stroke = with(density) { WSTokens.hairline.toPx() }
  val width = with(density) { WSTokens.Space.lg.toPx() }
  val gap = with(density) { WSTokens.Space.xs.toPx() }
  val radius = with(density) { WSTokens.Radius.control.toPx() }
  val below = if (last) 0f else with(density) { (if (compact) WSTokens.Space.xs else WSTokens.Space.md).toPx() }
  return this.drawBehind {
    val x0 = if (rtl) size.width - stroke / 2 else stroke / 2
    val dir = if (rtl) -1f else 1f
    val middle = if (control) (size.height - below) / 2 else line / 2
    val end = x0 + dir * (width - gap)
    val path = Path()
    if (last) {
      val r = minOf(radius, middle)
      path.moveTo(x0, 0f)
      path.lineTo(x0, middle - r)
      path.quadraticTo(x0, middle, x0 + dir * r, middle)
      path.lineTo(end, middle)
    } else {
      path.moveTo(x0, 0f)
      path.lineTo(x0, size.height)
      path.moveTo(x0, middle)
      path.lineTo(end, middle)
    }
    drawPath(path, ink, style = Stroke(stroke))
  }.padding(start = WSTokens.Space.lg).then(if (last) Modifier else Modifier.padding(bottom = if (compact) WSTokens.Space.xs else WSTokens.Space.md))
}
