package org.wikisubmission.android.features.communities

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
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
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withLink
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import java.text.Normalizer
import java.util.Locale
import org.wikisubmission.android.R
import org.wikisubmission.android.app.TileLayout
import org.wikisubmission.android.app.TileLayouts
import org.wikisubmission.android.backend.AppConfig
import org.wikisubmission.android.backend.Load
import org.wikisubmission.android.design.BarGlyph
import org.wikisubmission.android.design.BarSearchField
import org.wikisubmission.android.design.BarSearchGlyph
import org.wikisubmission.android.design.CardShelf
import org.wikisubmission.android.design.Chip
import org.wikisubmission.android.design.Detents
import org.wikisubmission.android.design.EmptyState
import org.wikisubmission.android.design.LoadView
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.RoomScaffold
import org.wikisubmission.android.design.SearchField
import org.wikisubmission.android.design.Segmented
import org.wikisubmission.android.design.Sheet
import org.wikisubmission.android.design.SheetBar
import org.wikisubmission.android.design.StackBar
import org.wikisubmission.android.design.rememberBarSearch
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

/**
 * A region in one plain sentence: its first communities by their own names, never a vicinity's.
 * "Los Angeles, Irvine, San Jose, Tucson, Phoenix and 6 more" under United States. In a region of
 * many countries each is followed by its country in brackets: "Pristina (Kosovo) and Stockholm
 * (Sweden)" under Europe. Five communities at most are named, then how many more there are, a
 * link that opens the region's full list (`onMore`). Null for a region with no
 * place. The site says it in the same words (`areaSummary`).
 */
@Composable
fun regionSummary(items: List<Community>, ref: CommunityReads.Reference, onMore: () -> Unit): AnnotatedString? {
  // A country's own region is titled with it, so only a region of many says each one's country.
  val own = Community.isCountryArea(items, ref.areas)
  val places =
    items.filter { it.city.isNotEmpty() }
      .map { if (own || it.countryName.isEmpty()) it.city else stringResource(R.string.cm_sum_placed, it.city, it.countryName) }
      .distinct()
  if (places.isEmpty()) return null
  val more = places.size - 5
  val before =
    when {
      more > 0 -> stringResource(R.string.cm_sum_and, places.take(5).joinToString(", "))
      places.size < 2 -> places.first()
      else -> stringResource(R.string.list_and, places.dropLast(1).joinToString(", "), places.last())
    }
  val rest = if (more > 0) stringResource(R.string.cm_sum_more, more) else ""
  val style = linkStyle()
  return buildAnnotatedString {
    append(before)
    if (more > 0) withLink(LinkAnnotation.Clickable("more", style) { onMore() }) { append(rest) }
  }
}

/**
 * A region's name with the chevron at its row's end that folds it away and opens it again, as the
 * site's area titles stand; `leading` before the name where it has one, the region's flag.
 * `summary`, the region in one plain sentence (`regionSummary`), stands close beneath the name
 * and stays while the region is folded.
 */
@Composable
fun RegionHeader(
  title: String,
  open: Boolean,
  role: org.wikisubmission.tokens.TextRole = WSTokens.Role.title,
  leading: (@Composable () -> Unit)? = null,
  summary: AnnotatedString? = null,
  toggle: () -> Unit,
) {
  val state = stringResource(if (open) R.string.expanded else R.string.collapsed)
  val spoken = if (summary.isNullOrEmpty()) title else "$title, ${summary.text}"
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
      RoleText(title, role)
      if (!summary.isNullOrEmpty()) RoleText(summary, WSTokens.Role.body, tone = WSTokens.Color.ink2, weight = FontWeight.Light)
    }
    Icon(painterResource(R.drawable.chevron_down), null, Modifier.size(WSTokens.Icon.md).rotate(if (open) 0f else -90f), tint = WSTokens.Color.accent.color)
  }
}

/**
 * A region's name as a heading that leads on, as the iOS app's on its Communities page: the forward
 * chevron after its words in the second ink, the whole a press that opens the region; `summary`
 * close beneath.
 */
@Composable
fun RegionLink(title: String, summary: AnnotatedString? = null, open: () -> Unit) {
  val spoken = if (summary.isNullOrEmpty()) title else "$title, ${summary.text}"
  Column(
    Modifier.fillMaxWidth().rowPress(onClick = open).padding(horizontal = WSTokens.Space.pageMargin).clearAndSetSemantics {
      heading()
      contentDescription = spoken
      onClick { open(); true }
    },
  ) {
    Row(horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs), verticalAlignment = Alignment.CenterVertically) {
      RoleText(title, WSTokens.Role.title, Modifier.weight(1f, fill = false))
      Icon(painterResource(R.drawable.chevron_forward), null, Modifier.size(WSTokens.Icon.md), tint = WSTokens.Color.ink2.color)
    }
    if (!summary.isNullOrEmpty()) RoleText(summary, WSTokens.Role.body, tone = WSTokens.Color.ink2, weight = FontWeight.Light)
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
 * many countries is one shelf whose cards say their country. The link in a region's sentence
 * opens every community as one list on that region. Words typed find places, then groups. The
 * footnote closes it.
 */
@Composable
fun CommunitiesHome(reads: CommunityReads, layouts: TileLayouts, onBack: () -> Unit, onOpen: (String) -> Unit, onGroup: (String) -> Unit, onVerse: (VerseKey) -> Unit) {
  var tries by remember { mutableIntStateOf(0) }
  val load = rememberCommunities(reads, tries)
  val online = rememberGroups(reads)
  val ref by reads.reference.collectAsState()
  val point = keptPoint()
  val own = ownCommunity()
  var kind by rememberSaveable { mutableStateOf(Gathering.Physical) }
  var directory by remember { mutableStateOf<String?>(null) }
  var listing by remember { mutableStateOf(false) }
  val layout by layouts.layout.collectAsStateWithLifecycle()
  val list = rememberLazyListState()
  val search = rememberBarSearch { list.requestScrollToItem(0) }
  val folded by remember { derivedStateOf { list.firstVisibleItemIndex > 0 } }
  val title = stringResource(R.string.communities)
  val elsewhere = stringResource(R.string.elsewhere)
  RoomScaffold(
    bar = {
      StackBar(
        onBack,
        title = { if (folded) RoleText(title, WSTokens.Role.label, maxLines = 1) },
        // The places as cards or as rows, as the site's Communities bar and the iOS app's toolbar
        // offer them.
        views = {
          Segmented(
            listOf(TileLayout.Grid to stringResource(R.string.grid), TileLayout.List to stringResource(R.string.list)),
            layout,
            layouts::set,
            glyph = { if (it == TileLayout.Grid) R.drawable.grid_glyph else R.drawable.list_glyph },
          )
        },
        actions = if (search.open) null else ({ BarSearchGlyph(search, stringResource(R.string.cm_search)) }),
        below = if (!search.open) null else ({ BarSearchField(search, stringResource(R.string.cm_search_prompt)) }),
      )
    },
  ) { bars ->
    LoadView(load, retry = { tries++ }, Modifier.fillMaxSize().padding(bars)) { all ->
      val groups = regions(all, ref, elsewhere, own, point)
      val words = search.words
      val near = point?.let { Community.near(all, it) }.orEmpty()
      val nearIds = near.map { it.id }.toSet()
      LazyColumn(Modifier.fillMaxSize(), state = list, contentPadding = bars) {
        item(key = "title") {
          RoleText(title, WSTokens.Role.title, Modifier.padding(horizontal = WSTokens.Space.pageMargin).semantics { heading() })
        }
        if (words.isNotEmpty()) {
          val first = words.first()
          val places = leading(groups.flatMap { (area, items) -> items.filter { c -> c.matches(words, area, ref.vicinities.firstOrNull { it.id == c.vicinity }?.title.orEmpty()) } }, { it.city }, first)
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
              // Nothing folds on this page: a region's title opens the region, its full list.
              val show = { directory = Community.areaId(items, ref.areas); listing = true }
              item(key = "r$region") {
                Column(Modifier.padding(top = WSTokens.Space.md, bottom = WSTokens.Space.xs)) {
                  RegionLink(region, summary = regionSummary(items, ref, show), open = show)
                }
              }
              item(key = "s$region") {
                RegionShelves(items, ref, near, nearIds, own, rows = layout == TileLayout.List, onOpen)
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
 * Those within a drive lead. The way to every place in the region is the link in its sentence. As
 * rows (`rows`), each shelf is its places' rows under the same name, as the sheet of every community
 * sets them.
 */
@Composable
private fun RegionShelves(
  items: List<Community>,
  ref: CommunityReads.Reference,
  near: List<Community>,
  nearIds: Set<String>,
  own: String?,
  rows: Boolean,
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
        if (rows) {
          Column {
            for (listed in Community.listed(row, ref.vicinities)) PlaceLine(listed, nearIds, own, named = !ownArea, onOpen)
          }
        } else {
          PlaceShelf(row, ref, nearIds, own, named = !ownArea, onOpen)
        }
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
      val kept = if (words.isEmpty()) items else items.filter { c -> c.matches(words, title, ref.vicinities.firstOrNull { it.id == c.vicinity }?.title.orEmpty()) }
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
            ) { turned = if (open) turned + id else turned - id }
          }
        }
        if (open) items(Community.listed(items, ref.vicinities), key = { "l$id" + it.id }) { listed -> PlaceLine(listed, near, own, named, pick) }
      }
    }
  }
}

/**
 * A place as a row, in the sheet of every community and on Communities as rows: its picture, its
 * city or its vicinity's name with where it is beneath, and the seal for the reader's own or Nearby.
 * `named`, in a region of many countries, says its country where it would say its state. A vicinity
 * of one place opens that place itself.
 */
@Composable
private fun PlaceLine(listed: Community.Listed, near: Set<String>, own: String?, named: Boolean, open: (String) -> Unit) {
  when (listed) {
    is Community.Listed.One -> {
      val c = listed.community
      PlaceLine(c.picture, c.city, if (named) c.countryName else c.state, c.id in near, c.id == own) { open(c.id) }
    }
    is Community.Listed.Several -> {
      val m = listed.members
      PlaceLine(
        listed.vicinity.picture ?: m.firstNotNullOfOrNull { it.picture },
        listed.vicinity.title,
        Community.vicinityWhere(m),
        m.any { it.id in near },
        m.any { it.id == own },
      ) { open(if (m.size == 1) m[0].id else listed.vicinity.id) }
    }
  }
}

@Composable
private fun PlaceLine(picture: String?, title: String, place: String, near: Boolean, yours: Boolean, open: () -> Unit) {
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

/** The heading opens the directory and its search. Each region links to its own list. */
@Composable
fun CommunitiesSection(reads: CommunityReads, all: List<Community>, onAll: () -> Unit, onOpen: (String) -> Unit, onGroup: (String) -> Unit, header: @Composable () -> Unit) {
  val online = rememberGroups(reads)
  val ref by reads.reference.collectAsState()
  val point = keptPoint()
  val own = ownCommunity()
  var kind by rememberSaveable { mutableStateOf(Gathering.Physical) }
  // The regions opened or folded by hand, each as it was left, so one opened stays open when a
  // city chosen after makes it the region that starts open.
  var turned by rememberSaveable { mutableStateOf(mapOf<String, Boolean>()) }
  var listing by remember { mutableStateOf(false) }
  var directory by remember { mutableStateOf<String?>(null) }
  val elsewhere = stringResource(R.string.elsewhere)
  val areas = regions(all, ref, elsewhere, own, point)
  val home = Community.homeArea(areas, ref.areas, own, phoneCountry(), point) ?: areas.firstOrNull()?.let { Community.areaId(it.second, ref.areas) }
  val near = point?.let { p -> Community.near(all, p).map { it.id }.toSet() }.orEmpty()
  Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.md)) {
    header()
    if (online.isNotEmpty()) {
      Row(Modifier.padding(horizontal = WSTokens.Space.pageMargin)) {
        Segmented(listOf(Gathering.Physical to stringResource(R.string.cm_physical), Gathering.Online to stringResource(R.string.cm_online)), kind, { kind = it })
      }
    }
    if (kind == Gathering.Online && online.isNotEmpty()) {
      Column(Modifier.padding(top = WSTokens.Space.xs)) {
        for (g in online) OnlineRow(g, null) { onGroup(g.id) }
      }
    } else {
      Column(Modifier.padding(top = WSTokens.Space.xs), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.lg)) {
        for ((title, items) in areas) {
          val id = Community.areaId(items, ref.areas)
          val open = turned[id] ?: (home == id)
          val named = !Community.isCountryArea(items, ref.areas)
          // The gap under the title goes with the cards, so a folded region keeps none.
          Column {
            RegionHeader(title, open, WSTokens.Role.heading, summary = regionSummary(items, ref) { directory = id; listing = true }) { turned = turned + (id to !open) }
            AnimatedVisibility(open, enter = fadeIn(), exit = fadeOut()) {
              Column(Modifier.padding(top = WSTokens.Space.md), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.md)) {
                PlaceShelf(items, ref, near, own, named, onOpen)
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

/** The way the list grows, under the last region, as the site's home closes it. */
@Composable
private fun Growing(onAll: () -> Unit) {
  val read = stringResource(R.string.cm_read)
  val standard = stringResource(R.string.cm_notice_standard)
  val write = stringResource(R.string.cm_notice_write)
  val add = stringResource(R.string.cm_growing_add)
  val full = stringResource(R.string.cm_full_list)
  val style = linkStyle()
  Column(Modifier.fillMaxWidth().padding(horizontal = WSTokens.Space.pageMargin), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
    Box(Modifier.fillMaxWidth().height(WSTokens.hairline).background(WSTokens.Color.hairline1.color))
    RoleText(stringResource(R.string.cm_growing), WSTokens.Role.caption, tone = WSTokens.Color.ink2)
    val listing = buildAnnotatedString {
      append(read)
      withLink(LinkAnnotation.Url(AppConfig.siteUrl.trimEnd('/') + "/listing-standard", style)) { append(standard) }
      append(". ")
      withLink(LinkAnnotation.Url("mailto:${AppConfig.contactEmail}", style)) { append(write) }
      append(add)
    }
    RoleText(listing, WSTokens.Role.caption, tone = WSTokens.Color.ink2)
    val directory = buildAnnotatedString {
      append("± ")
      withLink(LinkAnnotation.Clickable("all", style) { onAll() }) { append(full) }
    }
    RoleText(directory, WSTokens.Role.caption, tone = WSTokens.Color.ink2)
  }
}
