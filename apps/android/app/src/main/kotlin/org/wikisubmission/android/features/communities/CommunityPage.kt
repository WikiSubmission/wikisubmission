package org.wikisubmission.android.features.communities

import org.wikisubmission.android.features.practices.PracticePlace
import org.wikisubmission.android.features.practices.PrayerDay
import org.wikisubmission.android.features.practices.PrayerEvent
import org.wikisubmission.android.features.practices.label
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.Spacer
import org.wikisubmission.android.features.practices.Clock
import org.wikisubmission.android.features.practices.dayAt
import android.net.Uri
import org.wikisubmission.android.features.settings.open
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.layout
import androidx.compose.ui.unit.dp
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.height
import org.wikisubmission.android.design.rowPress
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import java.time.Instant
import java.time.ZoneId
import java.time.ZonedDateTime
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle
import java.util.Locale
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import org.wikisubmission.android.R
import org.wikisubmission.android.backend.AppConfig
import org.wikisubmission.android.backend.Load
import org.wikisubmission.android.design.BarGlyph
import org.wikisubmission.android.design.Detents
import org.wikisubmission.android.design.EmptyState
import org.wikisubmission.android.design.FoldTitle
import org.wikisubmission.android.design.GlassAction
import org.wikisubmission.android.design.LoadView
import org.wikisubmission.android.design.MenuRow
import org.wikisubmission.android.design.MenuWidth
import org.wikisubmission.android.design.Popover
import org.wikisubmission.android.design.PrimaryAction
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.RoomScaffold
import org.wikisubmission.android.design.Sheet
import org.wikisubmission.android.design.SheetBar
import org.wikisubmission.android.design.StackBar
import org.wikisubmission.android.design.TagPill
import org.wikisubmission.android.features.account.CommunitySheet
import org.wikisubmission.android.features.account.LocalAccount
import org.wikisubmission.android.features.account.SignInButtons
import org.wikisubmission.android.features.quran.VerseKey
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color

/** A community's page as read: it, its places, its people, its groups online, and the others near it. */
private data class PageData(
  val community: Community,
  val locations: List<Community.Location>,
  val contacts: List<Contact>,
  val online: List<OnlineCommunity>,
  val nearby: List<Community>,
)

/**
 * One community, as the iOS app's `CommunityPage` and the site's page: its card at the head, a few
 * words, its gatherings the soonest first, each with its name, how long until it meets and its
 * tags, then when and where, each led by its glyph, a place with its ways to reach it; the people
 * to reach; its groups online; the others nearby; the footnote. The bar shares its page and says
 * whether it is the reader's own.
 */
@Composable
fun CommunityPage(reads: CommunityReads, id: String, onBack: () -> Unit, onOpen: (String) -> Unit, onGroup: (String) -> Unit, onVerse: (VerseKey) -> Unit) {
  var tries by remember { mutableIntStateOf(0) }
  // After an edit, read from the database itself: the pack is kept a minute or two at the site,
  // and the old values read back from it looked unsaved.
  var fresh by remember { mutableStateOf(false) }
  val none = stringResource(R.string.cm_none)
  val load by produceState<Load<PageData>>(Load.Waiting, id, tries) {
    value =
      Load.of {
        val all = reads.communities ?: reads.published()
        val key = reads.own(id, all)
        val community = (if (fresh) reads.one(key) else null) ?: all.firstOrNull { it.id == key } ?: reads.one(key) ?: throw NoSuchElementException(none)
        val places = runCatching { reads.places(key, fresh) }.getOrDefault(emptyList())
        val people = runCatching { reads.contacts(listOf(key)).map { it.second } }.getOrDefault(emptyList())
        val groups = runCatching { reads.online ?: reads.groups() }.getOrDefault(emptyList())
        PageData(community, places, people, groups.filter { it.communityId == key }, Community.alsoNear(listOf(community), all))
      }
  }
  val page = (load as? Load.Ready)?.value
  val zone by produceState<ZoneId?>(null, page?.community?.id) { page?.community?.let { value = reads.clock(it) } }
  val ref by reads.reference.collectAsState()
  val own = ownCommunity()
  val context = LocalContext.current
  val help =
    communityHelp(id, page?.community) {
      fresh = true
      tries++
    }
  RoomScaffold(
    bar = {
      StackBar(
        onBack,
        title = { page?.let { RoleText(it.community.city, WSTokens.Role.label, maxLines = 1) } },
        actions = {
          page?.let { p ->
            BarGlyph(R.drawable.share, stringResource(R.string.share)) { context.shareLink(AppConfig.siteUrl.trimEnd('/') + "/communities/${p.community.id}", p.community.city) }
            CommunityYours(p.community)
            help?.let { CommunityPencil(it) }
          }
        },
      )
    },
  ) { bars ->
    LoadView(load, retry = { tries++ }, Modifier.fillMaxSize().padding(bars)) { p ->
      val c = p.community
      Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(bars).padding(bottom = WSTokens.Space.xl), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xl)) {
        CommunityCard(CardFace.of(c, ref, heading = true), Modifier.padding(horizontal = WSTokens.Space.pageMargin).semantics { heading() })
        SelectionContainer {
          Column(Modifier.padding(horizontal = WSTokens.Space.pageMargin), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.lg)) {
            if (c.description.isNotEmpty()) RoleText(c.description, WSTokens.Role.lead)
            val people = p.contacts.filter { it.reachable }
            val others = p.locations.filter { place -> c.gatherings().none { it.location?.id == place.id } }
            Gatherings(c, people.isNotEmpty(), others, zone)
            if (people.isNotEmpty()) {
              Hairline()
              Section(stringResource(R.string.cm_contact_persons)) {
                Column {
                  people.forEachIndexed { index, person ->
                    Block(R.drawable.person, listOf(person.shortName), Modifier.branch(index == people.size - 1)) { ReachRows(person, named = false) }
                  }
                }
              }
            }
            if (p.online.isNotEmpty()) {
              Hairline()
              Section(stringResource(R.string.cm_online)) {
                Column {
                  for (g in p.online) OnlineRowFlush(g) { onGroup(g.id) }
                }
              }
            }
            if (p.nearby.isNotEmpty()) {
              Hairline()
              Section(stringResource(R.string.cm_also_nearby)) { Nearby(p.nearby, ref, own, onOpen) }
            }
            // The day's prayer times where it gathers, on its own clock, above the help.
            val sunPlace = c.sunPlace
            val clock = zone
            if (sunPlace != null && clock != null) {
              Hairline()
              Section(stringResource(R.string.notify_prayer), startsOpen = false) { CommunityPrayers(c.titled, sunPlace, clock) }
            }
            help?.let {
              Hairline()
              CommunityHelp(it)
            }
            CommunitiesNotice(NoticeScope.Listing, c.disclaimer, onVerse)
          }
        }
      }
    }
  }
}

/** The other communities around a page's own (`Community.alsoNear`), a community's or a vicinity's, each on its own card. */
@Composable
private fun Nearby(communities: List<Community>, ref: CommunityReads.Reference, own: String?, onOpen: (String) -> Unit) {
  Box(Modifier.layoutBleed()) { PlaceShelf(communities, ref, emptySet(), own, named = false, onOpen, grouped = false) }
}

/** A row reaching past the page's margin to the screen's edges, as a shelf scrolls under it. */
@Composable
private fun Modifier.layoutBleed(): Modifier =
  this.then(
    Modifier.layout { measurable, constraints ->
      val margin = WSTokens.Space.pageMargin.roundToPx()
      val wide = constraints.copy(minWidth = constraints.maxWidth + margin * 2, maxWidth = constraints.maxWidth + margin * 2)
      val placeable = measurable.measure(wide)
      layout(constraints.maxWidth, placeable.height) { placeable.place(-margin, 0) }
    },
  )

/** A group's row set within the page's margin, where the list's own reaches the screen's. */
@Composable
private fun OnlineRowFlush(group: OnlineCommunity, onClick: () -> Unit) {
  Box(Modifier.layoutBleed()) { OnlineRow(group, null, onClick) }
}

/** A section of the page under its title, folding where it folds, as the site's community page has it. */
@Composable
private fun Section(title: String, folds: Boolean = true, startsOpen: Boolean = true, content: @Composable () -> Unit) {
  var open by rememberSaveable(title) { mutableStateOf(startsOpen) }
  Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
    if (folds) FoldTitle(title, open) { open = !open } else RoleText(title, WSTokens.Role.title, Modifier.semantics { heading() })
    AnimatedVisibility(!folds || open, enter = fadeIn(), exit = fadeOut()) { content() }
  }
}

/**
 * The gatherings under Gatherings, the soonest to meet first; without any, a place and no gathering
 * yet is the section (Where we gather), else When we gather says whom to ask.
 */
@Composable
private fun Gatherings(c: Community, people: Boolean, others: List<Community.Location>, zone: ZoneId?) {
  val all = c.gatherings()
  when {
    all.isEmpty() && others.isNotEmpty() ->
      Section(stringResource(R.string.cm_where_we_gather)) {
        Column {
          others.forEachIndexed { index, place -> PlaceRows(place, c.city, people, Modifier.branch(index == others.size - 1)) }
          if (!others.all { it.approximate }) {
            EmptyState(
              if (people) stringResource(R.string.cm_no_times_people) else stringResource(R.string.cm_no_times_write, AppConfig.contactEmail),
              Modifier.padding(top = WSTokens.Space.lg),
            )
          }
        }
      }
    all.isEmpty() ->
      Section(stringResource(R.string.cm_when_we_gather), folds = false) {
        Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
          if (people) {
            RoleText(stringResource(R.string.cm_reach_below), WSTokens.Role.body)
          } else {
            val words = stringResource(R.string.cm_no_gathering, AppConfig.contactEmail)
            RoleText(linked(words, AppConfig.contactEmail, touchMail(stringResource(R.string.cm_touch_subject, c.city))), WSTokens.Role.body, tone = WSTokens.Color.ink2)
          }
          for (place in others) PlaceRows(place, c.city, people)
        }
      }
    else -> {
      val set = soonest(Community.Meetup.groups(all), zone, place = c.sunPlace)
      Section(stringResource(R.string.cm_gatherings)) {
        Column {
          set.forEachIndexed { index, (group, next) ->
            val last = index == set.size - 1
            Gathering(group, next, zone, if (last) others else emptyList(), c.city, people, Modifier.branch(last, role = WSTokens.Role.heading).then(if (last) Modifier else Modifier.padding(bottom = WSTokens.Space.sm)))
          }
        }
      }
    }
  }
}

/**
 * The gatherings, each with when it next starts on the community's clock (the soonest of its
 * sittings), the soonest first; one on a single date is gone once it is over; those with none ahead,
 * or with no clock to count by, follow in the order they came.
 */
fun soonest(groups: List<List<Community.Meetup>>, zone: ZoneId?, now: Instant = Instant.now(), place: Pair<Double, Double>? = null): List<Pair<List<Community.Meetup>, Instant?>> {
  val dated =
    groups.map { group -> group to zone?.let { z -> group.mapNotNull { it.next(z, now, place)?.first }.minOrNull() } }
      .filter { it.second != null || zone == null || it.first.firstOrNull()?.repeats != Community.Meetup.Repeat.Once }
  return dated.withIndex().sortedWith { a, b ->
    val x = a.value.second
    val y = b.value.second
    when {
      x != null && y != null -> if (x != y) x.compareTo(y) else a.index.compareTo(b.index)
      x != null -> -1
      y != null -> 1
      else -> a.index.compareTo(b.index)
    }
  }.map { it.value }
}

/** A gathering: its name a step under the section's title, how long until it meets and its tags, then when and where. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun Gathering(
  group: List<Community.Meetup>,
  next: Instant?,
  zone: ZoneId?,
  others: List<Community.Location>,
  city: String,
  people: Boolean,
  modifier: Modifier,
) {
  val ref = LocalCommunityKinds.current
  val tags = group.flatMap { it.tags }.fold(mutableListOf<String>()) { kept, t -> if (kept.none { it.equals(t, ignoreCase = true) }) kept += t; kept }
  Column(modifier, verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
    Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) {
      RoleText(group[0].title(ref), WSTokens.Role.heading, Modifier.semantics { heading() })
      if ((next != null && zone != null) || tags.isNotEmpty()) {
        FlowRow(horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) {
          if (next != null && zone != null) UntilChip(next, zone, group[0].repeats != Community.Meetup.Repeat.Once)
          for (tag in tags) TagPill(tag)
        }
      }
    }
    Details(group, next, zone, others, city, people)
  }
}

/** The meetup kinds' titles, for a gathering's name. */
val LocalCommunityKinds = androidx.compose.runtime.staticCompositionLocalOf<List<Community.Named>> { emptyList() }

/**
 * One name's gatherings, as the site sets them: when, the schedule with every time and the notes;
 * then where, a block for each place with its own times where they are held at more than one; then
 * where it meets online, the link's host and Join; then the community's other places.
 */
@Composable
private fun Details(group: List<Community.Meetup>, next: Instant?, zone: ZoneId?, others: List<Community.Location>, city: String, people: Boolean) {
  val context = LocalContext.current
  val places = group.mapNotNull { it.location }.distinctBy { it.id }
  val several = places.size > 1 || (places.size == 1 && group.any { it.location == null })
  val links = group.mapNotNull { it.url }.distinct()
  val times = Community.Meetup.listed(group.map { it.times })
  // The clock's name only for a gathering online, as a reader anywhere knows it.
  val clockName = if (links.isEmpty()) null else zone?.let(::zoneWords)
  val sun = group.any { it.sun != null }
  val whenWords = if (clockName != null && !sun) "$times, $clockName" else times
  Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.md)) {
    Block(R.drawable.calendar_glyph, listOf(group[0].schedule(), whenWords)) {
      // The time a start by the sun comes to on the day it next meets, on the community's clock.
      if (sun && next != null && zone != null) {
        RoleText(sunClock(next, zone, clockName), WSTokens.Role.subhead, tone = WSTokens.Color.ink2, features = "tnum")
      }
      if (links.isNotEmpty() && next != null && zone != null) {
        val here = ZoneId.systemDefault()
        if (zone.rules.getOffset(next) != here.rules.getOffset(next)) {
          val time = next.atZone(here).format(DateTimeFormatter.ofLocalizedTime(FormatStyle.SHORT).withLocale(Locale.getDefault()))
          RoleText(stringResource(R.string.cm_your_time, time), WSTokens.Role.subhead, tone = WSTokens.Color.ink2, features = "tnum")
        }
      }
      for (note in group.map { it.notes }.filter { it.isNotEmpty() }) RoleText(note, WSTokens.Role.body, tone = WSTokens.Color.ink2)
    }
    for (place in places) {
      PlaceRows(place, city, people, times = if (several) Community.Meetup.listed(group.filter { it.location?.id == place.id }.map { it.times }) else null)
    }
    for (link in links) {
      val host = shownSite(runCatching { android.net.Uri.parse(link).host }.getOrNull() ?: link)
      Block(R.drawable.website_glyph, listOf(stringResource(R.string.cm_online), host)) {
        GlassAction(stringResource(R.string.cm_join), R.drawable.open_external_glyph, { context.view(link) }, Modifier.padding(top = WSTokens.Space.xs), description = stringResource(R.string.cm_join_online, host), after = true)
      }
    }
    for (place in others) PlaceRows(place, city, people)
  }
}

/** A zone as a reader anywhere knows it, "Pacific Time"; its own id where the phone names none. */
/**
 * The time a start by the sun comes to on the day it next meets, on the community's clock: "5:21 AM
 * today", "5:22 AM tomorrow", else with its date, and with the clock's name for a gathering online.
 */
@Composable
private fun sunClock(next: Instant, zone: ZoneId, named: String?): String {
  val time = Clock.time(next, zone)
  val day = dayAt(next, zone)
  val today = dayAt(Instant.now(), zone)
  val words =
    when (day) {
      today -> stringResource(R.string.cm_sun_today, time)
      today.plusDays(1) -> stringResource(R.string.cm_sun_tomorrow, time)
      else -> stringResource(R.string.cm_sun_on, time, day.format(DateTimeFormatter.ofPattern("EEEE, MMMM d", Locale.getDefault())))
    }
  return named?.let { "$words, $it" } ?: words
}

private fun zoneWords(zone: ZoneId): String = runCatching { DateTimeFormatter.ofPattern("vvvv", Locale.getDefault()).format(ZonedDateTime.now(zone)) }.getOrDefault(zone.id)

/** A site's address as a reader says it: without its scheme, its www or a closing slash. */
fun shownSite(website: String): String {
  var text = website
  for (prefix in listOf("https://", "http://", "www.")) if (text.lowercase().startsWith(prefix)) text = text.drop(prefix.length)
  return text.removeSuffix("/")
}

/**
 * A block of a gathering: its glyph in a narrow leading column, level with the first line, and
 * beside it its lines in the lead's size, the first in the first ink and the rest in the second,
 * then what more it holds.
 */
@Composable
private fun Block(glyph: Int, lines: List<String>, modifier: Modifier = Modifier, more: @Composable () -> Unit = {}) {
  val shown = lines.filter { it.isNotEmpty() }
  Row(modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
    Box(Modifier.width(WSTokens.Icon.lg).padding(top = WSTokens.Space.xs / 2)) {
      Icon(painterResource(glyph), null, Modifier.size(WSTokens.Icon.md), tint = WSTokens.Color.ink3.color)
    }
    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) {
      if (shown.isNotEmpty()) {
        Column {
          shown.forEachIndexed { index, line -> RoleText(line, WSTokens.Role.lead, tone = if (index == 0) WSTokens.Color.ink1 else WSTokens.Color.ink2, features = "tnum", tight = true) }
        }
      }
      more()
    }
  }
}

/**
 * A place it gathers: given only as its area, the area alone with the way into maps beside it and
 * where to ask for the door; else its address, its times where a gathering has several places, its
 * notes, then Address (the maps and the copy) and its ways to reach it, in one wrapping row.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun PlaceRows(place: Community.Location, city: String, people: Boolean, modifier: Modifier = Modifier, times: String? = null) {
  val context = LocalContext.current
  if (place.approximate) {
    Block(R.drawable.place_glyph, emptyList(), modifier) {
      Column {
        Row(horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs), verticalAlignment = Alignment.CenterVertically) {
          RoleText(place.addressLines.firstOrNull() ?: place.title, WSTokens.Role.lead)
          place.googleMaps?.let { maps ->
            BarGlyph(R.drawable.open_external_glyph, stringResource(R.string.cm_open_maps)) { context.view(maps) }
          }
        }
        times?.let { RoleText(it, WSTokens.Role.lead, tone = WSTokens.Color.ink2, features = "tnum") }
      }
      val words = if (people) stringResource(R.string.cm_area_people) else stringResource(R.string.cm_area_write, AppConfig.contactEmail)
      RoleText(linked(words, AppConfig.contactEmail, touchMail(stringResource(R.string.cm_touch_subject, city))), WSTokens.Role.subhead, tone = WSTokens.Color.ink2)
      place.notes?.takeIf { it.isNotEmpty() }?.let { RoleText(it, WSTokens.Role.subhead, tone = WSTokens.Color.ink2) }
      if (place.reachable) FlowRow(horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) { Ways(place) }
    }
    return
  }
  val lines = place.addressLines
  val address = place.address.trim()
  Block(R.drawable.place_glyph, if (lines.isEmpty()) listOf(place.title) else listOf(lines[0], lines.drop(1).joinToString(", ")), modifier) {
    times?.let { RoleText(it, WSTokens.Role.subhead, tone = WSTokens.Color.ink2) }
    place.notes?.takeIf { it.isNotEmpty() }?.let { RoleText(it, WSTokens.Role.subhead, tone = WSTokens.Color.ink2) }
    if (place.point != null || address.isNotEmpty() || place.reachable) {
      FlowRow(Modifier.padding(top = WSTokens.Space.xs), horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) {
        if (place.point != null || address.isNotEmpty()) MapsButton(place.googleMaps, address)
        Ways(place)
      }
    }
  }
}

/** Address, which opens the way into Google Maps and the copy of the address in one menu; Copied for a moment once copied. */
@Composable
private fun MapsButton(google: String?, address: String) {
  val context = LocalContext.current
  var open by remember { mutableStateOf(false) }
  var copied by remember { mutableStateOf(false) }
  LaunchedEffect(copied) {
    if (copied) {
      delay(WSTokens.Motion.Duration.pause.toLong())
      copied = false
    }
  }
  Box {
    GlassAction(stringResource(if (copied) R.string.copied else R.string.cm_address), if (copied) R.drawable.check else R.drawable.place_glyph, { open = true })
    Popover(open, onClose = { open = false }, width = MenuWidth) {
      google?.let { url ->
        MenuRow(stringResource(R.string.cm_google_maps), R.drawable.google_mark, onClick = {
          open = false
          context.view(url)
        })
      }
      if (address.isNotEmpty()) {
        MenuRow(stringResource(R.string.cm_copy_address), R.drawable.content_copy, onClick = {
          open = false
          context.copy(address)
          copied = true
        })
      }
    }
  }
}

/** A place's ways to reach it as small glass buttons: Website, Call (a place answers a call where a person is texted), Email and Instagram. */
@Composable
private fun Ways(place: Community.Location) {
  val context = LocalContext.current
  place.website?.takeIf { it.isNotEmpty() }?.let { site ->
    GlassAction(stringResource(R.string.cm_website), R.drawable.website_glyph, { context.view(site) }, description = "${stringResource(R.string.cm_website)}, ${shownSite(site)}")
  }
  place.phone?.takeIf { it.isNotEmpty() }?.let { phone ->
    GlassAction(stringResource(R.string.cm_call), R.drawable.phone_glyph, { context.view("tel:" + phone.filter { it == '+' || it.isDigit() }) }, description = "${stringResource(R.string.cm_call)} ${Contact.shown(phone)}")
  }
  place.email?.takeIf { it.isNotEmpty() }?.let { email ->
    GlassAction(stringResource(R.string.cm_email), R.drawable.mail_glyph, { context.view("mailto:$email") }, description = "${stringResource(R.string.cm_email)} $email")
  }
  place.instagram?.takeIf { it.isNotEmpty() }?.let { ig ->
    val handle = ig.removePrefix("@")
    GlassAction(stringResource(R.string.cm_instagram), R.drawable.camera_glyph, { context.view("https://instagram.com/$handle") }, description = "${stringResource(R.string.cm_instagram)}, @$handle")
  }
}

/**
 * Whether the community is the reader's own, in the bar, as the iOS app's `CommunityYours`: the
 * seal where it is, else the way to set it, which opens the chooser; signed out, it asks them to
 * sign in first.
 */
@Composable
private fun CommunityYours(community: Community) {
  val account = LocalAccount.current
  val user by account.user.collectAsState()
  val profile by account.profile.collectAsState()
  val yours = profile?.communityId == community.id
  var changing by remember { mutableStateOf(false) }
  var signingIn by remember { mutableStateOf(false) }
  BarGlyph(if (yours) R.drawable.verified_glyph else R.drawable.add_glyph, stringResource(if (yours) R.string.cm_is_yours else R.string.cm_set_yours)) {
    if (user == null) signingIn = true else changing = true
  }
  if (changing) CommunitySheet(profile, onClose = { changing = false })
  if (signingIn) {
    // Signed in from here, the chooser follows at once.
    LaunchedEffect(user) {
      if (user != null) {
        signingIn = false
        changing = true
      }
    }
    Sheet(onDismiss = { signingIn = false }) {
      SheetBar(stringResource(R.string.sign_in), leading = { BarGlyph(R.drawable.close, stringResource(R.string.close)) { signingIn = false } })
      Column(Modifier.padding(WSTokens.Space.lg), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.lg)) {
        RoleText(stringResource(R.string.cm_sign_in_set, community.city), WSTokens.Role.lead, tone = WSTokens.Color.ink2)
        SignInButtons()
      }
    }
  }
}

/**
 * A group online, as the iOS app's `OnlineGroupView`: headed by the card of the community it is
 * based in, or its name and where it is based alone; its tags, what it is, and the way in, Join on
 * its platform where it is open, Request to join where it is by invite; the footnote.
 */
@Composable
fun OnlineGroupScreen(reads: CommunityReads, id: String, onBack: () -> Unit, onVerse: (VerseKey) -> Unit) {
  var tries by remember { mutableIntStateOf(0) }
  val none = stringResource(R.string.cm_none)
  val load by produceState<Load<OnlineCommunity>>(reads.online?.firstOrNull { it.id == id }?.let { Load.Ready(it) } ?: Load.Waiting, id, tries) {
    val fresh = Load.of { reads.groups().firstOrNull { it.id == id } ?: throw NoSuchElementException(none) }
    if (fresh is Load.Ready || value !is Load.Ready) value = fresh
  }
  val group = (load as? Load.Ready)?.value
  val people by produceState<List<Contact>?>(null, id) { value = runCatching { reads.groupPeople(id) }.getOrNull() }
  val based by produceState<Pair<String, String?>?>(null, group?.communityId) { group?.communityId?.let { value = runCatching { reads.based(it) }.getOrNull() } }
  val context = LocalContext.current
  val scope = rememberCoroutineScope()
  RoomScaffold(
    bar = {
      StackBar(
        onBack,
        title = { group?.let { RoleText(it.name, WSTokens.Role.label, maxLines = 1) } },
        actions = {
          group?.let { g ->
            BarGlyph(R.drawable.share, stringResource(R.string.share)) { context.shareLink(AppConfig.siteUrl.trimEnd('/') + "/communities/online#group-${g.id}", g.name) }
          }
        },
      )
    },
  ) { bars ->
    LoadView(load, retry = { scope.launch { tries++ } }, Modifier.fillMaxSize().padding(bars)) { g ->
      val city = based?.first
      Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(bars).padding(bottom = WSTokens.Space.xl), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.lg)) {
        val picture = based?.second
        if (picture != null) {
          CommunityCard(CardFace(g.name, city?.let { stringResource(R.string.cm_based_in, it) } ?: g.platformName, picture, heading = true), Modifier.padding(horizontal = WSTokens.Space.pageMargin).semantics { heading() })
        } else {
          Column(Modifier.padding(horizontal = WSTokens.Space.pageMargin), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) {
            RoleText(g.name, WSTokens.Role.title, Modifier.semantics { heading() })
            RoleText(city?.let { stringResource(R.string.cm_based_in, it) } ?: g.platformName, WSTokens.Role.body, tone = WSTokens.Color.ink2)
          }
        }
        // What it is and the way in, one group, as the iOS app sets them: the tags close over the
        // words they belong to, the words in the lead, Join a step beneath.
        Column(Modifier.padding(horizontal = WSTokens.Space.pageMargin), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.md)) {
          if (g.tags.isNotEmpty() || g.description.isNotEmpty()) {
            Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
              if (g.tags.isNotEmpty()) TagPills(g.tags)
              if (g.description.isNotEmpty()) RoleText(g.description, WSTokens.Role.lead)
            }
          }
          if (g.isOpen && g.url.isNotEmpty()) {
            PrimaryAction(stringResource(R.string.cm_join_on, g.platformName), { context.view(g.url) }, glyph = g.mark())
          } else if (!g.isOpen) {
            PrimaryAction(stringResource(R.string.cm_request), { context.view(g.requestUrl(people ?: g.people, AppConfig.contactEmail)) }, glyph = g.mark())
          }
        }
        Column(Modifier.padding(horizontal = WSTokens.Space.pageMargin)) { CommunitiesNotice(NoticeScope.Listing, g.disclaimer, onVerse) }
      }
    }
  }
}

/**
 * Whether a community's address is a vicinity's, as the iOS app's `CommunityAddress` tells: from the
 * rows as last read, or read for it where the app was opened by the link.
 */
@Composable
fun rememberIsVicinity(reads: CommunityReads, id: String): Boolean {
  fun told() = Community.isVicinity(id, reads.reference.value.vicinities, reads.communities.orEmpty())
  val vicinity by produceState(told(), id) {
    if (!value && '-' in id && reads.communities == null) runCatching { reads.published() }
    value = told()
  }
  return vicinity
}

/**
 * Communities that share a vicinity, as the iOS app's `VicinityPage`: each place's card; the
 * gatherings that next meet across them as an agenda by day; the people to reach with the places
 * each answers for; Help with these listings, folded, each place's Request to manage and Suggest a
 * change, or the seal and Edit for one the reader keeps; the communities also nearby; the footnote.
 */
@Composable
fun VicinityPage(reads: CommunityReads, id: String, onBack: () -> Unit, onOpen: (String) -> Unit, onVerse: (VerseKey) -> Unit) {
  var tries by remember { mutableIntStateOf(0) }
  // The places edited from here, read again from the database itself, as a community's page does.
  val edited = remember { mutableSetOf<String>() }
  val none = stringResource(R.string.cm_none)
  val ref by reads.reference.collectAsState()
  val load by produceState<Load<List<Community>>>(Load.Waiting, id, tries) {
    value =
      Load.of {
        Community.members(id, reads.communities ?: reads.published()).ifEmpty { throw NoSuchElementException(none) }
          .map { c -> if (c.id in edited) reads.one(c.id) ?: c else c }
      }
  }
  val members = (load as? Load.Ready)?.value.orEmpty()
  val nearby by produceState(emptyList<Community>(), members) {
    value = runCatching { Community.alsoNear(members, reads.communities ?: reads.published()) }.getOrDefault(emptyList())
  }
  val people by produceState<List<Pair<Contact, List<String>>>>(emptyList(), members) {
    val rows = runCatching { reads.contacts(members.map { it.id }) }.getOrDefault(emptyList())
    val kept = mutableListOf<Pair<Contact, MutableList<String>>>()
    for (c in members) {
      for ((community, contact) in rows) {
        if (community != c.id || !contact.reachable) continue
        val at = kept.indexOfFirst { it.first.id == contact.id }
        if (at >= 0) kept[at].second += c.city else kept += contact to mutableListOf(c.city)
      }
    }
    value = kept
  }
  val clocks by produceState<Map<String, ZoneId>>(emptyMap(), members) { value = members.mapNotNull { c -> reads.clock(c)?.let { c.id to it } }.toMap() }
  val point = keptPoint()
  val own = ownCommunity()
  val context = LocalContext.current
  val title = ref.vicinities.firstOrNull { it.id == id }?.title.orEmpty()
  RoomScaffold(
    bar = {
      StackBar(
        onBack,
        title = { RoleText(title, WSTokens.Role.label, maxLines = 1) },
        actions = { BarGlyph(R.drawable.share, stringResource(R.string.share)) { context.shareLink(AppConfig.siteUrl.trimEnd('/') + "/communities/$id", title) } },
      )
    },
  ) { bars ->
    LoadView(load, retry = { tries++ }, Modifier.fillMaxSize().padding(bars)) { all ->
      val near = point?.let { p -> Community.near(all, p).map { it.id }.toSet() }.orEmpty()
      Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(bars).padding(horizontal = WSTokens.Space.pageMargin).padding(bottom = WSTokens.Space.xl),
        verticalArrangement = Arrangement.spacedBy(WSTokens.Space.md),
      ) {
        for (c in all) CommunityCard(CardFace.of(c, ref, near = c.id in near, yours = c.id == own).copy(leads = true), Modifier.rowPress(bleeds = false) { onOpen(c.id) })
        Agenda(all, clocks, onOpen)
        if (people.isNotEmpty()) {
          VicinitySection(stringResource(R.string.cm_contact_persons)) {
            Column {
              people.forEachIndexed { index, (contact, places) ->
                Block(R.drawable.person, listOf(contact.shortName), Modifier.branch(index == people.size - 1)) {
                  RoleText(Community.Meetup.listed(places), WSTokens.Role.subhead, tone = WSTokens.Color.ink2)
                  ReachRows(contact, named = false)
                }
              }
            }
          }
        }
        VicinitySection(stringResource(R.string.cm_help_listings), startsOpen = false) {
          Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.lg)) {
            for (c in all) {
              // Each place's standing read as its own page reads it, without the pencil in the bar.
              val ways =
                communityHelp(c.id, c) {
                  edited += c.id
                  tries++
                }
              Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
                RoleText(c.city, WSTokens.Role.body, weight = FontWeight.Medium)
                ways?.let { HelpRows(it) }
              }
            }
          }
        }
        // The communities around it, as a community's page has them.
        if (nearby.isNotEmpty()) VicinitySection(stringResource(R.string.cm_also_nearby)) { Nearby(nearby, ref, own, onOpen) }
        CommunitiesNotice(NoticeScope.Directory, onVerse = onVerse)
      }
    }
  }
}

/** A section of a vicinity's page: apart under a hairline, its title folding it. */
@Composable
private fun VicinitySection(title: String, startsOpen: Boolean = true, content: @Composable () -> Unit) {
  Column(Modifier.padding(top = WSTokens.Space.sm), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.lg)) {
    Hairline()
    Section(title, startsOpen = startsOpen, content = content)
  }
}

/** A gathering on a vicinity's agenda: its place, its sittings, and when it next meets. */
private data class Held(val place: Community, val group: List<Community.Meetup>, val next: Instant?)

/**
 * The gatherings across a vicinity's places as an agenda: a day's name, how long until its first,
 * then the gatherings that next meet on it as rows on one card; those with none ahead close it
 * under Later.
 */
@Composable
private fun Agenda(members: List<Community>, clocks: Map<String, ZoneId>, onOpen: (String) -> Unit) {
  val kinds = LocalCommunityKinds.current
  val held =
    members.flatMap { c -> soonest(Community.Meetup.groups(c.gatherings()), clocks[c.id], place = c.sunPlace).map { (group, next) -> Held(c, group, next) } }
      .withIndex()
      .sortedWith { a, b ->
        val x = a.value.next
        val y = b.value.next
        when {
          x != null && y != null -> if (x != y) x.compareTo(y) else a.index.compareTo(b.index)
          x != null -> -1
          y != null -> 1
          else -> a.index.compareTo(b.index)
        }
      }.map { it.value }
  if (held.isEmpty()) return
  val today = stringResource(R.string.cm_today)
  val tomorrow = stringResource(R.string.cm_tomorrow)
  val later = stringResource(R.string.cm_later)
  val days = mutableListOf<Triple<java.time.LocalDate?, String, MutableList<Held>>>()
  for (item in held) {
    val zone = clocks[item.place.id] ?: ZoneId.systemDefault()
    val day = item.next?.atZone(zone)?.toLocalDate()
    val last = days.lastOrNull()
    if (last != null && last.first == day) {
      last.third += item
      continue
    }
    val now = java.time.LocalDate.now(zone)
    val name =
      when {
        day == null -> later
        day == now -> today
        day == now.plusDays(1) -> tomorrow
        else -> day.format(DateTimeFormatter.ofPattern("EEEE, MMMM d", Locale.getDefault()))
      }
    days += Triple(day, name, mutableListOf(item))
  }
  VicinitySection(stringResource(R.string.cm_upcoming)) {
    Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.lg)) {
      for ((_, name, items) in days) {
        Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
          RoleText(name, WSTokens.Role.heading, Modifier.semantics { heading() })
          val shape = androidx.compose.foundation.shape.RoundedCornerShape(WSTokens.Radius.card)
          Column(
            Modifier.fillMaxWidth().clip(shape).background(WSTokens.Color.card.color).border(WSTokens.hairline / 2, WSTokens.Color.hairline1.color, shape),
          ) {
            items.forEachIndexed { index, item ->
              if (index > 0) Box(Modifier.padding(start = WSTokens.Space.md).fillMaxWidth().height(WSTokens.hairline).background(WSTokens.Color.hairline1.color))
              AgendaRow(item, clocks[item.place.id] ?: ZoneId.systemDefault(), kinds) { onOpen(item.place.id) }
            }
          }
        }
      }
    }
  }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun AgendaRow(item: Held, zone: ZoneId, kinds: List<Community.Named>, onClick: () -> Unit) {
  val (place, group, next) = item
  Row(
    Modifier.fillMaxWidth().rowPress(bleeds = false, onClick = onClick).padding(horizontal = WSTokens.Space.md, vertical = WSTokens.Space.sm),
    horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
    verticalAlignment = Alignment.CenterVertically,
  ) {
    Column(Modifier.weight(1f)) {
      FlowRow(horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) {
        RoleText(group[0].title(kinds), WSTokens.Role.label, Modifier.align(Alignment.CenterVertically))
        if (next != null) UntilChip(next, zone, repeats = false)
      }
      val times = Community.Meetup.listed(group.map { it.times })
      RoleText("${place.city} · ${group[0].schedule()} · $times", WSTokens.Role.caption, tone = WSTokens.Color.ink3)
    }
    Chevron()
  }
}

/**
 * The day's prayer times where a community gathers, on its clock, as the iOS app's
 * `CommunityPrayers`: each on the page's tree, the one under way in the accent with Now, then the
 * place and the time there to the minute with its clock's short name. Read again each minute.
 */
@Composable
private fun CommunityPrayers(place: String, at: Pair<Double, Double>, zone: ZoneId) {
  val now by produceState(Instant.now()) {
    while (true) {
      kotlinx.coroutines.delay(60_000L - System.currentTimeMillis() % 60_000L)
      value = Instant.now()
    }
  }
  val day = PrayerDay.of(PracticePlace("", at.first, at.second, zone.id), now, midpoint = false) ?: return
  val prayers = PrayerEvent.prayers
  Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
    Column {
      prayers.forEachIndexed { index, event ->
        val live = day.current?.event == event
        val tone = if (live) WSTokens.Color.accent else WSTokens.Color.ink1
        Row(Modifier.branch(index == prayers.size - 1, compact = true), horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs), verticalAlignment = Alignment.CenterVertically) {
          RoleText(stringResource(event.label), WSTokens.Role.body, tone = tone, weight = FontWeight.Medium, maxLines = 1)
          if (live) NowChip()
          Spacer(Modifier.weight(1f).widthIn(min = WSTokens.Space.md))
          RoleText(day.times[event]?.let { Clock.time(it, zone) } ?: stringResource(R.string.pr_unavailable), WSTokens.Role.body, tone = if (live) WSTokens.Color.accent else WSTokens.Color.ink2, features = "tnum", maxLines = 1)
        }
      }
    }
    RoleText("$place · ${Clock.time(now, zone)} ${Clock.zoneShort(zone, now)}", WSTokens.Role.caption, tone = WSTokens.Color.ink2)
  }
}

/** The prayer under way, said beside its name as the iOS app's capsule says it. */
@Composable
private fun NowChip() {
  RoleText(
    stringResource(R.string.cm_prayer_now),
    WSTokens.Role.caption,
    Modifier.clip(CircleShape).background(WSTokens.Color.accentWash.color).padding(horizontal = WSTokens.Space.xs),
    tone = WSTokens.Color.accent,
    weight = FontWeight.Medium,
  )
}
