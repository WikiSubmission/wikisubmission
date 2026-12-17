package org.wikisubmission.android.design

import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.Hyphens
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.isSpecified
import org.wikisubmission.tokens.TextRole
import org.wikisubmission.tokens.Tone
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color
import org.wikisubmission.tokens.style

/**
 * Text in a type role and an ink. A screen calls the role, never a size, and a tone, never a
 * color, as the site's `Text` and the iOS app's `role` do. `weight` steps a stressed run up;
 * `italic` sets the slant where it differs from the role's, and `tracking` the spacing.
 */
@Composable
fun RoleText(
  text: AnnotatedString,
  role: TextRole,
  modifier: Modifier = Modifier,
  tone: Tone = WSTokens.Color.ink1,
  weight: FontWeight? = null,
  italic: Boolean? = null,
  align: TextAlign? = null,
  maxLines: Int = Int.MAX_VALUE,
  features: String? = null,
  tracking: TextUnit = TextUnit.Unspecified,
  onTextLayout: (TextLayoutResult) -> Unit = {},
  /** Room kept for this many lines however few it takes, so cards in a row stand alike. */
  minLines: Int = 1,
  /** Lines at the face's own spacing rather than the role's, as lines of one address stand close under each other. */
  tight: Boolean = false,
  /** A word too long for its line broken at a syllable, as the site's cover titles are. */
  hyphenate: Boolean = false,
) {
  val style = role.style().let { if (tight) it.copy(lineHeight = TextUnit.Unspecified) else it }
  Text(
    text = text,
    onTextLayout = onTextLayout,
    modifier = modifier,
    color = tone.color,
    style =
      style.copy(
        fontWeight = weight ?: style.fontWeight,
        fontStyle = italic?.let { if (it) FontStyle.Italic else FontStyle.Normal } ?: style.fontStyle,
        fontFeatureSettings = features,
        hyphens = if (hyphenate) Hyphens.Auto else style.hyphens,
        letterSpacing = if (tracking.isSpecified) tracking else style.letterSpacing,
      ),
    textAlign = align,
    maxLines = maxLines,
    minLines = minLines,
    overflow = TextOverflow.Ellipsis,
  )
}

@Composable
fun RoleText(
  text: String,
  role: TextRole,
  modifier: Modifier = Modifier,
  tone: Tone = WSTokens.Color.ink1,
  weight: FontWeight? = null,
  italic: Boolean? = null,
  align: TextAlign? = null,
  maxLines: Int = Int.MAX_VALUE,
  features: String? = null,
  tracking: TextUnit = TextUnit.Unspecified,
  minLines: Int = 1,
  tight: Boolean = false,
  hyphenate: Boolean = false,
) = RoleText(AnnotatedString(text), role, modifier, tone, weight, italic, align, maxLines, features, tracking, minLines = minLines, tight = tight, hyphenate = hyphenate)

/**
 * Words held as the system's placeholder while the real ones are read: each line a bar of the
 * fill where its words will stand, so the card keeps their room and says it is loading.
 */
@Composable
fun RedactedText(text: String, role: TextRole, modifier: Modifier = Modifier) {
  var layout by remember { mutableStateOf<TextLayoutResult?>(null) }
  val fill = WSTokens.Color.fill.color
  val corner = WSTokens.Radius.control
  Text(
    text = text,
    modifier =
      modifier.clearAndSetSemantics {}.drawBehind {
        val lines = layout ?: return@drawBehind
        val radius = CornerRadius(corner.toPx())
        for (line in 0 until lines.lineCount) {
          val top = lines.getLineTop(line)
          val bottom = lines.getLineBottom(line)
          // A bar the height of the letters, not the line, so the bars stand apart.
          val inset = (bottom - top) * BAR_INSET
          drawRoundRect(
            fill,
            topLeft = Offset(lines.getLineLeft(line), top + inset),
            size = Size(lines.getLineRight(line) - lines.getLineLeft(line), bottom - top - inset * 2),
            cornerRadius = radius,
          )
        }
      },
    color = Color.Transparent,
    style = role.style(),
    onTextLayout = { layout = it },
  )
}

/** How far a placeholder bar stands in from its line's top and bottom. */
private const val BAR_INSET = 0.18f

/** Figures that keep one width, so a column of numbers lines up. */
const val TABULAR = "tnum"
