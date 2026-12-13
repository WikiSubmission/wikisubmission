package org.wikisubmission.android.features.notices

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLinkStyles
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withLink
import androidx.compose.ui.text.withStyle
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale
import kotlinx.coroutines.delay
import org.wikisubmission.android.R
import org.wikisubmission.android.app.Route
import org.wikisubmission.android.app.WikiSubmissionApp
import org.wikisubmission.android.design.BarGlyph
import org.wikisubmission.android.design.BarWord
import org.wikisubmission.android.design.Detents
import org.wikisubmission.android.design.EmptyState
import org.wikisubmission.android.design.GlassAction
import org.wikisubmission.android.design.GroupedRow
import org.wikisubmission.android.design.GroupedSection
import org.wikisubmission.android.design.PrimaryAction
import org.wikisubmission.android.design.Remote
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.Sheet
import org.wikisubmission.android.design.SheetBar
import org.wikisubmission.android.design.glassSurface
import org.wikisubmission.android.design.groundOfGroups
import org.wikisubmission.android.design.rememberRemoteImage
import org.wikisubmission.tokens.Tone
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color

/**
 * A notice's words as written (`NoticeMarkup`): links, bold and italic, each line kept, the bold
 * in the first ink so it stands out of the second around it. A link goes where `follow` takes it.
 */
@Composable
fun NoticeText(text: String, follow: (String) -> Unit, modifier: Modifier = Modifier, ink: Tone = WSTokens.Color.ink2) {
  val accent = SpanStyle(color = WSTokens.Color.accent.color)
  val strong = WSTokens.Color.ink1.color
  val words: AnnotatedString =
    remember(text, accent, strong) {
      buildAnnotatedString {
        for (run in NoticeMarkup.runs(text)) {
          val style = SpanStyle(
            fontWeight = if (run.bold) FontWeight.SemiBold else null,
            fontStyle = if (run.italic) FontStyle.Italic else null,
            color = if (run.bold) strong else androidx.compose.ui.graphics.Color.Unspecified,
          )
          val href = run.href
          if (href != null) {
            withLink(LinkAnnotation.Clickable(href, TextLinkStyles(accent)) { follow(href) }) { withStyle(style) { append(run.text) } }
          } else {
            withStyle(style) { append(run.text) }
          }
        }
      }
    }
  RoleText(words, WSTokens.Role.body, modifier, tone = ink)
}

/** The words `ago` is said in, from the app's strings. */
@Composable
private fun agoWords(): NoticesStore.Ago {
  val context = LocalContext.current
  val now = stringResource(R.string.ago_now)
  return remember(now) {
    val day = DateTimeFormatter.ofPattern("MMM d", Locale.getDefault()).withZone(ZoneId.systemDefault())
    NoticesStore.Ago(
      now = now,
      minutes = { context.getString(R.string.minutes_ago, it.toInt()) },
      hours = { context.getString(R.string.hours_ago, it.toInt()) },
      days = { context.getString(R.string.days_ago, it.toInt()) },
      day = { day.format(it) },
    )
  }
}

/** How long it has shown, said again each minute. */
@Composable
private fun Ago(started: Instant) {
  val words = agoWords()
  val said by produceState(NoticesStore.ago(started, Instant.now(), words), started) {
    while (true) {
      delay(60_000)
      value = NoticesStore.ago(started, Instant.now(), words)
    }
  }
  RoleText(said, WSTokens.Role.caption, tone = WSTokens.Color.ink3, maxLines = 1)
}

/**
 * A notice as a card, as the site's `NoticeCard` and the iPhone app's: its title on one line with
 * the close glyph at the trailing end where it may be closed, then its words, then its call to
 * action as the small glass button with how long it has shown at the trailing end of the same row
 * (the time alone on it where there is no action). Glass, as every card.
 */
@Composable
fun NoticeCard(notice: Notice, follow: (String) -> Unit, close: (() -> Unit)? = null, modifier: Modifier = Modifier) {
  Column(
    modifier.fillMaxWidth().glassSurface().padding(WSTokens.Space.md),
    verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
  ) {
    Row(horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm), verticalAlignment = Alignment.CenterVertically) {
      RoleText(notice.title, WSTokens.Role.label, Modifier.weight(1f), maxLines = 1)
      if (close != null) {
        Box(Modifier.padding(start = WSTokens.Space.xs)) {
          BarGlyph(R.drawable.close, stringResource(R.string.close_notice), tint = WSTokens.Color.ink3, onClick = close)
        }
      }
    }
    NoticeText(notice.body, follow)
    val started = notice.started
    val action = notice.action
    if (action != null || started != null) {
      Row(horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm), verticalAlignment = Alignment.CenterVertically) {
        action?.let { (label, href) -> GlassAction(label, null, { follow(href) }) }
        Spacer(Modifier.weight(1f))
        started?.let { Ago(it) }
      }
    }
  }
}

/** The count on a row, as the system marks an update waiting: white figures on the danger red, a capsule. */
@Composable
fun CountBadge(count: Int) {
  val said = stringResource(R.string.count_new, count)
  Box(
    Modifier.defaultMinSize(minWidth = WSTokens.Space.lg - WSTokens.Space.xs, minHeight = WSTokens.Space.lg - WSTokens.Space.xs)
      .clip(CircleShape)
      .background(WSTokens.Color.danger.color)
      .padding(horizontal = WSTokens.Space.xs)
      .semantics { contentDescription = said },
    contentAlignment = Alignment.Center,
  ) {
    RoleText(count.toString(), WSTokens.Role.caption, tone = WSTokens.Color.accentInk, weight = FontWeight.SemiBold)
  }
}

/** Whether Notices holds anything: a notice, or an edition of What's New this build may see. */
@Composable
fun noticesHold(): Boolean {
  val app = LocalContext.current.applicationContext as WikiSubmissionApp
  val notices by app.notices.state.collectAsStateWithLifecycle()
  val editions by app.whatsNew.state.collectAsStateWithLifecycle()
  return notices.notices.isNotEmpty() || app.whatsNew.newest(editions) != null
}

/**
 * Notices and What's New, from the bar of the rooms of every day: a bell, with a red dot at its
 * corner while a notice or the newest edition is not yet seen, as the iPhone app's.
 */
@Composable
fun NoticesButton(onClick: () -> Unit) {
  val app = LocalContext.current.applicationContext as WikiSubmissionApp
  val notices by app.notices.state.collectAsStateWithLifecycle()
  val editions by app.whatsNew.state.collectAsStateWithLifecycle()
  val unseen = notices.hasUnseen || app.whatsNew.pending(editions) != null
  Box {
    BarGlyph(R.drawable.bell_glyph, stringResource(if (unseen) R.string.notices_new else R.string.notices), onClick = onClick)
    if (unseen) {
      Box(
        Modifier.align(Alignment.TopEnd)
          .padding(WSTokens.Space.xs)
          .size(WSTokens.Space.sm)
          .clip(CircleShape)
          .background(WSTokens.Color.danger.color)
          .border(WSTokens.hairline, WSTokens.Color.page.color, CircleShape),
      )
    }
  }
}

/**
 * Notices, raised from the bar's bell and pushed from Settings: every notice the app shows now,
 * closed ones too, then What's New's five newest editions each under its version, and after them
 * the way to every one. Opening it counts them seen, the newest edition with them.
 */
@Composable
fun NoticesSheet(follow: (String) -> Unit, onClose: () -> Unit) {
  val app = LocalContext.current.applicationContext as WikiSubmissionApp
  val notices by app.notices.state.collectAsStateWithLifecycle()
  val editions by app.whatsNew.state.collectAsStateWithLifecycle()
  val recent = app.whatsNew.recent(editions)
  var allUpdates by rememberSaveable { mutableStateOf(false) }
  LaunchedEffect(notices.notices) { app.notices.markSeen() }
  LaunchedEffect(app.whatsNew.newest(editions)?.id) { app.whatsNew.newest(editions)?.let(app.whatsNew::markSeen) }
  Sheet(onDismiss = onClose, detents = Detents.Large, ground = groundOfGroups) {
    SheetBar(stringResource(R.string.notices), trailing = { BarWord(stringResource(R.string.done), onClose) })
    Column(
      Modifier.fillMaxWidth().weight(1f).verticalScroll(rememberScrollState()).navigationBarsPadding(),
      verticalArrangement = Arrangement.spacedBy(WSTokens.Space.lg),
    ) {
      Spacer(Modifier.size(WSTokens.Space.xs))
      for (notice in notices.notices) {
        NoticeCard(notice, follow, modifier = Modifier.padding(horizontal = WSTokens.Space.md))
      }
      for (edition in recent) {
        WhatsNewSection(edition, follow, current = WhatsNew.parts(edition.version) == WhatsNew.parts(app.whatsNew.build))
      }
      if (editions.editions.size > recent.size) {
        GroupedSection(rows = listOf({ GroupedRow(stringResource(R.string.all_updates), tone = WSTokens.Color.accent) { allUpdates = true } }))
      }
      if (notices.notices.isEmpty() && recent.isEmpty()) EmptyState(stringResource(R.string.no_notices))
      Spacer(Modifier.size(WSTokens.Space.lg))
    }
  }
  if (allUpdates) AllUpdatesSheet(follow, onClose = { allUpdates = false })
}

/**
 * An edition as What's New lists it, in Notices and under All updates: its features as rows under
 * its version, a developer's draft marked, the version this phone is on said, and its title beneath.
 */
@Composable
private fun WhatsNewSection(edition: WhatsNewStore.Edition, follow: (String) -> Unit, current: Boolean = false) {
  val named = stringResource(if (edition.isDraft) R.string.version_draft else R.string.version_named, edition.version)
  val header = if (current) "$named · ${stringResource(R.string.on_this_version)}" else named
  GroupedSection(
    header = header,
    footer = edition.title.ifEmpty { null },
    rows = edition.features.map { feature -> @Composable { FeatureRow(feature, follow) } },
  )
}

/** A feature: its picture or the sparkle, its name and its line, and a chevron where it opens a screen. */
@Composable
private fun FeatureRow(feature: WhatsNewStore.Feature, follow: (String) -> Unit) {
  val path = feature.href?.takeIf { Route.of(it) != null }
  Row(
    Modifier.fillMaxWidth()
      .then(if (path != null) Modifier.clickable(role = Role.Button) { follow(path) } else Modifier)
      .padding(horizontal = WSTokens.Space.md, vertical = WSTokens.Space.sm),
    horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.md),
    verticalAlignment = Alignment.Top,
  ) {
    Box(Modifier.size(WSTokens.Space.hit), contentAlignment = Alignment.Center) {
      val picture by rememberRemoteImage(feature.imageUrl?.takeIf { it.startsWith("https://") })
      when (val shown = picture) {
        is Remote.Loaded ->
          Image(shown.image, contentDescription = null, Modifier.size(WSTokens.Space.hit).clip(RoundedCornerShape(WSTokens.Radius.control)), contentScale = ContentScale.Crop)
        else -> Icon(painterResource(R.drawable.sparkle_glyph), contentDescription = null, Modifier.size(WSTokens.Icon.lg), tint = WSTokens.Color.accent.color)
      }
    }
    Column(Modifier.weight(1f)) {
      RoleText(feature.title, WSTokens.Role.label)
      RoleText(feature.body, WSTokens.Role.subhead, tone = WSTokens.Color.ink2)
    }
    if (path != null) {
      Icon(painterResource(R.drawable.chevron_forward), contentDescription = null, Modifier.size(WSTokens.Icon.sm).align(Alignment.CenterVertically), tint = WSTokens.Color.ink3.color)
    }
  }
}

/** All updates, from the foot of Notices: every edition this build may see, newest first. Opening it counts them seen. */
@Composable
private fun AllUpdatesSheet(follow: (String) -> Unit, onClose: () -> Unit) {
  val app = LocalContext.current.applicationContext as WikiSubmissionApp
  val editions by app.whatsNew.state.collectAsStateWithLifecycle()
  LaunchedEffect(Unit) {
    app.whatsNew.load()
    app.whatsNew.markAllSeen()
  }
  Sheet(onDismiss = onClose, detents = Detents.Large, ground = groundOfGroups) {
    SheetBar(stringResource(R.string.whats_new), trailing = { BarWord(stringResource(R.string.done), onClose) })
    Column(
      Modifier.fillMaxWidth().weight(1f).verticalScroll(rememberScrollState()).navigationBarsPadding(),
      verticalArrangement = Arrangement.spacedBy(WSTokens.Space.lg),
    ) {
      Spacer(Modifier.size(WSTokens.Space.xs))
      for (edition in editions.editions) WhatsNewSection(edition, follow)
      if (editions.editions.isEmpty()) EmptyState(stringResource(R.string.whats_new_empty))
      Spacer(Modifier.size(WSTokens.Space.lg))
    }
  }
}

/**
 * A notification opened in full: an announcement, whose words are the point rather than a screen
 * they lead to, or a notice of high priority as it first arrives (`heading` Notice). Its title, its
 * words as a notice sets them (so a link in them works), and the call to action as the one button
 * that leads, "Read more" where it was given no words. The button closes the sheet and goes where
 * the link does. As the iPhone app's `NotificationSheet`.
 */
@Composable
fun NotificationSheet(title: String, body: String, link: String?, actionLabel: String?, heading: String, follow: (String) -> Unit, onClose: () -> Unit) {
  Sheet(onDismiss = onClose, detents = Detents.MediumLarge) {
    SheetBar(heading, leading = { BarGlyph(R.drawable.close, stringResource(R.string.close), onClick = onClose) })
    Column(
      Modifier.fillMaxWidth().weight(1f).verticalScroll(rememberScrollState()).navigationBarsPadding()
        .padding(horizontal = WSTokens.Space.pageMargin, vertical = WSTokens.Space.md),
      verticalArrangement = Arrangement.spacedBy(WSTokens.Space.md),
    ) {
      RoleText(title, WSTokens.Role.heading, Modifier.semantics { heading() })
      SelectionContainer {
        NoticeText(body, follow = {
          onClose()
          follow(it)
        })
      }
      if (link != null) {
        PrimaryAction(actionLabel ?: stringResource(R.string.read_more), onClick = {
          onClose()
          follow(link)
        }, modifier = Modifier.padding(top = WSTokens.Space.xs))
      }
    }
  }
}

/** A notification opened in full in its sheet: its words, and where its button leads. */
data class OpenedNotification(val title: String, val body: String, val link: String?, val actionLabel: String?) {
  companion object {
    /** The streams whose notifications open in their sheet rather than on a screen. */
    val STREAMS = setOf("announcements")
  }
}
