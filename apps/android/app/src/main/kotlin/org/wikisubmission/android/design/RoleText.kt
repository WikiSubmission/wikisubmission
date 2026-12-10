package org.wikisubmission.android.design

import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import org.wikisubmission.tokens.TextRole
import org.wikisubmission.tokens.Tone
import org.wikisubmission.tokens.WSTokens
import org.wikisubmission.tokens.color
import org.wikisubmission.tokens.style

/**
 * Text in a type role and an ink. A screen calls the role, never a size, and a tone, never a
 * color, as the site's `Text` and the iOS app's `role` do. `weight` steps a stressed run up.
 */
@Composable
fun RoleText(
  text: AnnotatedString,
  role: TextRole,
  modifier: Modifier = Modifier,
  tone: Tone = WSTokens.Color.ink1,
  weight: FontWeight? = null,
  italic: Boolean = false,
  align: TextAlign? = null,
  maxLines: Int = Int.MAX_VALUE,
  features: String? = null,
) {
  val style = role.style()
  Text(
    text = text,
    modifier = modifier,
    color = tone.color,
    style =
      style.copy(
        fontWeight = weight ?: style.fontWeight,
        fontStyle = if (italic) FontStyle.Italic else style.fontStyle,
        fontFeatureSettings = features,
      ),
    textAlign = align,
    maxLines = maxLines,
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
  italic: Boolean = false,
  align: TextAlign? = null,
  maxLines: Int = Int.MAX_VALUE,
  features: String? = null,
) = RoleText(AnnotatedString(text), role, modifier, tone, weight, italic, align, maxLines, features)

/** Figures that keep one width, so a column of numbers lines up. */
const val TABULAR = "tnum"
