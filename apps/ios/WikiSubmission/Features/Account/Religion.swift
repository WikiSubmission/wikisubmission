import Foundation

/// The religions a person may give, in the site's order (`RELIGIONS` in `packages/db`): the stored
/// key, a wire value the database's check on `profiles.religion` names, and the words shown.
/// Submitter is first and opens a community.
enum Religion: String, CaseIterable, Identifiable {
  case submitter, muslim, christian
  case jewish, buddhist, hindu, bahai, sikh
  case agnosticAtheist = "agnostic_atheist"
  case undecided, other
  var id: Self { self }

  /// A religion as a profile holds it, in today's snake case or the hyphenated form the keys had
  /// before (`agnostic-atheist`), so a value read before the rename still names one.
  init?(stored: String) {
    self.init(rawValue: stored.replacingOccurrences(of: "-", with: "_"))
  }

  var label: LocalizedStringResource {
    switch self {
    case .submitter: "Submitter"
    case .muslim: "Muslim"
    case .christian: "Christian"
    case .jewish: "Jewish"
    case .buddhist: "Buddhist"
    case .hindu: "Hindu"
    case .bahai: "Bahá'í"
    case .sikh: "Sikh"
    case .agnosticAtheist: "Agnostic or atheist"
    case .undecided: "Undecided or exploring"
    case .other: "Another religion"
    }
  }
}
