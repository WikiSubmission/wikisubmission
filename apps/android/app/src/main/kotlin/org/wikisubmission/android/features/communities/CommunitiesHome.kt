package org.wikisubmission.android.features.communities

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withLink
import java.text.Normalizer
import java.util.Locale
import org.wikisubmission.android.R
import org.wikisubmission.android.backend.AppConfig
import org.wikisubmission.android.backend.Load
import org.wikisubmission.android.design.BarGlyph
import org.wikisubmission.android.design.CardShelf
import org.wikisubmission.android.design.Chip
import org.wikisubmission.android.design.Detents
import org.wikisubmission.android.design.EmptyState
import org.wikisubmission.android.design.GlassAction
import org.wikisubmission.android.design.LoadView
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.RoomScaffold
import org.wikisubmission.android.design.SearchField
import org.wikisubmission.android.design.Segmented
import org.wikisubmission.android.design.Sheet
import org.wikisubmission.android.design.SheetBar
import org.wikisubmission.android.design.StackBar
import org.wikisubmission.android.design.rowPress
import org.wikisubmission.android.features.account.LocalAccount
import org.wikisubmission.android.features.practices.LocalCity
import org.wikisubmission.android.features.quran.VerseKey
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color

/** Physical or Online, as the site's communities page and Explore choose them. */
enum class Gathering { Physical, Online }

/** The kept city's point, where one is kept, for what is within a drive. */
@Composable
fun keptPoint(): Pair<Double, Double>? {
  val place by LocalCity.current.place.collectAsState()
  return place?.let { it.latitude to it.longitude }
}

/** The reader's own community's id, where they have one. */
@Composable
fun ownCommunity(): String? {
  val profile by LocalAccount.current.profile.collectAsState()
  return profile?.communityId
}

/** The phone's country, which places a person whose country has no community yet. */
fun phoneCountry(): String? = Locale.getDefault().country.ifEmpty { null }

/** The areas by nearness, as the iOS app's `byNearness` orders them, with their titles. */
fun regions(all: List<Community>, ref: CommunityReads.Reference, elsewhere: String, own: String?, place: Pair<Double, Double>?) =
  Community.byNearness(all, ref.named, elsewhere, own, phoneCountry(), place)

/**
 * A row of places as cards, as Explore and the site's page set them: a community its own card,
 * those sharing a vicinity one card (unless `grouped` is off, as a page's Also nearby sets each
 * community apart), each opening its page. `named`, in a region of many
 * countries, each card says its country in place of its state.
 */
@Composable
fun PlaceShelf(items: List<Community>, ref: CommunityReads.Reference, near: Set<String>, own: String?, named: Boolean, onOpen: (String) -> Unit, grouped: Boolean = true) {
  val listed = if (grouped) Community.listed(items, ref.vicinities) else items.map { Community.Listed.One(it) }
  CardShelf(listed, wide = true) { listed, modifier ->
    when (listed) {
      is Community.Listed.One -> {
        val c = listed.community
        CommunityCard(CardFace.of(c, ref, near = c.id in near, yours = c.id == own, named = named), modifier.rowPress(bleeds = false) { onOpen(c.id) })
      }
      is Community.Listed.Several -> {
        val members = listed.members
        val id = if (members.size == 1) members[0].id else listed.vicinity.id
        CommunityCard(
          CardFace.of(listed.vicinity, members, ref, near = members.any { it.id in near }, yours = members.any { it.id == own }),
          modifier.rowPress(bleeds = false) { onOpen(id) },
        )
      }
    }
  }
}

/** See all, a small glass pill with its chevron, under a row too long to take in at a glance. */
@Composable
fun SeeAll(onClick: () -> Unit) {
  GlassAction(stringResource(R.string.see_all), R.drawable.chevron_forward, onClick, Modifier.padding(horizontal = WSTokens.Space.pageMargin), after = true)
}

/** Countries English names with an article, beside those that begin "United" or end "Islands". */
private val WITH_ARTICLE = setOf(
  "Netherlands", "Philippines", "Bahamas", "Maldives", "Gambia", "Czech Republic", "Dominican Republic",
  "Central African Republic",
)

/**
 * A region in one plain sentence: its first communities by their own names, never a vicinity's,
 * and in a region of many countries, where they are. "Los Angeles, Irvine, San Jose, Tucson,
 * Phoenix and 6 more." under United States, "Pristina and Stockholm in Kosovo and Sweden." under Europe. Five
 * communities at most are named, then how many more there are, a link that opens the region's full
 * list (`onMore`), as See all does; three countries, then "and beyond". No figures but that one.
 * Null for a region with no place. The site says it in the same words (`areaSummary`).
 */
@Composable
fun regionSummary(items: List<Community>, ref: CommunityReads.Reference, onMore: () -> Unit): AnnotatedString? {
  // Each community by its own name, never the vicinity a card gathers it under.
  val places = items.map { it.city }.filter { it.isNotEmpty() }.distinct()
  if (places.isEmpty()) return null
  // A country's own region is titled with it, so the sentence does not say it again.
  val countries = if (Community.isCountryArea(items, ref.areas)) emptyList() else items.map { it.countryName }
  val lands = countries.filter { it.isNotEmpty() }.distinct().map {
    if (it in WITH_ARTICLE || it.startsWith("United ") || it.endsWith("Islands")) stringResource(R.string.cm_sum_the, it) else it
  }
  @Composable
  fun joined(words: List<String>) =
    if (words.size < 2) words.firstOrNull().orEmpty() else stringResource(R.string.list_and, words.dropLast(1).joinToString(", "), words.last())
  val land = if (lands.size > 3) stringResource(R.string.cm_sum_beyond, lands.take(3).joinToString(", ")) else joined(lands)
  val after = if (land.isEmpty()) "." else stringResource(R.string.cm_sum_in, land)
  val more = places.size - 5
  val before = if (more > 0) stringResource(R.string.cm_sum_and, places.take(5).joinToString(", ")) else joined(places)
  val rest = if (more > 0) stringResource(R.string.cm_sum_more, more) else ""
  val style = linkStyle()
  return buildAnnotatedString {
    append(before)
    if (more > 0) withLink(LinkAnnotation.Clickable("more", style) { onMore() }) { append(rest) }
    append(after)
  }
}

/**
 * A region's name with the chevron at its row's end that folds it away and opens it again, as the
 * site's area titles stand; `leading` before the name where it has one, the region's flag.
 * `count`, how many places it holds, follows the name on its baseline: the bare number in the
 * name's role drawn a little smaller, light, in the third ink, close to the name. `summary`, the
 * region in one plain sentence (`regionSummary`), stands close beneath the name and stays while
 * the region is folded.
 */
@Composable
fun RegionHeader(
  title: String,
  open: Boolean,
  role: org.wikisubmission.tokens.TextRole = WSTokens.Role.title,
  leading: (@Composable () -> Unit)? = null,
  count: Int? = null,
  summary: AnnotatedString? = null,
  toggle: () -> Unit,
) {
  val state = stringResource(if (open) R.string.expanded else R.string.collapsed)
  val spoken = when {
    !summary.isNullOrEmpty() -> "$title, ${summary.text}"
    count == null -> title
    else -> pluralStringResource(R.plurals.region_places, count, title, count)
  }
  Row(
    Modifier.fillMaxWidth().rowPress(onClick = toggle).padding(horizontal = WSTokens.Space.pageMargin).clearAndSetSemantics {
      heading()
      contentDescription = spoken
      stateDescription = state
      onClick { toggle(); true }
    },
    horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
    verticalAlignment = Alignment.CenterVertically,
  ) {
    leading?.invoke()
    Column(Modifier.weight(1f)) {
      if (count == null) {
        RoleText(title, role)
      } else {
        Row(horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) {
          RoleText(title, role, Modifier.weight(1f, fill = false).alignByBaseline())
          RoleText(
            count.toString(),
            role,
            // Relative to whichever name it follows, which no one role can say; scaled from its
            // foot, so it keeps the name's baseline.
            Modifier.alignByBaseline().graphicsLayer(scaleX = 0.85f, scaleY = 0.85f, transformOrigin = TransformOrigin(0f, 1f)),
            tone = WSTokens.Color.ink3,
            weight = FontWeight.Light,
          )
        }
      }
      if (!summary.isNullOrEmpty()) RoleText(summary, WSTokens.Role.subhead, tone = WSTokens.Color.ink2)
    }
    Icon(painterResource(R.drawable.chevron_down), null, Modifier.size(WSTokens.Icon.md).rotate(if (open) 0f else -90f), tint = WSTokens.Color.accent.color)
  }
}

/** Those whose name begins with `word` first, accents and case set aside, each part in the order it came. */
fun <T> leading(items: List<T>, name: (T) -> String, word: String): List<T> {
  fun fold(text: String) = Normalizer.normalize(text, Normalizer.Form.NFD).replace(Regex("\\p{M}"), "").lowercase()
  val start = fold(word)
  val (begins, rest) = items.partition { fold(name(it)).startsWith(start) }
  return begins + rest
}

/** Whether every word is in the text, accents and case set aside. */
fun holdsAll(text: String, words: List<String>): Boolean {
  fun fold(t: String) = Normalizer.normalize(t, Normalizer.Form.NFD).replace(Regex("\\p{M}"), "").lowercase()
  val folded = fold(text)
  return words.all { folded.contains(fold(it)) }
}

/** The communities and groups once read, so coming back finds them at once and reads again behind. */
@Composable
fun rememberCommunities(reads: CommunityReads, tries: Int): Load<List<Community>> =
  produceState(reads.communities?.let { Load.Ready(it) } ?: Load.Waiting, tries) {
    val fresh = Load.of { reads.published() }
    if (fresh is Load.Ready || value !is Load.Ready) value = fresh
  }.value

@Composable
fun rememberGroups(reads: CommunityReads): List<OnlineCommunity> =
  produceState(reads.online.orEmpty()) { runCatching { reads.groups() }.getOrNull()?.let { value = it } }.value

/**
 * Communities, as the iOS app's `CommunitiesHome` and the site's page: Physical or Online as a
 * segmented choice; under Physical each region folds under its title, every one open at first, and
 * within a country's own area a shelf of cards a country, those within a drive first; a region of
 * many countries is one shelf whose cards say their country. A long row ends on See all, which
 * opens every community as one list on that region. Words typed find places, then groups. The
 * footnote closes it.
 */
@Composable
fun CommunitiesHome(reads: CommunityReads, onBack: () -> Unit, onOpen: (String) -> Unit, onGroup: (String) -> Unit, onVerse: (VerseKey) -> Unit) {
  var tries by remember { mutableIntStateOf(0) }
  val load = rememberCommunities(reads, tries)
  val online = rememberGroups(reads)
  val ref by reads.reference.collectAsState()
  val point = keptPoint()
  val own = ownCommunity()
  var kind by rememberSaveable { mutableStateOf(Gathering.Physical) }
  var turned by rememberSaveable { mutableStateOf(setOf<String>()) }
  var query by rememberSaveable { mutableStateOf("") }
  var directory by remember { mutableStateOf<String?>(null) }
  var listing by remember { mutableStateOf(false) }
  val list = rememberLazyListState()
  val folded by remember { derivedStateOf { list.firstVisibleItemIndex > 0 } }
  val title = stringResource(R.string.communities)
  val elsewhere = stringResource(R.string.elsewhere)
  val focus = LocalFocusManager.current
  RoomScaffold(
    bar = {
      StackBar(
        onBack,
        title = { if (folded) RoleText(title, WSTokens.Role.label, maxLines = 1) },
        actions = {
          BarGlyph(R.drawable.list_glyph, stringResource(R.string.cm_all), enabled = load is Load.Ready) {
            directory = null
            listing = true
          }
        },
      )
    },
  ) { bars ->
    LoadView(load, retry = { tries++ }, Modifier.fillMaxSize().padding(bars)) { all ->
      val groups = regions(all, ref, elsewhere, own, point)
      val words = query.split(Regex("\\s+")).filter { it.isNotEmpty() }
      val near = point?.let { Community.near(all, it) }.orEmpty()
      val nearIds = near.map { it.id }.toSet()
      LazyColumn(Modifier.fillMaxSize(), state = list, contentPadding = bars) {
        item(key = "title") {
          RoleText(title, WSTokens.Role.title, Modifier.padding(horizontal = WSTokens.Space.pageMargin).semantics { heading() })
        }
        item(key = "field") {
          SearchField(query, { query = it }, stringResource(R.string.cm_search_prompt), onSubmit = { focus.clearFocus() }, Modifier.padding(horizontal = WSTokens.Space.pageMargin, vertical = WSTokens.Space.sm))
        }
        if (words.isNotEmpty()) {
          val first = words.first()
          val places = leading(groups.flatMap { (area, items) -> items.filter { it.matches(words, area) } }, { it.city }, first)
          val rooms =
            leading(
              online.filter { g ->
                val city = g.communityId?.let { id -> all.firstOrNull { it.id == id }?.city }.orEmpty()
                holdsAll(listOf(g.name, g.platformName, city).joinToString(" "), words)
              },
              { it.name },
              first,
            )
          if (places.isEmpty() && rooms.isEmpty()) {
            item(key = "none") { EmptyState(stringResource(R.string.cm_no_match), Modifier.padding(horizontal = WSTokens.Space.pageMargin, vertical = WSTokens.Space.sm)) }
          }
          if (places.isNotEmpty()) {
            item(key = "places") { ListHeading(title) }
            items(places, key = { "p" + it.id }) { c ->
              CommunityRow(c.flag, c.city, listOf(c.place, c.meets.orEmpty()), c.id in nearIds) { onOpen(c.id) }
            }
          }
          if (rooms.isNotEmpty()) {
            item(key = "rooms") { ListHeading(stringResource(R.string.cm_online)) }
            items(rooms, key = { "g" + it.id }) { g -> OnlineRow(g, cityOf(g, all)) { onGroup(g.id) } }
          }
        } else {
          if (online.isNotEmpty()) {
            item(key = "kind") {
              Segmented(
                listOf(Gathering.Physical to stringResource(R.string.cm_physical), Gathering.Online to stringResource(R.string.cm_online)),
                kind,
                { kind = it },
                Modifier.padding(horizontal = WSTokens.Space.pageMargin, vertical = WSTokens.Space.xs),
              )
            }
          }
          if (kind == Gathering.Online && online.isNotEmpty()) {
            items(online, key = { "o" + it.id }) { g -> OnlineRow(g, cityOf(g, all)) { onGroup(g.id) } }
          } else {
            for ((region, items) in groups) {
              val open = region !in turned
              item(key = "r$region") {
                Column(Modifier.padding(top = WSTokens.Space.md, bottom = WSTokens.Space.xs)) {
                  RegionHeader(region, open, count = Community.listed(items, ref.vicinities).size, summary = regionSummary(items, ref) { directory = Community.areaId(items, ref.areas); listing = true }) { turned = if (open) turned + region else turned - region }
                }
              }
              item(key = "s$region") {
                AnimatedVisibility(open, enter = fadeIn(), exit = fadeOut()) {
                  RegionShelves(items, ref, near, nearIds, own, { directory = it; listing = true }, onOpen)
                }
              }
            }
          }
        }
        item(key = "notice") {
          Column(Modifier.padding(horizontal = WSTokens.Space.pageMargin, vertical = WSTokens.Space.md)) {
            CommunitiesNotice(NoticeScope.Directory, onVerse = onVerse)
          }
        }
      }
      if (listing) {
        CommunitySearch(all, ref, directory, own, point, onClose = { listing = false }) {
          listing = false
          onOpen(it)
        }
      }
    }
  }
}

/**
 * One region's places: within a country's own area a shelf of cards a country, named over its shelf
 * only where the region holds another; a region of many one shelf, each card saying its country.
 * Those within a drive lead. A long row ends on See all.
 */
@Composable
private fun RegionShelves(
  items: List<Community>,
  ref: CommunityReads.Reference,
  near: List<Community>,
  nearIds: Set<String>,
  own: String?,
  seeAll: (String) -> Unit,
  onOpen: (String) -> Unit,
) {
  val close = near.filter { c -> items.any { it.id == c.id } }
  val ordered = close + items.filter { it.id !in nearIds }
  val countries = ordered.map { it.country }.distinct()
  val ownArea = Community.isCountryArea(items, ref.areas)
  val grouped = countries.map { country -> ordered.filter { it.country == country } }
  val shelves = if (ownArea) grouped.map { (it.firstOrNull()?.countryName ?: "") to it } else listOf("" to grouped.flatten())
  Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.md)) {
    for ((name, row) in shelves) {
      Column(Modifier.padding(bottom = WSTokens.Space.xs), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
        if (ownArea && shelves.size > 1) RoleText(name, WSTokens.Role.label, Modifier.padding(horizontal = WSTokens.Space.pageMargin), tone = WSTokens.Color.ink2)
        PlaceShelf(row, ref, nearIds, own, named = !ownArea, onOpen)
        if (Community.listed(row, ref.vicinities).size > Community.LONG) SeeAll { seeAll(Community.areaId(row, ref.areas)) }
      }
    }
  }
}

@Composable
private fun ListHeading(title: String) {
  RoleText(title, WSTokens.Role.label, Modifier.padding(horizontal = WSTokens.Space.pageMargin).padding(top = WSTokens.Space.md, bottom = WSTokens.Space.xs).semantics { heading() })
}

/** The city of the community a group is based in, where it is one. */
fun cityOf(group: OnlineCommunity, all: List<Community>): String? = group.communityId?.let { id -> all.firstOrNull { it.id == id }?.city }

/**
 * Every community as one list by region, as the iOS app's `CommunitySearch`: All and each region as
 * chips, opened on the one asked for (`focus`, an area's id, "" for Elsewhere), a field to narrow
 * them, a region's flag over its rows, and each row its picture, its city, where it is, and the
 * seal for the reader's own or Nearby.
 */
@Composable
fun CommunitySearch(
  all: List<Community>,
  ref: CommunityReads.Reference,
  focus: String?,
  own: String?,
  point: Pair<Double, Double>?,
  onClose: () -> Unit,
  pick: (String) -> Unit,
) {
  var query by rememberSaveable { mutableStateOf("") }
  var chosen by rememberSaveable { mutableStateOf(focus) }
  // The regions folded under their heading's chevron, by area id; every region starts open.
  var turned by rememberSaveable { mutableStateOf(setOf<String>()) }
  val elsewhere = stringResource(R.string.elsewhere)
  val keys = remember { FocusRequester() }
  val regions = remember(all, ref, own, point) { regions(all, ref, elsewhere, own, point).map { (title, items) -> Triple(Community.areaId(items, ref.areas), title, items) } }
  val words = query.split(Regex("\\s+")).filter { it.isNotEmpty() }
  val shown =
    regions.mapNotNull { (id, title, items) ->
      if (chosen != null && chosen != id) return@mapNotNull null
      val kept = if (words.isEmpty()) items else items.filter { it.matches(words, title) }
      if (kept.isEmpty()) null else Triple(id, title, kept)
    }
  val near = point?.let { p -> Community.near(all, p).map { it.id }.toSet() }.orEmpty()
  Sheet(onDismiss = onClose, detents = Detents.Large) {
    SheetBar(stringResource(R.string.communities), leading = { BarGlyph(R.drawable.close, stringResource(R.string.close), onClick = onClose) })
    SearchField(query, { query = it }, stringResource(R.string.community_prompt), onSubmit = {}, Modifier.padding(horizontal = WSTokens.Space.pageMargin, vertical = WSTokens.Space.sm), keys)
    if (regions.size > 1) {
      Row(
        Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(horizontal = WSTokens.Space.pageMargin, vertical = WSTokens.Space.xs),
        horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs),
      ) {
        Chip(stringResource(R.string.cm_all_short), chosen == null, { chosen = null })
        for ((id, title, _) in regions) Chip(title, chosen == id, { chosen = id })
      }
    }
    if (query.isNotEmpty() && shown.isEmpty()) {
      EmptyState(stringResource(R.string.cm_nothing_found, query), Modifier.padding(WSTokens.Space.lg))
    }
    LazyColumn(Modifier.fillMaxWidth(), contentPadding = androidx.compose.foundation.layout.PaddingValues(bottom = WSTokens.Space.xl)) {
      for ((id, title, items) in shown) {
        val named = !Community.isCountryArea(items, ref.areas)
        val open = id !in turned
        item(key = "h$id$title") {
          Column(Modifier.padding(top = WSTokens.Space.lg, bottom = WSTokens.Space.xs)) {
            RegionHeader(
              title,
              open,
              WSTokens.Role.heading,
              leading = Community.flagCountry(items, ref.areas)?.let { code -> { FlagImage(Community.flag(code), WSTokens.Icon.lg) } },
              count = Community.listed(items, ref.vicinities).size,
            ) { turned = if (open) turned + id else turned - id }
          }
        }
        if (open) items(Community.listed(items, ref.vicinities), key = { "l$id" + it.id }) { listed ->
          when (listed) {
            is Community.Listed.One -> {
              val c = listed.community
              SearchLine(c.picture, c.city, if (named) c.countryName else c.state, c.id in near, c.id == own) { pick(c.id) }
            }
            is Community.Listed.Several -> {
              val m = listed.members
              SearchLine(
                listed.vicinity.picture ?: m.firstNotNullOfOrNull { it.picture },
                listed.vicinity.title,
                Community.vicinityWhere(m),
                m.any { it.id in near },
                m.any { it.id == own },
              ) { pick(if (m.size == 1) m[0].id else listed.vicinity.id) }
            }
          }
        }
      }
    }
  }
}

@Composable
private fun SearchLine(picture: String?, title: String, place: String, near: Boolean, yours: Boolean, open: () -> Unit) {
  Row(
    Modifier.fillMaxWidth().rowPress(onClick = open).padding(horizontal = WSTokens.Space.pageMargin, vertical = WSTokens.Space.xs),
    horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
    verticalAlignment = Alignment.CenterVertically,
  ) {
    CommunityThumb(picture)
    Column(Modifier.weight(1f)) {
      RoleText(title, WSTokens.Role.label)
      if (place.isNotEmpty()) RoleText(place, WSTokens.Role.subhead, tone = WSTokens.Color.ink3)
    }
    if (yours) Seal(WSTokens.Icon.md) else if (near) NearYouPill()
    Chevron()
  }
}

/**
 * Communities on Explore, as the iOS app's `.world` section: its heading leading to every
 * community, a line beneath, Physical or Online with the search at the row's end; under Physical
 * the reader's own area open with its cards and every other folded under its name, each with See
 * all where long, and the way the list grows beneath the last.
 */
@Composable
fun CommunitiesSection(reads: CommunityReads, all: List<Community>, onAll: () -> Unit, onOpen: (String) -> Unit, onGroup: (String) -> Unit, header: @Composable () -> Unit) {
  val online = rememberGroups(reads)
  val ref by reads.reference.collectAsState()
  val point = keptPoint()
  val own = ownCommunity()
  var kind by rememberSaveable { mutableStateOf(Gathering.Physical) }
  var turned by rememberSaveable { mutableStateOf(setOf<String>()) }
  var listing by remember { mutableStateOf(false) }
  var directory by remember { mutableStateOf<String?>(null) }
  val elsewhere = stringResource(R.string.elsewhere)
  val areas = regions(all, ref, elsewhere, own, point)
  val home = homeArea(areas, ref, own) ?: areas.firstOrNull()?.let { Community.areaId(it.second, ref.areas) }
  val near = point?.let { p -> Community.near(all, p).map { it.id }.toSet() }.orEmpty()
  Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.md)) {
    header()
    Row(Modifier.fillMaxWidth().padding(horizontal = WSTokens.Space.pageMargin), verticalAlignment = Alignment.CenterVertically) {
      if (online.isNotEmpty()) {
        Segmented(listOf(Gathering.Physical to stringResource(R.string.cm_physical), Gathering.Online to stringResource(R.string.cm_online)), kind, { kind = it })
      }
      Spacer(Modifier.weight(1f))
      GlassAction(null, R.drawable.search, { directory = null; listing = true }, description = stringResource(R.string.cm_search))
    }
    if (kind == Gathering.Online && online.isNotEmpty()) {
      Column(Modifier.padding(top = WSTokens.Space.xs)) {
        for (g in online) OnlineRow(g, null) { onGroup(g.id) }
      }
    } else {
      Column(Modifier.padding(top = WSTokens.Space.xs), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.lg)) {
        for ((title, items) in areas) {
          val id = Community.areaId(items, ref.areas)
          val starts = home == id
          val open = if (id in turned) !starts else starts
          val named = !Community.isCountryArea(items, ref.areas)
          // The gap under the title goes with the cards, so a folded region keeps none.
          Column {
            RegionHeader(title, open, WSTokens.Role.heading, count = Community.listed(items, ref.vicinities).size) { turned = if (id in turned) turned - id else turned + id }
            AnimatedVisibility(open, enter = fadeIn(), exit = fadeOut()) {
              Column(Modifier.padding(top = WSTokens.Space.md), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.md)) {
                PlaceShelf(items, ref, near, own, named, onOpen)
                if (Community.listed(items, ref.vicinities).size > Community.LONG) {
                  SeeAll {
                    directory = id
                    listing = true
                  }
                }
              }
            }
          }
        }
        Growing(onAll)
      }
    }
  }
  if (listing) {
    CommunitySearch(all, ref, directory, own, point, onClose = { listing = false }) {
      listing = false
      onOpen(it)
    }
  }
}

/**
 * The area the reader's row opens on: the one holding their own community, else the one whose
 * countries hold the phone's, else the one holding a community in the phone's country.
 */
private fun homeArea(areas: List<Pair<String, List<Community>>>, ref: CommunityReads.Reference, own: String?): String? {
  if (own != null) areas.firstOrNull { (_, items) -> items.any { it.id == own } }?.let { return Community.areaId(it.second, ref.areas) }
  val region = phoneCountry()?.uppercase() ?: return null
  val held = areas.map { Community.areaId(it.second, ref.areas) }.toSet()
  ref.areas.firstOrNull { region in it.countries.orEmpty() && it.id in held }?.let { return it.id }
  return areas.firstOrNull { (_, items) -> items.any { it.country.uppercase() == region } }?.let { Community.areaId(it.second, ref.areas) }
}

/** The way the list grows, under the last region, as the site's home closes it. */
@Composable
private fun Growing(onAll: () -> Unit) {
  val grows = stringResource(R.string.cm_growing)
  val write = stringResource(R.string.cm_notice_write)
  val add = stringResource(R.string.cm_growing_add)
  val full = stringResource(R.string.cm_full_list)
  val style = linkStyle()
  val words =
    buildAnnotatedString {
      append(grows)
      withLink(LinkAnnotation.Url("mailto:${AppConfig.contactEmail}", style)) { append(write) }
      append(add)
      withLink(LinkAnnotation.Clickable("all", style) { onAll() }) { append(full) }
    }
  RoleText(words, WSTokens.Role.caption, Modifier.padding(horizontal = WSTokens.Space.pageMargin), tone = WSTokens.Color.ink2)
}
