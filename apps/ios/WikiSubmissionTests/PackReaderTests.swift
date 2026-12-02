import Foundation
import Testing
@testable import WikiSubmission

/// A pack is held to the contract before a row of it is kept (`PackReader`): a pack that stops
/// short, names the wrong version or a table it does not carry, or sends a row of the wrong width
/// is refused, and the importer then keeps the version it held.
struct PackReaderTests {
  private let version = "0193.abcdef01"

  /// The lines of a whole communities pack, one row in its first table and the rest empty.
  private func lines(version: String? = nil, rows: [String] = [#"["tucson","Tucson"]"#]) -> [String] {
    var out = [#"{"format":2,"id":"communities","version":"\#(version ?? self.version)"}"#]
    out.append(#"{"table":"communities","columns":["id","name"]}"#)
    out += rows
    for table in ["community_meetups", "locations", "community_locations", "online_communities"] {
      out.append(#"{"table":"\#(table)","columns":[]}"#)
    }
    out.append(
      #"{"end":true,"tables":{"communities":\#(rows.count),"community_meetups":0,"locations":0,"community_locations":0,"online_communities":0}}"#
    )
    return out
  }

  /// Reads `text` as a download would arrive, in small chunks, and gives back the rows it let through.
  @discardableResult
  private func read(_ text: String) throws -> Int {
    var reader = try PackReader(id: "communities", version: version)
    var rows = 0
    let handle: (PackReader.Event) throws -> Void = { event in
      if case .row = event { rows += 1 }
    }
    let data = Data(text.utf8)
    var start = 0
    while start < data.count {
      try reader.feed(data.subdata(in: start..<min(start + 7, data.count)), handle)
      start += 7
    }
    try reader.finish(handle)
    return rows
  }

  @Test func aWholePackIsRead() throws {
    #expect(try read(lines().joined(separator: "\n") + "\n") == 1)
  }

  @Test func aHeaderAloneIsRefused() {
    #expect(throws: PackReader.Failure.self) { try read(lines()[0] + "\n") }
  }

  @Test func aPackWithoutItsEndIsRefused() {
    #expect(throws: PackReader.Failure.self) { try read(lines().dropLast().joined(separator: "\n")) }
  }

  @Test func aPackMissingATableIsRefused() {
    var cut = lines()
    cut.remove(at: cut.count - 2)
    #expect(throws: PackReader.Failure.self) { try read(cut.joined(separator: "\n")) }
  }

  @Test func shortAndLongRowsAreRefused() {
    #expect(throws: PackReader.Failure.self) { try read(lines(rows: [#"["tucson"]"#]).joined(separator: "\n")) }
    #expect(throws: PackReader.Failure.self) { try read(lines(rows: [#"["tucson","Tucson","AZ"]"#]).joined(separator: "\n")) }
  }

  @Test func aTableTwiceIsRefused() {
    var twice = lines()
    twice.insert(#"{"table":"communities","columns":["id","name"]}"#, at: twice.count - 1)
    #expect(throws: PackReader.Failure.self) { try read(twice.joined(separator: "\n")) }
  }

  @Test func aTableThePackDoesNotCarryIsRefused() {
    var other = lines()
    other.insert(#"{"table":"profiles","columns":[]}"#, at: other.count - 1)
    #expect(throws: PackReader.Failure.self) { try read(other.joined(separator: "\n")) }
  }

  @Test func anotherVersionIsRefused() {
    #expect(throws: PackReader.Failure.self) { try read(lines(version: "0194.abcdef01").joined(separator: "\n")) }
  }

  @Test func aWrongCountIsRefused() {
    var wrong = lines()
    wrong[wrong.count - 1] = wrong[wrong.count - 1].replacingOccurrences(of: #""communities":1"#, with: #""communities":2"#)
    #expect(throws: PackReader.Failure.self) { try read(wrong.joined(separator: "\n")) }
  }

  @Test func aBrokenLastLineIsRefused() {
    var broken = lines()
    broken[broken.count - 1] = String(broken[broken.count - 1].dropLast(3))
    #expect(throws: PackReader.Failure.self) { try read(broken.joined(separator: "\n")) }
  }

  @Test func aLineAfterTheEndIsRefused() {
    #expect(throws: PackReader.Failure.self) { try read((lines() + [#"["more","rows"]"#]).joined(separator: "\n")) }
  }
}
