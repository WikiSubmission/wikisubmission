import Foundation

/// The line Explore opens with: a few words on what Submission is, worshiping God alone,
/// remembering Him, trusting Him, some of them for the hour. Each line is two parts: the
/// statement, in the first ink, and what follows from it, in the second, so the line reads as a
/// thought and its turn. Our own voice, never a quoted verse, and short enough to stand as a
/// heading; it addresses no one by name. One is drawn when the screen appears and kept, so it
/// never changes under the person's eyes.
enum Greeting {
  /// A line in two parts: the statement, and its turn, set a tone quieter.
  struct Line: Hashable {
    let lead: String
    let rest: String

    /// The whole, as it is typed and read aloud.
    var text: String { "\(lead) \(rest)" }
  }

  private static func line(_ lead: String.LocalizationValue, _ rest: String.LocalizationValue) -> Line {
    Line(lead: String(localized: lead), rest: String(localized: rest))
  }

  /// For any hour, drawn about half the time.
  private static let anytime: [Line] = [
    line("God runs the world.", "Rest in that."),
    line("Was God your God today?", "The day is not over."),
    line("God alone.", "Everything else follows."),
    line("Remember God often.", "He is never far."),
    line("Nothing happens without God.", "Not even this."),
    line("Submit, and be at peace.", "The rest is detail."),
    line("God is closer than you think.", "Closer than your jugular vein."),
    line("Peace to you.", "And to all who submit."),
    line("Trust God with the outcome.", "The effort is yours."),
    line("You were not made by chance.", "Nothing was."),
    line("Gratitude is a practice.", "Begin with breath."),
    line("Worship is a conversation.", "He is listening."),
    line("The Quran is complete.", "Nothing is missing."),
    line("Seek refuge in God.", "There is no other."),
    line("Every soul will taste death.", "Live accordingly."),
    line("Be patient.", "God is with the patient."),
    line("Mention God.", "Hearts find rest in it."),
    line("Speak the truth.", "Then leave it with God."),
    line("Forgive.", "You hope to be forgiven."),
    line("Your provision is written.", "Your effort is still asked."),
    line("Idols come in every shape.", "Keep God alone."),
    line("Read.", "In the name of your Lord."),
    line("The world is a test.", "Not a reward."),
    line("God sees what you hide.", "And what you give."),
  ]

  /// Before and around dawn.
  private static let dawn: [Line] = [
    line("Up before the sun.", "So is God's mercy."),
    line("The quietest hour belongs to God.", "Give it to Him."),
    line("A day begins with God.", "Everything else can wait."),
    line("Dawn is a witness.", "Be present for it."),
  ]
  private static let morning: [Line] = [
    line("Start the day with God.", "The rest falls into place."),
    line("A fresh start.", "Every morning is one."),
    line("Whatever today brings, God brought it.", "Meet it with trust."),
    line("The sun rose on time.", "So can you."),
  ]
  private static let afternoon: [Line] = [
    line("Pause and remember God.", "The work will keep."),
    line("Take a breath.", "Then thank Him for it."),
    line("Halfway through.", "God is still in charge."),
    line("The noon prayer stands ready.", "So should you."),
  ]
  private static let evening: [Line] = [
    line("Count today's blessings.", "You will lose count."),
    line("Thank God for today.", "Whatever it held."),
    line("The day settles.", "Let your heart settle too."),
    line("Sunset keeps its appointment.", "Keep yours."),
  ]
  private static let night: [Line] = [
    line("Perfect time to meditate.", "The world is quiet."),
    line("No more distractions.", "Only God."),
    line("Still hours.", "The best for remembrance."),
    line("Rest.", "God never sleeps."),
    line("The night is long.", "The night prayer is short."),
  ]

  /// A line for `date`.
  static func draw(at date: Date = .now) -> Line {
    pool(at: date).randomElement() ?? anytime[0]
  }

  private static func pool(at date: Date) -> [Line] {
    if Bool.random() { return anytime }
    switch Calendar.current.component(.hour, from: date) {
    case 3..<7: return dawn
    case 7..<12: return morning
    case 12..<17: return afternoon
    case 17..<21: return evening
    default: return night
    }
  }
}
