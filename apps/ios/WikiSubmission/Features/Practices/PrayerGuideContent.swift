import Foundation

/// How to observe the Contact Prayer, step by step, the site's guide on its prayer times page
/// (`apps/web/content/prayer-guide.ts`) in the same words and order. The steps follow the
/// community's brochure "The Contact Prayers [Salat]" and Dr. Rashad Khalifa's recording
/// Principles of Contact Prayer, whose moments each step opens on. A verse is written "[2:144]" in
/// a paragraph and drawn as a link to its sheet. A change to the words is made on both sides.
enum PrayerGuide {
  /// A stretch of the recording, in whole seconds from its start.
  struct Clip: Hashable {
    let from: Double
    let to: Double
  }

  /// Words said in the prayer, as they sound, and what they mean; the verse it is, where it is one.
  struct Saying: Hashable {
    let words: String
    let meaning: String
    var verse: VerseKey?
  }

  struct Step: Identifiable, Hashable {
    let id: String
    let title: String
    /// One or more paragraphs.
    let body: [String]
    /// Short items said or done in order, where a step has several.
    var list: [String] = []
    var say: [Saying] = []
    var clip: Clip?
  }

  /// One prayer's number of units, and its stretch of the recording where it is shown whole.
  struct UnitsRow: Hashable {
    let prayer: String
    let units: Int
    let clip: Clip?
  }

  /// A part of the guide: its name in the bar, its short name over the progress, and its pages.
  struct Part: Identifiable {
    let title: String
    let short: String
    let pages: [Page]
    var id: String { short }
  }

  /// One page of the stepper: a step, or the table of units.
  enum Page: Identifiable {
    case step(Step)
    case units

    var id: String {
      switch self {
      case .step(let step): step.id
      case .units: "units"
      }
    }

    var title: String {
      switch self {
      case .step(let step): step.title
      case .units: PrayerGuide.unitsTitle
      }
    }
  }

  /// The recording the clips are cut from, in the Library.
  static let recordingTitle = "Principles of Contact Prayer"
  static let recordingCredit = "Dr. Rashad Khalifa"
  /// The recording's page in the Library, which the app opens as its own screen.
  static let recordingWork = "/library/work/principles-of-contact-prayer-6dc89986fe7900e9"
  static let recordingFile = URL(
    string: "library/file/01a12ce8-951a-74b5-85d5-534b2a969a3c/Principles%20of%20Contact%20Prayer.mp4",
    relativeTo: AppConfig.siteURL
  )?.absoluteURL

  static let title = "How to pray"
  static let line = "The Contact Prayer, step by step, from the ablution to the closing greeting."
  static let action = "Learn how to pray"
  static let previous = "Previous"
  static let next = "Next"
  static let done = "Done"
  static let watch = "Watch"
  static let hide = "Hide video"
  static let whole = "Watch the whole recording"

  /// "Step 3 of 8", where a step stands in its part, which the bar names.
  static func place(_ n: Int, of count: Int) -> String {
    "Step \(n) of \(count)"
  }

  static let unitsTitle = "How many units"
  static let unitsSame = "Same as Noon"
  static let unitsNote = "The Noon, Afternoon and Night Prayers are alike: only the intention differs. Side by side, the units read 24434, which is 19 × 1286."
  static let units: [UnitsRow] = [
    UnitsRow(prayer: "Dawn", units: 2, clip: Clip(from: 3892, to: 4104)),
    UnitsRow(prayer: "Noon", units: 4, clip: Clip(from: 4110, to: 4568)),
    UnitsRow(prayer: "Afternoon", units: 4, clip: nil),
    UnitsRow(prayer: "Sunset", units: 3, clip: Clip(from: 4568, to: 4640)),
    UnitsRow(prayer: "Night", units: 4, clip: nil),
  ]

  static let parts: [Part] = [
    Part(title: "What it is", short: "About", pages: [
      .step(Step(
        id: "what",
        title: "A prayer five times a day",
        body: [
          "The Contact Prayer (Salat) is a short prayer, observed five times a day at set times, in which you stand, bow, prostrate and sit facing the Kaaba and recite set words to God. It keeps you in contact with God through the day.",
          "It came to us through Abraham [21:73], [22:78], and it is one of the practices of Submission, with the obligatory charity, fasting and pilgrimage.",
        ]
      )),
      .step(Step(
        id: "why",
        title: "Why it matters",
        body: [
          "Each prayer is a meal for the soul: Dawn its breakfast, Noon its lunch, Night its dinner. It is the soul that needs it; God does not.",
        ],
        clip: Clip(from: 877, to: 930)
      )),
    ]),
    Part(title: "Before you pray", short: "Prepare", pages: [
      .step(Step(
        id: "times",
        title: "Know the five times",
        body: [
          "There are five Contact Prayers each day: Dawn, Noon, Afternoon, Sunset and Night. Their times for your city are on Practices.",
          "The Quran names them in [11:114], [17:78], [2:238] and [24:58].",
        ],
        clip: Clip(from: 275, to: 447)
      )),
      .step(Step(
        id: "ablution",
        title: "Do the ablution",
        body: [
          "The ablution (wudu) has four steps, given in [5:6]. Say your intention first, in any language. Then:",
        ],
        list: [
          "Wash your face.",
          "Wash your arms to the elbows, right then left.",
          "Wipe your head with wet hands.",
          "Wash your feet to the ankles, right then left.",
        ],
        clip: Clip(from: 1800, to: 1990)
      )),
      .step(Step(
        id: "keeping",
        title: "Keep the ablution",
        body: [
          "One ablution serves several prayers. Going to the bathroom, passing gas or falling asleep ends it, and you do it again before the next prayer.",
          "After sexual intercourse, take a bath or a shower first [4:43]. Where there is no water, touch clean dry soil and wipe your face and hands [5:6].",
        ]
      )),
      .step(Step(
        id: "direction",
        title: "Find a clean place and face the Kaaba",
        body: [
          "Any clean, dry place will do. A prayer rug is not needed.",
          "Face the Kaaba, in the Sacred Mosque [2:144]. Prayer direction, on Practices, gives the bearing from your city.",
        ],
        clip: Clip(from: 2394, to: 2470)
      )),
      .step(Step(
        id: "intention",
        title: "State your intention",
        body: [
          "In your own language, aloud or silently, say which prayer you are about to observe: \"I intend to observe the Dawn Prayer.\"",
        ],
        clip: Clip(from: 2466, to: 2524)
      )),
    ]),
    Part(title: "The prayer, step by step", short: "Pray", pages: [
      .step(Step(
        id: "opening",
        title: "Open the prayer",
        body: [
          "Raise your hands to the sides of your face, palms forward, and say Allahu Akbar as you lower them. You are now in contact with God.",
          "Rest your arms at your sides, or hold your left hand on your stomach with your right hand over it. Either is correct.",
        ],
        say: [Saying(words: "Allahu Akbar", meaning: "God is great.")],
        clip: Clip(from: 2524, to: 2583)
      )),
      .step(Step(
        id: "key",
        title: "Recite The Key",
        body: [
          "Standing, recite Sura 1, The Key (Al-Faatihah), in Arabic. It is all the Arabic the prayer needs. You recite it 17 times a day, so it soon comes by heart.",
        ],
        say: [
          Saying(words: "Bismil laahir rahmaanir raheem", meaning: "In the name of God, Most Gracious, Most Merciful.", verse: VerseKey(chapter: 1, verse: 1)),
          Saying(words: "Al hamdu lillaahi rabbil 'aalameen", meaning: "Praise be to God, Lord of the universe.", verse: VerseKey(chapter: 1, verse: 2)),
          Saying(words: "Ar rahmaanir raheem", meaning: "Most Gracious, Most Merciful.", verse: VerseKey(chapter: 1, verse: 3)),
          Saying(words: "Maaliki yawmid deen", meaning: "Master of the Day of Judgment.", verse: VerseKey(chapter: 1, verse: 4)),
          Saying(words: "Eyyaaka na'budu wa eyyaaka nasta'een", meaning: "You alone we worship. You alone we ask for help.", verse: VerseKey(chapter: 1, verse: 5)),
          Saying(words: "Ehdenas siraatal mustaqeem", meaning: "Guide us in the right path,", verse: VerseKey(chapter: 1, verse: 6)),
          Saying(words: "Siraatal lazeena an'amta 'alayhim, ghayril maghdoobi 'alayhim wa lad daalleen", meaning: "the path of those You blessed, not of those who have deserved wrath, nor of the strayers.", verse: VerseKey(chapter: 1, verse: 7)),
        ],
        clip: Clip(from: 2783, to: 3249)
      )),
      .step(Step(
        id: "bowing",
        title: "Bow",
        body: [
          "Say Allahu Akbar as you bow from the waist, knees straight and hands on your knees, eyes on the floor a little ahead of you (rukoo'). While bowing, say this about three times, silently.",
        ],
        say: [Saying(words: "Subhaana rabbiyal 'azeem", meaning: "Glory be to my Lord, the Great.")],
        clip: Clip(from: 3249, to: 3300)
      )),
      .step(Step(
        id: "rising",
        title: "Stand up",
        body: ["Say this as you rise, and stand for a moment."],
        say: [Saying(words: "Sami' Allahu liman hamidah", meaning: "God hears those who praise Him.")],
        clip: Clip(from: 3300, to: 3341)
      )),
      .step(Step(
        id: "prostration",
        title: "Prostrate twice",
        body: [
          "Say Allahu Akbar as you go down on your knees and place your forehead on the floor (sujood). Say this about three times, silently.",
          "Say Allahu Akbar as you sit up, stay a moment, then say Allahu Akbar and prostrate the same way again. This completes one unit (rak'ah).",
        ],
        say: [Saying(words: "Subhaana rabbiyal a'laa", meaning: "Glory be to my Lord, the Most High.")],
        clip: Clip(from: 3341, to: 3395)
      )),
      .step(Step(
        id: "next-unit",
        title: "Stand for the next unit",
        body: [
          "Say Allahu Akbar as you stand up, and do the unit again: The Key, the bow, standing up and the two prostrations.",
        ],
        clip: Clip(from: 4008, to: 4072)
      )),
      .step(Step(
        id: "witness",
        title: "Sit and bear witness",
        body: [
          "After the second prostration of the second unit, say Allahu Akbar and sit. Say the First Pillar of Submission (the Shahaadah).",
          "In a prayer of three or four units, say Allahu Akbar and stand for the next unit. Sit and say it again after the last unit.",
        ],
        say: [Saying(
          words: "Ash-hadu allaa elaaha ellaa Allah, wahdahu laa shareeka lah",
          meaning: "I bear witness that there is no god except God. He alone is God; He has no partner."
        )],
        clip: Clip(from: 3405, to: 3507)
      )),
      .step(Step(
        id: "greeting",
        title: "Close with the greeting",
        body: [
          "Still sitting, turn your head to the right and say it, then to the left and say it again. This completes the prayer.",
        ],
        say: [Saying(words: "Assalaamu 'alaykum", meaning: "Peace be upon you.")],
        clip: Clip(from: 3505, to: 3545)
      )),
    ]),
    Part(title: PrayerGuide.unitsTitle, short: "Units", pages: [.units]),
    Part(title: "Good to know", short: "Notes", pages: [
      .step(Step(
        id: "god-alone",
        title: "God alone",
        body: ["The prayer is for God alone: mention no other name in it [72:18], [20:14]."],
        clip: Clip(from: 2052, to: 2128)
      )),
      .step(Step(
        id: "tone",
        title: "Your voice",
        body: ["Neither loud nor silent: say the prayer in a moderate tone [17:110]."]
      )),
      .step(Step(
        id: "missed",
        title: "A missed prayer",
        body: [
          "A prayer whose time has passed cannot be made up later. Ask God's forgiveness, and keep the next one.",
        ],
        clip: Clip(from: 189, to: 270)
      )),
      .step(Step(
        id: "group",
        title: "Praying in a group",
        body: [
          "One person leads and recites The Key aloud. Everyone else follows silently. Joining late, follow the group as it is, then stand after its greeting and make up the units you missed.",
        ]
      )),
      .step(Step(
        id: "friday",
        title: "The Friday prayer",
        body: [
          "On Friday, the Friday prayer takes the place of the Noon Prayer. It is a duty for every Submitter, man and woman: when it is announced, drop all business and go [62:9]. It is better for you, and God makes up whatever you leave.",
          "It is a gathering to know one another and to learn together, so women attend as men do. Dress nicely [7:31], and from the call to prayer to the end of the prayer, mention only the name of God.",
          "The call to prayer is short:",
        ],
        say: [Saying(words: "Allahu Akbar (four times), La Elaha Ella Allah", meaning: "God is great. There is no god except God.")],
        clip: Clip(from: 4651, to: 4863)
      )),
      .step(Step(
        id: "friday-sermons",
        title: "The two sermons",
        body: [
          "After the call to prayer, the imam gives two sermons in the language the people understand, translating any Arabic he quotes. The two sermons count for two units, so the prayer that follows has two units instead of four.",
          "Each sermon opens with praise and the First Pillar [3:18], and nothing before it. The first ends by asking everyone to repent, and all sit for about a minute asking God's forgiveness. The second ends with the call to stand, someone says the call to prayer, and the imam leads two units.",
        ],
        say: [
          Saying(words: "Al-Hamdu Lillah, La Elaha Ella Allah", meaning: "Praise be to God. There is no god except God. (Opens each sermon.)"),
          Saying(words: "Tooboo Ela Allah", meaning: "Repent to God. (Ends the first sermon.)"),
          Saying(words: "Aqim As-Salat", meaning: "Observe the Contact Prayer. (Ends the second sermon.)"),
        ],
        clip: Clip(from: 4863, to: 5313)
      )),
    ]),
  ]
}
