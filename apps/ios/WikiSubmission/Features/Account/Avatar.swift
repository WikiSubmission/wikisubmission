import SwiftUI
import WSTokens

/// The person's picture, round: the one they chose, else the provider's (Google gives one), fading
/// in on a plain fill as it loads; where there is none, the monogram the editor starts from, their
/// first initial in white on the tile tone their name picks (`AvatarArt`). The letters come from the
/// profile's name, else the first name, else the email the profile or the account holds (Apple's
/// sign-in sends a name only the first time); with no letter at all, the person glyph, never a
/// bare circle. The monogram never stands in for a picture that is coming, so nothing swaps under
/// the eye; it stands only where a picture failed to load.
struct Avatar: View {
  @Environment(Session.self) private var session
  var size: CGFloat = WSTokens.Space.hitLg
  /// The hairline round it, which sets it off a page; a bar's, small, stands without one.
  var ringed = true

  var body: some View {
    let style = session.defaultAvatarStyle
    AvatarFace(
      url: session.profile?.pictureURL,
      style: style,
      letters: session.monogram(style.letters),
      size: size
    )
    .clipShape(Circle())
    .overlay { if ringed { Circle().strokeBorder(WSTokens.Color.hairline1, lineWidth: WSTokens.hairline) } }
    .accessibilityHidden(true)
  }
}

/// A picture at its address over a plain fill while it loads, or the made monogram where there is
/// no address or the picture failed. Square; the caller rounds it.
struct AvatarFace: View {
  let url: URL?
  let style: AvatarStyle
  let letters: String
  let size: CGFloat

  var body: some View {
    if let url {
      RemoteImage(url: url, transaction: Transaction(animation: .easeOut(duration: WSTokens.Motion.settle))) { phase in
        switch phase {
        case .success(let image): image.resizable().scaledToFill().transition(.opacity)
        case .failure: AvatarArt(style: style, letters: letters, size: size)
        default: WSTokens.Color.fill2
        }
      }
      .frame(width: size, height: size)
    } else {
      AvatarArt(style: style, letters: letters, size: size)
    }
  }
}

/// A made picture, as the site's `.avatar` draws one: the tile tone under a soft sheen from the top
/// leading corner (the first ink's white at 22 percent, gone by 70 percent of the way, at the
/// site's 160 degrees), with the letters in white at its center, a single letter a little larger
/// so it holds the circle as two do. With no letter (a name with none), the person glyph. Square,
/// so the file rendered from it fills any shape a surface cuts it to; the surfaces round it.
struct AvatarArt: View {
  let style: AvatarStyle
  /// The letters as `style.letters` takes them from the name; empty where it has none.
  let letters: String
  let size: CGFloat

  var body: some View {
    ZStack {
      style.tone.color
      LinearGradient(
        stops: [
          .init(color: WSTokens.Color.accentInk.opacity(0.22), location: 0),
          .init(color: WSTokens.Color.accentInk.opacity(0), location: 0.7),
        ],
        // CSS's 160 degrees across a square, so the sheen falls where the site's does.
        startPoint: UnitPoint(x: 0.28, y: -0.1),
        endPoint: UnitPoint(x: 0.72, y: 1.1)
      )
      mark.foregroundStyle(WSTokens.Color.accentInk)
    }
    .frame(width: size, height: size)
  }

  @ViewBuilder private var mark: some View {
    if letters.isEmpty {
      Image(systemName: "person.fill").font(.system(size: size * 0.45, weight: .semibold))
    } else {
      Text(letters)
        .font(.system(size: size * (letters.count > 1 ? 0.4 : 0.46), weight: .semibold))
        .lineLimit(1)
        .minimumScaleFactor(0.5)
        .padding(.horizontal, size * 0.12)
    }
  }
}

/// The six tile tones a made picture stands on, named as `avatar_style` and the site name them, in
/// the order the site's `geometryFor` picks from.
enum AvatarTone: String, CaseIterable, Identifiable {
  case indigo, teal, sage, amber, rose, plum

  var id: String { rawValue }

  var color: Color {
    switch self {
    case .indigo: WSTokens.Color.tileIndigo
    case .teal: WSTokens.Color.tileTeal
    case .sage: WSTokens.Color.tileSage
    case .amber: WSTokens.Color.tileAmber
    case .rose: WSTokens.Color.tileRose
    case .plum: WSTokens.Color.tilePlum
    }
  }

  var name: LocalizedStringKey {
    switch self {
    case .indigo: "Indigo"
    case .teal: "Teal"
    case .sage: "Sage"
    case .amber: "Amber"
    case .rose: "Rose"
    case .plum: "Plum"
    }
  }

  /// The tone a name picks, as the site's `geometryFor` picks it (FNV-1a over the name's UTF-16
  /// units, then the hash's second byte), so a person's monogram is the same color in both.
  static func picked(by seed: String) -> AvatarTone {
    var hash: UInt32 = 2_166_136_261
    for unit in seed.utf16 {
      hash ^= UInt32(unit)
      hash = hash &* 16_777_619
    }
    return allCases[Int((hash >> 8) % UInt32(allCases.count))]
  }
}

/// Which letters of the name stand on a made picture, as `avatar_style` names them: the first
/// word's first letter, the default everywhere, or the first and last words' where the name has
/// both.
enum AvatarLetters: String {
  case one, two
}

/// `profiles.avatar_style`: what a made picture was made from, kept so the editor reopens on it.
/// A value this build does not know reads as the default of its kind rather than failing the
/// whole profile.
struct AvatarStyle: Decodable, Equatable {
  var tone: AvatarTone
  var letters: AvatarLetters

  init(tone: AvatarTone, letters: AvatarLetters) {
    self.tone = tone
    self.letters = letters
  }

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    tone = (try? container.decode(String.self, forKey: .tone)).flatMap(AvatarTone.init(rawValue:)) ?? .indigo
    letters = (try? container.decode(String.self, forKey: .letters)).flatMap(AvatarLetters.init(rawValue:)) ?? .one
  }

  private enum CodingKeys: String, CodingKey { case tone, letters }
}

/// The two kinds of file the app uploads to `avatars`: a photo as JPEG, a made picture as PNG.
enum AvatarFile {
  case jpeg, png

  var ext: String {
    switch self {
    case .jpeg: "jpg"
    case .png: "png"
    }
  }

  var contentType: String {
    switch self {
    case .jpeg: "image/jpeg"
    case .png: "image/png"
    }
  }
}

extension Session {
  /// The name a monogram is read from: the profile's, else the first name, else an email.
  private var monogramName: String? {
    [profile?.displayName, firstName, profile?.email, user?.email]
      .lazy
      .compactMap { $0?.trimmingCharacters(in: .whitespacesAndNewlines) }
      .first { !$0.isEmpty }
  }

  /// The first letter of each word of the name that has one.
  private var nameInitials: [String] {
    guard let name = monogramName else { return [] }
    return name.split(whereSeparator: \.isWhitespace)
      .compactMap { word in word.first { $0.isLetter || $0.isNumber } }
      .map { String($0).uppercased() }
  }

  /// Whether the name has a first and a last word to take letters from.
  var hasTwoNames: Bool { nameInitials.count > 1 }

  /// The letters a choice takes from the name: the first word's for one; the first and last
  /// words' for two, or the first alone where the name has one word; none for a name without a
  /// letter.
  func monogram(_ letters: AvatarLetters) -> String {
    let all = nameInitials
    guard let first = all.first else { return "" }
    switch letters {
    case .one: return first
    case .two: return all.count > 1 ? first + all[all.count - 1] : first
    }
  }

  /// The monogram a person has before choosing anything, which the editor starts from: the name's
  /// tone and its first letter.
  var defaultAvatarStyle: AvatarStyle {
    AvatarStyle(tone: .picked(by: monogramName ?? ""), letters: .one)
  }
}
