package org.wikisubmission.android.features.assistant

import androidx.compose.ui.text.input.TextFieldValue
import androidx.compose.ui.text.TextRange
import android.content.ClipData
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.view.HapticFeedbackConstants
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.add
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.ime
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.union
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.platform.ClipEntry
import androidx.compose.ui.platform.LocalClipboard
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextAlign
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import java.time.ZoneId
import java.time.ZonedDateTime
import java.time.format.DateTimeFormatter
import java.util.Locale
import java.util.UUID
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import org.wikisubmission.android.R
import org.wikisubmission.android.app.Route
import org.wikisubmission.android.app.WikiSubmissionApp
import org.wikisubmission.android.backend.AppConfig
import org.wikisubmission.android.design.Backdrop
import org.wikisubmission.android.design.BarGlyph
import org.wikisubmission.android.design.Bricks
import org.wikisubmission.android.design.Drawing
import org.wikisubmission.android.design.GlassAction
import org.wikisubmission.android.design.LocalFrame
import org.wikisubmission.android.design.MenuChoice
import org.wikisubmission.android.design.MenuWidth
import org.wikisubmission.android.design.MenuDisclosure
import org.wikisubmission.android.design.MenuRow
import org.wikisubmission.android.design.MenuSection
import org.wikisubmission.android.design.PopoverWidth
import org.wikisubmission.android.design.Popover
import org.wikisubmission.android.design.PrimaryAction
import org.wikisubmission.android.design.RoleText
import org.wikisubmission.android.design.StackBar
import org.wikisubmission.android.design.floatingGlass
import org.wikisubmission.android.design.glassSurface
import org.wikisubmission.android.design.motionReduced
import org.wikisubmission.android.features.account.LocalAccount
import org.wikisubmission.android.features.quran.Citations
import org.wikisubmission.android.features.quran.VerseKey
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color
import org.wikisubmission.tokens.style

/**
 * SubmissionAI's chat, as the iOS app's `AssistantHome`: before anything is said, the sparkle and
 * "Ask anything." on the backdrop with the day's questions above the field, a question pressed
 * filling the field for the reader to send or change; then the conversation, each question in a
 * bubble of glass at the trailing side and its answer as text, its sources beneath it, and what to
 * ask next. The conversation is held apart from the screen (`Chats`), so an answer on its way
 * goes on when the chat is left. `draft` stands in the field as it opens, never sent for them.
 */
@Composable
fun ChatScreen(
  draft: String?,
  conversation: UUID? = null,
  scope: String? = null,
  typing: Boolean = false,
  work: WorkScope? = null,
  verse: VerseKey? = null,
  sura: Int? = null,
  opening: AssistantClient.Opening? = null,
  onBack: () -> Unit,
  onVerse: (VerseKey) -> Unit,
  onRoute: (Route) -> Unit,
) {
  val context = LocalContext.current
  val app = context.applicationContext as WikiSubmissionApp
  val stoppedWords = stringResource(R.string.chat_stopped)
  // A way in with a subject of its own (a question, a verse, a sura or a work) starts a new chat.
  val plain = draft == null && work == null && verse == null && sura == null && opening == null
  val id = rememberSaveable { if (conversation != null) app.chats.resuming(conversation) else app.chats.opening(plain) }
  val chat = remember(id) { app.chats.session(id, stoppedWords) }
  // The way in's scope and subject, taken once: one let go or a scope chosen in More stays as it
  // was left when the screen is made again, and a conversation carried on keeps its own.
  var tookRoute by rememberSaveable { mutableStateOf(false) }
  // A search's overview stands as the first answer at once, the field ready for the follow-up.
  if (!tookRoute && opening != null && chat.messages.isEmpty()) {
    if (scope != null) chat.chosenScope = scope
    chat.openOn(opening, signedIn = app.account.user.value != null)
  }
  if (!tookRoute) {
    tookRoute = true
    if (chat.messages.isEmpty()) {
      if (scope != null) chat.chosenScope = scope
      if (work != null) chat.aboutWork = work
      if (verse != null) chat.aboutVerse = verse
      if (sura != null) chat.aboutSura = sura
    }
  }
  // Drawn as the field, the way in opens with the field focused, once.
  var focusedOnce by rememberSaveable { mutableStateOf(!typing) }
  val consent = app.aiConsent
  val user by LocalAccount.current.user.collectAsStateWithLifecycle()
  val signedIn = user != null
  var deepChosen by remember { mutableStateOf(app.chats.preferences.deep) }
  val asksDeep = signedIn && deepChosen
  var field by rememberSaveable { mutableStateOf(draft.orEmpty()) }
  var focused by remember { mutableStateOf(false) }
  var consenting by rememberSaveable { mutableStateOf(false) }
  val focus = LocalFocusManager.current
  val frame = LocalFrame.current
  val view = LocalView.current
  val questions by app.chatQuestions.questions.collectAsStateWithLifecycle()
  val openings = remember(questions) { questions.shuffled() }
  val list = rememberLazyListState()
  val messages = chat.messages

  val failedWords = stringResource(R.string.chat_could_not_open)
  val allowance by app.allowance.allowance.collectAsStateWithLifecycle()
  val scopes by app.scopes.all.collectAsStateWithLifecycle()
  var showsUsage by rememberSaveable { mutableStateOf(false) }
  var sharingChat by rememberSaveable { mutableStateOf(false) }
  var deleting by rememberSaveable { mutableStateOf(false) }
  var deleteFailed by remember { mutableStateOf(false) }
  var more by remember { mutableStateOf(false) }
  val coroutines = rememberCoroutineScope()

  LaunchedEffect(Unit) { app.chatQuestions.load() }
  LaunchedEffect(Unit) { app.scopes.load() }
  // A kept conversation opened from Chats, read in once unless the chat already holds it.
  LaunchedEffect(conversation, signedIn) {
    if (conversation != null && signedIn && chat.conversation != conversation && !chat.opening) chat.load(conversation, app.conversations, failedWords)
  }
  // The day's allowance, for the bar's gauge; read again once each answer ends, since the service
  // spends it while answering.
  LaunchedEffect(signedIn, messages.size, chat.answering) { if (!chat.answering) app.allowance.load(signedIn) }
  // Felt as the question goes, and again as the answer is written or fails.
  LaunchedEffect(chat) {
    chat.feels.collect {
      val constant =
        when (it) {
          ChatSession.Feel.Tap -> HapticFeedbackConstants.KEYBOARD_TAP
          ChatSession.Feel.Success -> if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) HapticFeedbackConstants.CONFIRM else HapticFeedbackConstants.LONG_PRESS
          ChatSession.Feel.Failure -> if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) HapticFeedbackConstants.REJECT else HapticFeedbackConstants.LONG_PRESS
        }
      view.performHapticFeedback(constant)
    }
  }
  // A question asked stands at the top, its answer unfolding beneath it.
  LaunchedEffect(messages.size) {
    val asked = messages.indexOfLast { it.role == ChatSession.USER }
    if (asked >= 0) list.animateScrollToItem(asked)
  }

  fun ask(question: String) {
    if (!consent.allowed) {
      focus.clearFocus()
      consenting = true
      return
    }
    focus.clearFocus()
    chat.ask(ChatSession.naming(question, chat.aboutVerse, chat.aboutSura, messages.isEmpty(), ChatSubject::verseLead, ChatSubject::suraLead), UUID.randomUUID(), asksDeep, signedIn)
  }
  val canSend = !chat.answering && field.isNotBlank()
  fun send() {
    if (!canSend) return
    val question = field.trim()
    if (consent.allowed) field = ""
    ask(question)
  }
  fun retry(message: ChatMessage, deep: Boolean = asksDeep) {
    if (!consent.allowed) {
      consenting = true
      return
    }
    chat.retry(message, deep, signedIn)
  }
  val site = AppConfig.siteUrl.trimEnd('/')
  fun openPath(path: String) {
    if (path.startsWith("http://") || path.startsWith("https://")) {
      context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(path)))
      return
    }
    Route.of(path)?.let(onRoute) ?: context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(site + path)))
  }
  // Where a source leads: a verse's sheet, a document at the block found, a Library work in the app, or a page elsewhere.
  fun openSource(source: AssistantClient.Source) {
    when (source.kind) {
      "verse" -> source.verseKey?.let(onVerse)
      "appendix" -> source.number?.let { onRoute(Route.Document(it, source.block)) }
      "introduction" -> onRoute(Route.Document(null, source.block))
      else -> source.url?.let(::openPath)
    }
  }

  val awaiting = chat.answering && messages.lastOrNull()?.let { it.role == ChatSession.ASSISTANT && it.text.isEmpty() } == true
  // Quiet behind the invitation; a little stronger from the send to the first words; fainter as
  // they come; gone once the answer is done, leaving the reader with the words.
  val glow by animateFloatAsState(
    when {
      messages.isEmpty() -> 0.55f
      awaiting -> 0.7f
      chat.answering -> 0.35f
      else -> 0f
    },
    tween(if (messages.isNotEmpty() && !chat.answering) WSTokens.Motion.Duration.trace else WSTokens.Motion.Duration.page),
    label = "glow",
  )

  Box(Modifier.fillMaxSize().background(WSTokens.Color.page.color)) {
    if (glow > 0f) {
      Backdrop(Drawing.Flourish, Modifier.fillMaxWidth().height(WSTokens.Figure.hero * (if (messages.isEmpty()) 2.2f else 1.6f)).alpha(glow))
    }
    Column(Modifier.fillMaxSize()) {
      StackBar(
        onBack = onBack,
        title = { RoleText(stringResource(R.string.submission_ai), WSTokens.Role.label, Modifier.semantics { heading() }, maxLines = 1) },
        actions = {
          if (focused) {
            BarGlyph(R.drawable.check, stringResource(R.string.done)) { focus.clearFocus() }
          } else {
            // The usage gauge in its level's tone, quiet until the day is read; New chat once
            // something is said; then More.
            val level = allowance?.takeIf { app.allowance.signedIn == signedIn }?.level
            BarGlyph(R.drawable.gauge_glyph, stringResource(R.string.usage), tint = level?.tone ?: WSTokens.Color.ink3) { showsUsage = true }
            if (messages.isNotEmpty()) {
              BarGlyph(R.drawable.edit_glyph, stringResource(R.string.new_chat)) {
                chat.clear(stoppedWords)
                field = ""
              }
            }
            Box {
              BarGlyph(R.drawable.more_horiz, stringResource(R.string.more)) { more = true }
              Popover(more, onClose = { more = false }, width = PopoverWidth, trailing = true) {
                MoreMenu(
                  signedIn = signedIn,
                  deep = asksDeep,
                  onDeep = { deepChosen = it; app.chats.preferences.deep = it },
                  empty = messages.isEmpty(),
                  scopes = scopes,
                  scope = chat.chosenScope,
                  work = chat.aboutWork,
                  onScope = {
                    chat.aboutWork = null
                    chat.chosenScope = it
                  },
                  canShare = chat.canShare(signedIn),
                  onChats = { more = false; onRoute(Route.Chats) },
                  onShare = { more = false; sharingChat = true },
                  onDelete = { more = false; deleting = true },
                  close = { more = false },
                )
              }
            }
          }
        },
      )
      Box(Modifier.weight(1f).fillMaxWidth()) {
        if (messages.isEmpty()) {
          val subject = chat.subject
          Invitation(
            subject?.openings() ?: openings,
            subject,
            asksDeep,
            signedIn,
            onDeep = { deepChosen = it; app.chats.preferences.deep = it },
            hidden = field.isNotEmpty(),
          ) { field = it }
        } else {
          CompositionLocalProviders(onVerse, ::openSource, ::openPath) {
            LazyColumn(
              Modifier.fillMaxSize(),
              state = list,
              contentPadding = androidx.compose.foundation.layout.PaddingValues(horizontal = WSTokens.Space.pageMargin, vertical = WSTokens.Space.md),
            ) {
              val firstAsked = messages.firstOrNull { it.role == ChatSession.USER }?.id
              itemsIndexed(messages, key = { _, it -> it.id }) { index, message ->
                val last = index == messages.lastIndex
                // A question as typed, and the subject it carried riding above it: one sent with its
                // subject named ahead of it carries that one, else the first carries the chat's.
                val split = if (message.role == ChatSession.USER) ChatSubject.split(message.text) else null
                val attachment = split?.first ?: chat.subject.takeIf { message.id == firstAsked }
                Box(Modifier.padding(top = if (index == 0) WSTokens.Space.xs * 0 else if (message.role == ChatSession.USER) WSTokens.Space.lg else WSTokens.Space.md)) {
                  MessageView(
                    message,
                    writing = chat.answering && last,
                    followUps = if (last && !chat.answering && message.refusal == null && !message.stopped) message.followUps else emptyList(),
                    ask = ::ask,
                    retry = { retry(message) },
                    useFast = {
                      deepChosen = false
                      app.chats.preferences.deep = false
                      retry(message, deep = false)
                    },
                    signIn = frame.openSettings,
                    openSource = ::openSource,
                    share = if (last && message.role == ChatSession.ASSISTANT && chat.canShare(signedIn)) ({ sharingChat = true }) else null,
                    asked = split?.second ?: message.text,
                    attachment = attachment,
                    openAttachment = {
                      when (it) {
                        is ChatSubject.Verse -> onVerse(it.key)
                        is ChatSubject.Sura -> onRoute(Route.Sura(it.number))
                        // The chat holds the work's id, not its address, so it opens nothing.
                        is ChatSubject.Work -> Unit
                      }
                    },
                  )
                }
              }
            }
          }
        }
      }
      Composer(
        field,
        onField = { field = it },
        prompt = if (messages.isNotEmpty()) stringResource(R.string.ask_follow_up) else chat.subject?.askAbout() ?: stringResource(R.string.ask_anything),
        focusNow = !focusedOnce,
        onFocused = { focusedOnce = true },
        attachment = chat.subject?.takeIf { messages.isEmpty() && !chat.opening }?.let { subject ->
          {
            ChatAttachment(subject, dismiss = {
              chat.aboutWork = null
              chat.aboutVerse = null
              chat.aboutSura = null
            })
          }
        },
        signedIn = signedIn,
        deep = asksDeep,
        onDeep = { deepChosen = it; app.chats.preferences.deep = it },
        answering = chat.answering,
        canSend = canSend,
        onSend = ::send,
        onStop = { chat.stop(stoppedWords) },
        onFocus = { focused = it },
        modifier = Modifier.windowInsetsPadding(WindowInsets.navigationBars.add(WindowInsets(bottom = frame.tabBarSpace)).union(WindowInsets.ime)),
      )
    }
  }
  if (consenting) AIConsentSheet(onClose = { consenting = false })
  if (showsUsage) {
    UsageSheet(
      app.allowance, signedIn,
      // The sheet lowers first, so Settings, where an account signs in, is not opened beneath it.
      signIn = {
        showsUsage = false
        frame.openSettings()
      },
      onClose = { showsUsage = false },
    )
  }
  if (sharingChat) ShareChatSheet(chatSharing(app, chat, signedIn), onClose = { sharingChat = false })
  if (deleting) {
    val kept = signedIn && chat.conversation != null
    AlertDialog(
      onDismissRequest = { deleting = false },
      title = { Text(stringResource(R.string.delete_chat_question)) },
      text = { Text(stringResource(if (kept) R.string.delete_chat_everywhere else R.string.cannot_be_undone)) },
      confirmButton = {
        TextButton(onClick = {
          deleting = false
          val id = chat.conversation
          if (!kept || id == null) {
            chat.clear(stoppedWords)
            field = ""
          } else {
            chat.stop(stoppedWords)
            coroutines.launch {
              if (runCatching { app.conversations.remove(id) }.isSuccess) {
                chat.clear(stoppedWords)
                field = ""
              } else {
                deleteFailed = true
              }
            }
          }
        }) { Text(stringResource(R.string.delete), color = WSTokens.Color.danger.color) }
      },
      dismissButton = { TextButton(onClick = { deleting = false }) { Text(stringResource(R.string.cancel)) } },
    )
  }
  if (deleteFailed) {
    AlertDialog(
      onDismissRequest = { deleteFailed = false },
      title = { Text(stringResource(R.string.delete_chat_failed)) },
      confirmButton = { TextButton(onClick = { deleteFailed = false }) { Text(stringResource(R.string.ok)) } },
    )
  }
}

/**
 * What the share sheet works on, as the iOS app's `chatSharing`: a kept conversation's link, which
 * carries on to the newer messages and is taken back with Stop sharing, or a guest's copy of the
 * chat as it stands, made again once more is said.
 */
private fun chatSharing(app: WikiSubmissionApp, chat: ChatSession, signedIn: Boolean): ChatSharing {
  val id = chat.conversation
  if (signedIn && id != null) {
    return ChatSharing(
      current = { app.conversations.sharedLink(id) },
      make = { app.conversations.share(id) },
      stop = { app.conversations.unshare(id) },
      note = R.string.share_note_account,
    )
  }
  val count = chat.messages.size
  return ChatSharing(
    current = { chat.guestLink?.takeIf { it.first == count }?.second },
    make = {
      val turns = chat.messages.map { AssistantClient.SharedTurn(it.role, it.text, it.sealed, it.sources) }
      val url = app.conversations.link(app.chats.client.shareGuest(chat.chosenScope, chat.aboutWork?.id, turns))
      chat.guestLink = count to url
      url
    },
    stop = null,
    note = R.string.share_note_guest,
  )
}

/**
 * The bar's More, as the iOS app's: an account's Chats first; the answer mode for an account;
 * while nothing is said, what the answers draw on (Answers from); once something is, Share chat,
 * and Delete chat last, asked first.
 */
@Composable
private fun MoreMenu(
  signedIn: Boolean,
  deep: Boolean,
  onDeep: (Boolean) -> Unit,
  empty: Boolean,
  scopes: List<Scope>,
  scope: String,
  work: WorkScope?,
  onScope: (String) -> Unit,
  canShare: Boolean,
  onChats: () -> Unit,
  onShare: () -> Unit,
  onDelete: () -> Unit,
  close: () -> Unit,
) {
  var choosing by remember { mutableStateOf(false) }
  Column {
    if (signedIn) {
      MenuRow(stringResource(R.string.chats), R.drawable.clock_glyph, onChats)
      MenuSection(stringResource(R.string.answer_mode)) {
        MenuChoice(stringResource(R.string.mode_fast), R.drawable.bolt_glyph, !deep, { onDeep(false); close() })
        MenuChoice(stringResource(R.string.mode_deeper), R.drawable.deeper_glyph, deep, { onDeep(true); close() })
      }
    }
    if (empty) {
      MenuSection(null) {
        // A work asked about stands checked until a scope is chosen, which lets it go.
        val chosen = work?.title ?: scopes.firstOrNull { it.id == scope }?.label ?: scopes.first().label
        MenuDisclosure("${stringResource(R.string.answers_from)}: $chosen", R.drawable.book_outline, choosing, { choosing = !choosing }) {
          if (work != null) MenuChoice(work.title, null, true, close, indent = true)
          for (each in scopes) MenuChoice(each.label, null, work == null && each.id == scope, { onScope(each.id); close() }, indent = true)
        }
      }
    } else {
      MenuSection(null) {
        if (canShare) MenuRow(stringResource(R.string.share_chat), R.drawable.share, onShare)
        MenuRow(stringResource(R.string.delete_chat), R.drawable.trash_glyph, onDelete)
      }
    }
  }
}

/** Footnotes, linked works and citations in an answer open where they point. */
@Composable
private fun CompositionLocalProviders(onVerse: (VerseKey) -> Unit, openSource: (AssistantClient.Source) -> Unit, openPath: (String) -> Unit, content: @Composable () -> Unit) {
  androidx.compose.runtime.CompositionLocalProvider(LocalSourceOpen provides openSource, LocalPathOpen provides openPath) {
    Citations(onVerse) { content() }
  }
}

/**
 * Before anything is said: the sparkle and "Ask anything." standing in the middle on the backdrop,
 * the mode beneath for an account, and above the field the day's questions as a wall that runs
 * the screen's width. A chat about a verse, a sura or a work sets its own few questions one to a
 * line at the field's edge, in their order, as the iOS app does. A question pressed fills the field; one of the reader's own being written
 * sends them away.
 */
@Composable
private fun Invitation(
  openings: List<String>,
  subject: ChatSubject?,
  deep: Boolean,
  signedIn: Boolean,
  onDeep: (Boolean) -> Unit,
  hidden: Boolean,
  take: (String) -> Unit,
) {
  Column(Modifier.fillMaxSize().widthIn(max = WSTokens.Screen.reading), horizontalAlignment = Alignment.CenterHorizontally) {
    Spacer(Modifier.weight(1f))
    // A chat about a verse, a sura or a work is named in the title; the subject itself shows only
    // as the attachment over the field.
    Column(Modifier.padding(horizontal = WSTokens.Space.pageMargin), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
      Icon(painterResource(R.drawable.sparkle_glyph), contentDescription = null, Modifier.size(WSTokens.Space.xl), tint = WSTokens.Color.ink1.color)
      RoleText(subject?.askAbout() ?: stringResource(R.string.ask_anything_title), WSTokens.Role.title, Modifier.semantics { heading() }, align = TextAlign.Center, maxLines = 3)
      if (signedIn) ModeMenu(deep, onDeep) { ModePill(deep) }
    }
    Spacer(Modifier.weight(1f))
    val label = stringResource(R.string.questions_to_ask)
    val place = Modifier.padding(bottom = WSTokens.Space.sm).alpha(if (hidden) 0f else 1f).semantics { contentDescription = label }
    if (subject == null) {
      Bricks(openings, onPick = take, modifier = place, rows = 3)
    } else {
      Column(place.fillMaxWidth().padding(horizontal = WSTokens.Space.pageMargin), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) {
        for (question in openings) GlassAction(question, null, onClick = { take(question) })
      }
    }
  }
}

/** Fast and Deeper, each with its glyph and a line on what it does, the one chosen checked. */
@Composable
private fun ModeMenu(deep: Boolean, onDeep: (Boolean) -> Unit, face: @Composable () -> Unit) {
  var open by remember { mutableStateOf(false) }
  val label = stringResource(R.string.answer_mode)
  val value = stringResource(if (deep) R.string.mode_deeper else R.string.mode_fast)
  Box {
    Box(Modifier.clip(CircleShape).clickable(role = Role.Button, onClickLabel = label) { open = true }.semantics { contentDescription = label; stateDescription = value }) { face() }
    Popover(open, onClose = { open = false }, width = MenuWidth, below = WSTokens.Space.hitXs) {
      MenuChoice(stringResource(R.string.mode_fast), R.drawable.bolt_glyph, on = !deep, onClick = { onDeep(false); open = false }, tag = stringResource(R.string.mode_fast_detail))
      MenuChoice(stringResource(R.string.mode_deeper), R.drawable.deeper_glyph, on = deep, onClick = { onDeep(true); open = false }, tag = stringResource(R.string.mode_deeper_detail))
    }
  }
}

/** The mode named under "Ask anything.", its glyph and name, opening the same menu as the field's. */
@Composable
private fun ModePill(deep: Boolean) {
  val tone = if (deep) WSTokens.Color.accent else WSTokens.Color.ink2
  Row(
    Modifier.height(WSTokens.Space.hitXs).clip(CircleShape).background((if (deep) WSTokens.Color.accentWash else WSTokens.Color.fill).color).padding(horizontal = WSTokens.Space.sm),
    horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs / 2),
    verticalAlignment = Alignment.CenterVertically,
  ) {
    Icon(painterResource(if (deep) R.drawable.deeper_glyph else R.drawable.bolt_glyph), contentDescription = null, Modifier.size(WSTokens.Icon.sm), tint = tone.color)
    RoleText(stringResource(if (deep) R.string.mode_deeper else R.string.mode_fast), WSTokens.Role.labelSm, tone = tone, weight = FontWeight.SemiBold, maxLines = 1)
  }
}

/**
 * The field as the iOS app sets it: one capsule of glass at the page's margins that grows to five
 * lines, the prompt in the third ink, and Send at its trailing end once there is something to send
 * (Stop while an answer is on its way). At its leading end, for an account, the mode; for a guest
 * the sparkle. Typed in, its rim takes the accent; while the next answer goes deeper, the rim
 * keeps the accent and the glass takes its wash.
 */
@Composable
private fun Composer(
  value: String,
  onField: (String) -> Unit,
  prompt: String,
  signedIn: Boolean,
  deep: Boolean,
  onDeep: (Boolean) -> Unit,
  answering: Boolean,
  canSend: Boolean,
  onSend: () -> Unit,
  onStop: () -> Unit,
  onFocus: (Boolean) -> Unit,
  modifier: Modifier = Modifier,
  focusNow: Boolean = false,
  onFocused: () -> Unit = {},
  attachment: (@Composable () -> Unit)? = null,
) {
  var focused by remember { mutableStateOf(false) }
  val requester = remember { FocusRequester() }
  // Focused once the screen has come in, since a focus asked for as it slides in is dropped.
  LaunchedEffect(focusNow) {
    if (focusNow) {
      delay(WSTokens.Motion.Duration.page.toLong())
      runCatching { requester.requestFocus() }
      onFocused()
    }
  }
  val shape = RoundedCornerShape(WSTokens.Space.hit / 2)
  val rim = if (deep) WSTokens.Color.accent.color else if (focused) WSTokens.Color.accent.color.copy(alpha = 0.6f) else Color.Transparent
  val page = WSTokens.Color.page.color
  Column(
    modifier.fillMaxWidth()
      // The page rises to meet the field, so an answer scrolling under it fades rather than running into it.
      .background(Brush.verticalGradient(0f to page.copy(alpha = 0f), 0.45f to page))
      .padding(horizontal = WSTokens.Space.pageMargin)
      .padding(top = WSTokens.Space.sm, bottom = WSTokens.Space.xs),
  ) {
    // The subject waiting to be sent, at the field's leading end as an attachment waits in a message.
    if (attachment != null) Box(Modifier.padding(bottom = WSTokens.Space.sm)) { attachment() }
    Row(
      Modifier.fillMaxWidth()
        .floatingGlass(shape)
        .clip(shape)
        .background(if (deep) WSTokens.Color.accentWash.color else Color.Transparent)
        .border(WSTokens.hairline * 2, rim, shape)
        .clickable(indication = null, interactionSource = null) { requester.requestFocus() },
      verticalAlignment = Alignment.Bottom,
    ) {
      Box(Modifier.size(WSTokens.Space.hit), contentAlignment = Alignment.Center) {
        if (signedIn) {
          ModeMenu(deep, onDeep) {
            Box(
              Modifier.size(WSTokens.Space.hitXs).clip(CircleShape).background((if (deep) WSTokens.Color.accentWash else WSTokens.Color.fill).color),
              contentAlignment = Alignment.Center,
            ) {
              Icon(painterResource(if (deep) R.drawable.deeper_glyph else R.drawable.bolt_glyph), contentDescription = null, Modifier.size(WSTokens.Icon.sm), tint = WSTokens.Color.accent.color)
            }
          }
        } else {
          Icon(painterResource(R.drawable.sparkle_glyph), contentDescription = null, Modifier.size(WSTokens.Icon.md), tint = (if (focused) WSTokens.Color.accent else WSTokens.Color.ink3).color)
        }
      }
      Box(Modifier.weight(1f).heightIn(min = WSTokens.Space.hit).padding(vertical = WSTokens.Space.sm), contentAlignment = Alignment.CenterStart) {
        if (value.isEmpty()) RoleText(prompt, WSTokens.Role.body, tone = WSTokens.Color.ink3, maxLines = 1)
        // Words put in from outside (a draft, a question pressed) leave the cursor at their end,
        // ready to send or carry on; what is typed keeps its own place.
        var held by remember { mutableStateOf(TextFieldValue(value, TextRange(value.length))) }
        val shown = if (held.text == value) held else TextFieldValue(value, TextRange(value.length))
        BasicTextField(
          shown,
          { next ->
            held = next
            if (next.text != value) onField(next.text)
          },
          Modifier.fillMaxWidth().focusRequester(requester).onFocusChanged {
            focused = it.isFocused
            onFocus(it.isFocused)
          }.semantics { contentDescription = prompt },
          textStyle = WSTokens.Role.body.style().copy(color = WSTokens.Color.ink1.color),
          cursorBrush = SolidColor(WSTokens.Color.accent.color),
          maxLines = 5,
          keyboardOptions = KeyboardOptions(imeAction = ImeAction.Send),
          keyboardActions = KeyboardActions(onSend = { onSend() }),
        )
      }
      AnimatedVisibility(canSend || answering, enter = scaleIn(initialScale = 0.6f) + fadeIn(), exit = scaleOut(targetScale = 0.6f) + fadeOut()) {
        val label = stringResource(if (answering) R.string.chat_stop else R.string.chat_send)
        Box(Modifier.size(WSTokens.Space.hit), contentAlignment = Alignment.Center) {
          Box(
            Modifier.size(WSTokens.Space.hitSm)
              .clip(CircleShape)
              .background((if (answering) WSTokens.Color.ink1 else WSTokens.Color.tinted).color)
              .clickable(role = Role.Button, onClickLabel = label) { if (answering) onStop() else onSend() }
              .semantics { contentDescription = label },
            contentAlignment = Alignment.Center,
          ) {
            Icon(
              painterResource(if (answering) R.drawable.stop_glyph else R.drawable.arrow_up_glyph),
              contentDescription = null,
              Modifier.size(if (answering) WSTokens.Icon.sm else WSTokens.Icon.md),
              tint = (if (answering) WSTokens.Color.page else WSTokens.Color.accentInk).color,
            )
          }
        }
      }
      if (!canSend && !answering) Spacer(Modifier.size(WSTokens.Space.sm))
    }
  }
}

/**
 * One turn: what was asked in a bubble of glass at the trailing side; an answer as text, its
 * sources beneath it as chips, then Copy and what to ask next; while it is on its way, the typing
 * indicator; where the service did not answer, why, and what to do.
 */
@Composable
private fun MessageView(
  message: ChatMessage,
  writing: Boolean,
  followUps: List<String>,
  ask: (String) -> Unit,
  retry: () -> Unit,
  useFast: () -> Unit,
  signIn: () -> Unit,
  openSource: (AssistantClient.Source) -> Unit,
  share: (() -> Unit)? = null,
  asked: String = message.text,
  attachment: ChatSubject? = null,
  openAttachment: (ChatSubject) -> Unit = {},
) {
  Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
    if (message.fellBack) {
      // Plain words above the answer, so the turn to Fast is never missed or taken for a fault.
      Row(horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs), verticalAlignment = Alignment.CenterVertically) {
        Icon(painterResource(R.drawable.bolt_glyph), contentDescription = null, Modifier.size(WSTokens.Icon.sm), tint = WSTokens.Color.ink2.color)
        RoleText(stringResource(R.string.fell_back), WSTokens.Role.subhead, tone = WSTokens.Color.ink2)
      }
    }
    val canRetry = message.request != null
    val refusal = message.refusal
    val stoppedEmpty = message.text.isEmpty() || (message.stopped && message.text == stringResource(R.string.chat_stopped))
    when {
      refusal != null -> RefusalNotice(refusal, if (canRetry) retry else null, if (canRetry) useFast else null, signIn)
      message.role == ChatSession.USER -> Asked(asked, attachment, openAttachment)
      message.withheld -> RoleText(stringResource(R.string.answer_withheld), WSTokens.Role.subhead, tone = WSTokens.Color.ink3)
      stoppedEmpty && (message.cutShort || message.stopped) -> UnfinishedNotice(message.stopped, if (canRetry) retry else null)
      message.text.isEmpty() -> AnswerWait()
      else -> Answer(message, writing, followUps, ask, retry, openSource, share)
    }
  }
}

/** A question in a bubble of glass, keeping to the trailing side as a message sent does, never the full width. */
@Composable
private fun Asked(text: String, attachment: ChatSubject?, open: (ChatSubject) -> Unit) {
  Column(
    Modifier.fillMaxWidth().padding(start = WSTokens.Space.xl * 1.5f),
    horizontalAlignment = Alignment.End,
    verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs),
  ) {
    // The subject it carried rides above it, as an attachment sent with a message.
    if (attachment != null) ChatAttachment(attachment, open = { open(attachment) })
    SelectionContainer {
      RoleText(text, WSTokens.Role.body, Modifier.glassSurface().padding(horizontal = WSTokens.Space.md, vertical = WSTokens.Space.sm))
    }
  }
}

@Composable
private fun Answer(message: ChatMessage, writing: Boolean, followUps: List<String>, ask: (String) -> Unit, retry: () -> Unit, openSource: (AssistantClient.Source) -> Unit, share: (() -> Unit)?) {
  val finished = !writing && !message.failed && !message.stopped && !message.cutShort && message.text.isNotEmpty()
  Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.md)) {
    SelectionContainer {
      AiBlocks(
        message.text,
        sources = message.sources,
        ink = if (message.failed) WSTokens.Color.danger else if (message.stopped) WSTokens.Color.ink3 else WSTokens.Color.ink1,
        cards = if (writing) AiText.Cards.Writing else AiText.Cards.Whole,
      )
    }
    if (message.cutShort || message.stopped) {
      // Said plainly beneath what was written, with the way to ask again where there is one.
      Row(horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm), verticalAlignment = Alignment.CenterVertically) {
        RoleText(stringResource(if (message.stopped) R.string.stopped_word else R.string.cut_short), WSTokens.Role.subhead, tone = WSTokens.Color.ink3)
        if (message.request != null) GlassAction(stringResource(R.string.try_again), R.drawable.refresh, onClick = retry)
      }
    }
    if (message.sources.isNotEmpty()) AiSourceRows(message.sources, openSource, bleed = WSTokens.Space.pageMargin)
    if (finished) Actions(message.text, share)
    if (finished && followUps.isNotEmpty()) Related(followUps, ask)
  }
}

/** What to do with an answer once written: Copy, its word turning to Copied a moment, and under the last, Share the chat. */
@Composable
private fun Actions(text: String, share: (() -> Unit)?) {
  val clipboard = LocalClipboard.current
  val scope = rememberCoroutineScope()
  var copied by remember { mutableStateOf(false) }
  LaunchedEffect(copied) {
    if (copied) {
      delay(WSTokens.Motion.Duration.pause.toLong())
      copied = false
    }
  }
  Row(horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) {
    GlassAction(stringResource(if (copied) R.string.copied else R.string.copy), if (copied) R.drawable.check else R.drawable.content_copy, onClick = {
      scope.launch { clipboard.setClipEntry(ClipEntry(ClipData.newPlainText("SubmissionAI", text))) }
      copied = true
    })
    if (share != null) GlassAction(stringResource(R.string.share), R.drawable.share, onClick = share)
  }
}

/**
 * What to ask next, beneath the answer: a quiet label, then each question whole on a row of its
 * own under a hairline, an arrow at its end. A press asks it.
 */
@Composable
private fun Related(questions: List<String>, ask: (String) -> Unit) {
  val hint = stringResource(R.string.asks_it)
  Column(Modifier.padding(top = WSTokens.Space.sm), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) {
    RoleText(stringResource(R.string.related), WSTokens.Role.caption, Modifier.semantics { heading() }, tone = WSTokens.Color.ink3)
    Column {
      for (question in questions) {
        Box(Modifier.fillMaxWidth().height(WSTokens.hairline).background(WSTokens.Color.hairline1.color))
        Row(
          Modifier.fillMaxWidth().heightIn(min = WSTokens.Space.hit).clickable(role = Role.Button, onClickLabel = hint) { ask(question) }.padding(vertical = WSTokens.Space.sm),
          horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.sm),
          verticalAlignment = Alignment.CenterVertically,
        ) {
          RoleText(question, WSTokens.Role.body, Modifier.weight(1f))
          Icon(painterResource(R.drawable.arrow_forward), contentDescription = null, Modifier.size(WSTokens.Icon.sm), tint = WSTokens.Color.ink3.color)
        }
      }
    }
  }
}

/** An answer that ended before its first words, stopped or cut short, as a notice on glass, with Try again where it can be asked again. */
@Composable
private fun UnfinishedNotice(stopped: Boolean, retry: (() -> Unit)?) {
  Column(Modifier.fillMaxWidth().glassSurface().padding(WSTokens.Space.md), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
    RoleText(stringResource(if (stopped) R.string.stopped_before else R.string.cut_before), WSTokens.Role.body)
    if (retry != null) GlassAction(stringResource(R.string.try_again), R.drawable.refresh, onClick = retry)
  }
}

/**
 * Why the service did not answer, as a notice on glass rather than an answer in the danger ink:
 * the words, the reset as its own line, and what to do: Sign in for a guest whose share is spent,
 * Ask in fast mode where the day's deeper ones are, or Try again where asking again helps.
 */
@Composable
private fun RefusalNotice(refusal: AssistantClient.Refusal, retry: (() -> Unit)?, useFast: (() -> Unit)?, signIn: () -> Unit) {
  val user by LocalAccount.current.user.collectAsStateWithLifecycle()
  Column(Modifier.fillMaxWidth().glassSurface().padding(WSTokens.Space.md), verticalArrangement = Arrangement.spacedBy(WSTokens.Space.sm)) {
    RoleText(refusalWords(refusal), WSTokens.Role.body)
    if (refusal.limited) {
      Row(horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) {
        RoleText(stringResource(R.string.resets), WSTokens.Role.subhead, tone = WSTokens.Color.ink3)
        RoleText(refusal.reset?.let(::resetTime) ?: stringResource(R.string.at_midnight_utc), WSTokens.Role.subhead, tone = WSTokens.Color.ink2)
      }
    }
    when {
      refusal.asksSignIn && user == null -> PrimaryAction(stringResource(R.string.sign_in), onClick = signIn, glyph = R.drawable.person, small = true)
      refusal.deepSpent && useFast != null -> GlassAction(stringResource(R.string.ask_fast), null, onClick = useFast)
      refusal.retryable && retry != null -> GlassAction(stringResource(R.string.try_again), null, onClick = retry)
    }
  }
}

/** The reset as a time set as a date, with its minutes only where they are not on the hour. */
private fun resetTime(at: java.time.Instant): String {
  val local = ZonedDateTime.ofInstant(at, ZoneId.systemDefault())
  val skeleton = if (local.minute == 0) "MMMdj" else "MMMdjmm"
  val pattern = android.text.format.DateFormat.getBestDateTimePattern(Locale.getDefault(), skeleton)
  return local.format(DateTimeFormatter.ofPattern(pattern, Locale.getDefault()))
}

/** The site's words for each refusal (`aiLimitMessage`), without the time, which stands beside them. */
@Composable
internal fun refusalWords(refusal: AssistantClient.Refusal): String =
  when (refusal.reason) {
    "guest_daily" -> stringResource(R.string.refused_guest_daily)
    "member_daily" -> stringResource(R.string.refused_member_daily)
    "deep_daily" -> stringResource(R.string.refused_deep_daily)
    "busy" -> stringResource(R.string.refused_busy)
    "burst" -> stringResource(R.string.refused_burst, (refusal.retryAfter ?: 30.0).toInt())
    "service_daily", "service_budget" -> stringResource(R.string.refused_service)
    else ->
      when (refusal.error) {
        "input" -> refusal.message ?: stringResource(R.string.refused_input)
        "auth" -> refusal.message ?: stringResource(R.string.refused_auth)
        "declined" -> stringResource(R.string.refused_declined)
        else -> refusal.message ?: stringResource(R.string.refused_default)
      }
  }

/**
 * An answer on its way: the typing indicator, and once the wait runs long a plain line beneath it,
 * so a slow answer reads as still coming.
 */
@Composable
private fun AnswerWait() {
  var long by remember { mutableStateOf(false) }
  LaunchedEffect(Unit) {
    delay(10_000)
    long = true
  }
  Column(verticalArrangement = Arrangement.spacedBy(WSTokens.Space.xs)) {
    TypingIndicator()
    AnimatedVisibility(long, enter = fadeIn()) { RoleText(stringResource(R.string.still_working), WSTokens.Role.caption, tone = WSTokens.Color.ink3) }
  }
}

/**
 * Three dots in a small bubble of glass, each rising and brightening in turn over the tokens'
 * `typing`, as a reply being typed is shown; with motion reduced they stand still.
 */
@Composable
private fun TypingIndicator() {
  val still = motionReduced()
  var round by remember { mutableStateOf(0f) }
  LaunchedEffect(still) {
    if (still) return@LaunchedEffect
    while (true) androidx.compose.runtime.withFrameMillis { round = it / WSTokens.Motion.Duration.typing.toFloat() }
  }
  val label = stringResource(R.string.writing_answer)
  Row(
    Modifier.glassSurface().padding(horizontal = WSTokens.Space.md, vertical = WSTokens.Space.sm).height(WSTokens.Space.xs * 2).semantics { contentDescription = label },
    horizontalArrangement = Arrangement.spacedBy(WSTokens.Space.xs),
    verticalAlignment = Alignment.Bottom,
  ) {
    repeat(3) { i ->
      val phase = (round - i * 0.18f).let { it - kotlin.math.floor(it) }
      val lift = if (!still && phase < 0.4f) kotlin.math.sin(phase / 0.4f * Math.PI).toFloat() else 0f
      Box(
        Modifier.padding(bottom = WSTokens.Space.xs / 2 * lift)
          .size(WSTokens.Space.xs)
          .alpha(0.4f + 0.6f * lift)
          .clip(CircleShape)
          .background(WSTokens.Color.ink3.color),
      )
    }
  }
}
