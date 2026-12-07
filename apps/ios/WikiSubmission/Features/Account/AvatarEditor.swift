import ImageIO
import PhotosUI
import SwiftUI
import UIKit
import WSTokens

/// The person's picture, chosen as the site's profile chooses it: one made here from a tile tone
/// and the name's first letter, or its first and last where it has both, the preview following
/// each choice; or a photo from the library, offered apart as an empty slot to fill. It opens on what the person has: a made picture on its own
/// choices, anything else on the monogram their name gives, with their current picture in the
/// preview until a choice is made. Save sends the photo, or the made picture drawn at full size,
/// to the `avatars` bucket and points the profile at it; Use default lets a chosen picture go,
/// back to the provider's or the monogram.
struct AvatarEditor: View {
  @Environment(Session.self) private var session
  @Environment(\.dismiss) private var dismiss
  @State private var tone = AvatarTone.indigo
  @State private var letters = AvatarLetters.one
  /// Whether anything was chosen since the sheet opened, which turns the preview to it.
  @State private var making = false
  @State private var picked: PhotosPickerItem?
  @State private var photo: Photo?
  /// A photo read and waiting to be moved and scaled, which pushes the adjust step.
  @State private var adjusting: Adjusting?
  @State private var reading = false
  @State private var saving = false
  @State private var failure: String?

  private struct Photo {
    let image: UIImage
    let data: Data
  }

  /// The photo the adjust step holds, told apart by its own id, since a picture is not hashable.
  private struct Adjusting: Hashable {
    let id = UUID()
    let image: UIImage

    static func == (a: Adjusting, b: Adjusting) -> Bool { a.id == b.id }
    func hash(into hasher: inout Hasher) { hasher.combine(id) }
  }

  private var style: AvatarStyle { AvatarStyle(tone: tone, letters: letters) }

  /// Whether the preview is the made picture: once a choice is made, while the profile's picture
  /// is one made, or where there is no picture to show.
  private var showsArt: Bool {
    photo == nil && (making || session.profile?.avatarStyle != nil || session.profile?.pictureURL == nil)
  }

  private var canSave: Bool {
    !saving && !reading && (photo != nil || (making && session.profile?.avatarStyle != style))
  }

  var body: some View {
    NavigationStack {
      ScrollView {
        VStack(spacing: WSTokens.Space.md) {
          preview
            .padding(.vertical, WSTokens.Space.sm)
          if session.profile?.avatarPath != nil {
            Button("Use default", action: clear)
              .glassAction(size: .small)
              .disabled(saving || reading)
          }
          tones
          if session.hasTwoNames { lettersRow }
          photoSlot
            .padding(.top, WSTokens.Space.md)
          if let failure {
            Text(failure)
              .role(WSTokens.Role.subhead)
              .foregroundStyle(WSTokens.Color.danger)
              .multilineTextAlignment(.center)
          }
        }
        .frame(maxWidth: .infinity)
        .padding(.horizontal, WSTokens.Space.sheetMargin)
        .padding(.top, WSTokens.Space.md)
        .padding(.bottom, WSTokens.Space.lg)
      }
      // iOS 26's edge effect under the bar had blurred the top of the preview, which read as cut.
      .bareScrollEdges()
      .scrollBounceBehavior(.basedOnSize)
      .navigationDestination(item: $adjusting) { item in
        AvatarCropper(image: item.image) { crop in use(item.image, crop: crop) }
      }
      .navigationTitle("Picture")
      .navigationBarTitleDisplayMode(.inline)
      .toolbar {
        ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
        ToolbarItem(placement: .confirmationAction) {
          if saving {
            ProgressView()
          } else {
            Button("Save", action: save).disabled(!canSave)
          }
        }
      }
    }
    // Full height, as the system's photo editors stand: at half, the photo slot fell under the
    // sheet's foot, and choosing a picture is a task, not a glance.
    .presentationDetents([.large])
    .interactiveDismissDisabled(saving)
    .onAppear {
      let start = session.profile?.avatarStyle ?? session.defaultAvatarStyle
      tone = start.tone
      // Both letters asked of a name that now has one word stand as the one.
      letters = session.hasTwoNames ? start.letters : .one
    }
    .onChange(of: picked) { _, item in
      if let item { read(item) }
    }
  }

  private var previewSize: CGFloat { WSTokens.Figure.card }

  /// The picture at its size, whole: its own frame holds the circle and the ring drawn inside it,
  /// so nothing round it cuts either.
  private var preview: some View {
    Group {
      if let photo {
        Image(uiImage: photo.image).resizable().scaledToFill()
      } else if showsArt {
        AvatarArt(style: style, letters: session.monogram(letters), size: previewSize)
      } else {
        let start = session.defaultAvatarStyle
        AvatarFace(
          url: session.profile?.pictureURL,
          style: start,
          letters: session.monogram(start.letters),
          size: previewSize
        )
      }
    }
    .frame(width: previewSize, height: previewSize)
    .clipShape(Circle())
    .overlay(Circle().strokeBorder(WSTokens.Color.hairline1, lineWidth: WSTokens.hairline))
    .overlay { if reading { ProgressView() } }
    .fixedSize()
    .animation(.easeOut(duration: WSTokens.Motion.settle), value: photo?.data)
    .accessibilityHidden(true)
  }

  /// The six tones, round swatches.
  private var tones: some View {
    HStack(spacing: WSTokens.Space.xs) {
      ForEach(AvatarTone.allCases) { option in
        swatch(chosen: showsArt && option == tone, label: option.name) {
          tone = option
        } content: {
          Circle().fill(option.color)
        }
      }
    }
  }

  /// The first letter, or the first and last, as chips; offered only where the name has both.
  private var lettersRow: some View {
    HStack(spacing: WSTokens.Space.xs) {
      Button("First") { chooseLetters(.one) }.chip(selected: showsArt && letters == .one)
      Button("First and last") { chooseLetters(.two) }.chip(selected: showsArt && letters == .two)
    }
  }

  /// A photo, apart from the made picture's choices: an empty slot to fill, a dashed hairline at
  /// the card's radius on the page with the glyph and the words at its center, picking from
  /// anywhere in it.
  private var photoSlot: some View {
    let shape = RoundedRectangle(cornerRadius: WSTokens.Radius.card, style: .continuous)
    // The label is a view of its own: the picker builds it outside the main actor, where the
    // text roles cannot be called.
    return PhotosPicker(selection: $picked, matching: .images) {
      PhotoSlotLabel()
        .frame(maxWidth: .infinity)
        .padding(.vertical, WSTokens.Space.lg)
        .overlay(
          shape.strokeBorder(
            WSTokens.Color.hairline2,
            style: StrokeStyle(lineWidth: WSTokens.hairline, dash: [WSTokens.Space.xs, WSTokens.Space.xs])
          )
        )
        .contentShape(shape)
    }
    .felt(.press)
    .buttonStyle(.plain)
    .disabled(saving || reading)
  }

  private func chooseLetters(_ option: AvatarLetters) {
    letters = option
    choose()
  }

  /// A round choice, as large as a hit where the row has room and smaller where it has not; the
  /// one chosen ringed in the first ink, as a chosen chip is marked, never the accent.
  private func swatch<Content: View>(
    chosen: Bool,
    label: LocalizedStringKey,
    action: @escaping () -> Void,
    @ViewBuilder content: () -> Content
  ) -> some View {
    Button {
      action()
      choose()
    } label: {
      content()
        .padding(chosen ? WSTokens.hairline * 4 : 0)
        .overlay(Circle().strokeBorder(chosen ? WSTokens.Color.ink1 : .clear, lineWidth: WSTokens.hairline * 2))
        .frame(maxWidth: WSTokens.Space.hit)
        .aspectRatio(1, contentMode: .fit)
        .contentShape(Circle())
    }
    .felt(.selection)
    .buttonStyle(.plain)
    .accessibilityLabel(label)
    .accessibilityAddTraits(chosen ? .isSelected : [])
  }

  /// A choice made: the preview turns to the made picture, and a photo picked is let go.
  private func choose() {
    making = true
    photo = nil
    failure = nil
  }

  /// Reads the photo picked, in whatever form the library holds it (HEIC among them), off the main
  /// thread, then opens the adjust step on it.
  private func read(_ item: PhotosPickerItem) {
    reading = true
    failure = nil
    Task {
      defer {
        reading = false
        // Let go so picking the same photo again is a change.
        picked = nil
      }
      guard let original = try? await item.loadTransferable(type: Data.self) else {
        failure = String(localized: "That photo could not be opened.")
        return
      }
      let image = await Task.detached(priority: .userInitiated) { AvatarPhoto.working(original) }.value
      guard let image else {
        failure = String(localized: "That photo could not be opened.")
        return
      }
      adjusting = Adjusting(image: image)
    }
  }

  /// The adjust step's Use Photo: back to the editor, and the square it kept made ready for upload,
  /// which the preview then shows.
  private func use(_ image: UIImage, crop: CGRect) {
    adjusting = nil
    reading = true
    failure = nil
    Task {
      defer { reading = false }
      let prepared = await Task.detached(priority: .userInitiated) { AvatarPhoto.jpeg(image, crop: crop) }.value
      guard let prepared, let shown = UIImage(data: prepared) else {
        failure = String(localized: "That photo could not be opened.")
        return
      }
      photo = Photo(image: shown, data: prepared)
    }
  }

  private func save() {
    saving = true
    failure = nil
    Task {
      do {
        if let photo {
          try await session.setAvatar(photo.data, kind: .jpeg, style: nil)
        } else {
          guard let data = renderArt() else { throw AvatarPhoto.Unreadable() }
          try await session.setAvatar(data, kind: .png, style: style)
        }
        saving = false
        dismiss()
      } catch {
        failure = String(localized: "Not saved. Try again.")
        saving = false
      }
    }
  }

  private func clear() {
    saving = true
    failure = nil
    Task {
      do {
        try await session.clearAvatar()
        saving = false
        dismiss()
      } catch {
        failure = String(localized: "Not saved. Try again.")
        saving = false
      }
    }
  }

  /// The made picture as a PNG at the upload's size, drawn in the light appearance's tones so the
  /// file is the same whichever appearance made it.
  private func renderArt() -> Data? {
    let renderer = ImageRenderer(
      content: AvatarArt(style: style, letters: session.monogram(letters), size: AvatarPhoto.side)
        .environment(\.colorScheme, .light)
    )
    renderer.scale = 1
    renderer.isOpaque = true
    return renderer.uiImage?.pngData()
  }
}

/// The photo slot's glyph and words, centered.
private struct PhotoSlotLabel: View {
  var body: some View {
    VStack(spacing: WSTokens.Space.xs) {
      Image(systemName: "photo").role(WSTokens.Role.heading)
      Text("Choose a photo").role(WSTokens.Role.label)
    }
    .foregroundStyle(WSTokens.Color.ink2)
  }
}

/// Move and Scale, as Contacts sets a photo: the photo in a square, dimmed outside the circle a
/// picture is shown in with a hairline round it, so what shows inside is what is kept. A drag
/// moves it, a pinch zooms it, from filling the circle (so no edge can show) to four times that,
/// and a double tap goes between filling and twice as close. The photo never leaves the square.
/// Use Photo hands back the square kept, in the image's pixels; Cancel goes back with nothing.
struct AvatarCropper: View {
  let image: UIImage
  let use: (CGRect) -> Void

  @Environment(\.dismiss) private var dismiss
  /// The zoom, 1 where the photo's short side fills the square.
  @State private var zoom: CGFloat = 1
  /// The photo's center from the square's, in the square's sides, so the crop does not hang on
  /// the size the square is drawn at.
  @State private var offset = CGSize.zero
  @GestureState private var pinch: CGFloat = 1
  @GestureState private var drag = CGSize.zero

  private static let maxZoom: CGFloat = 4
  private static let closeZoom: CGFloat = 2

  private var pixels: CGSize {
    guard let cg = image.cgImage else { return image.size }
    return CGSize(width: cg.width, height: cg.height)
  }

  private var shortSide: CGFloat { max(1, min(pixels.width, pixels.height)) }

  var body: some View {
    GeometryReader { proxy in
      let side = min(proxy.size.width, proxy.size.height)
      let liveZoom = Self.bounded(zoom * pinch)
      let liveOffset = clamped(
        CGSize(width: offset.width + drag.width / side, height: offset.height + drag.height / side),
        zoom: liveZoom
      )
      let scale = side * liveZoom / shortSide
      Image(uiImage: image)
        .resizable()
        .frame(width: pixels.width * scale, height: pixels.height * scale)
        .offset(x: liveOffset.width * side, y: liveOffset.height * side)
        .frame(width: side, height: side)
        .clipped()
        .overlay {
          CircleCutout()
            .fill(WSTokens.Color.sheetScrim, style: FillStyle(eoFill: true))
            .overlay(Circle().stroke(WSTokens.Color.mediaGlassHi, lineWidth: WSTokens.hairline))
            .allowsHitTesting(false)
        }
        .contentShape(Rectangle())
        .gesture(gestures(side: side))
        .onTapGesture(count: 2) {
          withAnimation(.easeOut(duration: WSTokens.Motion.settle)) {
            zoom = zoom > 1.01 ? 1 : Self.closeZoom
            offset = clamped(offset, zoom: zoom)
          }
        }
        .frame(width: proxy.size.width, height: proxy.size.height)
    }
    .padding(WSTokens.Space.pageMargin)
    .pageBackground()
    .accessibilityElement()
    .accessibilityLabel("Photo")
    .accessibilityAction(named: "Zoom in") { setZoom(zoom * 1.5) }
    .accessibilityAction(named: "Zoom out") { setZoom(zoom / 1.5) }
    .navigationTitle("Move and Scale")
    .navigationBarTitleDisplayMode(.inline)
    .navigationBarBackButtonHidden()
    .toolbar {
      ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
      ToolbarItem(placement: .confirmationAction) { Button("Use Photo") { use(crop) } }
    }
  }

  private func gestures(side: CGFloat) -> some Gesture {
    SimultaneousGesture(
      DragGesture()
        .updating($drag) { value, state, _ in state = value.translation }
        .onEnded { value in
          offset = clamped(
            CGSize(width: offset.width + value.translation.width / side, height: offset.height + value.translation.height / side),
            zoom: zoom
          )
        },
      MagnifyGesture()
        .updating($pinch) { value, state, _ in state = value.magnification }
        .onEnded { value in setZoom(zoom * value.magnification) }
    )
  }

  private func setZoom(_ value: CGFloat) {
    zoom = Self.bounded(value)
    offset = clamped(offset, zoom: zoom)
  }

  private static func bounded(_ value: CGFloat) -> CGFloat { min(max(value, 1), maxZoom) }

  /// The offset kept so the square stays inside the photo at a zoom: half of what the photo
  /// overhangs the square on each axis, in the square's sides.
  private func clamped(_ value: CGSize, zoom: CGFloat) -> CGSize {
    let limitX = max(0, (pixels.width * zoom / shortSide - 1) / 2)
    let limitY = max(0, (pixels.height * zoom / shortSide - 1) / 2)
    return CGSize(
      width: min(max(value.width, -limitX), limitX),
      height: min(max(value.height, -limitY), limitY)
    )
  }

  /// The square shown, in the image's pixels: the short side over the zoom, about the point the
  /// offset puts at the square's center.
  private var crop: CGRect {
    let kept = clamped(offset, zoom: zoom)
    let edge = shortSide / zoom
    let centerX = pixels.width / 2 - kept.width * edge
    let centerY = pixels.height / 2 - kept.height * edge
    return CGRect(x: centerX - edge / 2, y: centerY - edge / 2, width: edge, height: edge)
  }
}

/// The square with the circle inside it, for an even-odd fill that dims all but the circle.
private struct CircleCutout: Shape {
  func path(in rect: CGRect) -> Path {
    var path = Path(rect)
    path.addEllipse(in: rect)
    return path
  }
}

/// A picture made ready for the `avatars` bucket on the phone, as the bucket asks: the square the
/// person kept, 512 on a side, and encoded anew, which leaves the original's metadata behind (its
/// location among it).
enum AvatarPhoto {
  struct Unreadable: Error {}

  /// The side of every uploaded picture, in pixels.
  static let side: CGFloat = 512
  /// Under the bucket's 1 MiB limit with room to spare.
  private static let limit = 1_000_000

  /// The photo to move and scale, upright as its orientation says, or nil where it cannot be read.
  /// ImageIO decodes it already scaled, so a large photo is never held at full size: its short
  /// side at four times the upload's, which the closest zoom still fills at full resolution, never
  /// past the original, and its long side bounded for a panorama.
  static func working(_ data: Data) -> UIImage? {
    guard
      let source = CGImageSourceCreateWithData(data as CFData, [kCGImageSourceShouldCache: false] as CFDictionary),
      let properties = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any],
      let width = (properties[kCGImagePropertyPixelWidth] as? NSNumber)?.doubleValue,
      let height = (properties[kCGImagePropertyPixelHeight] as? NSNumber)?.doubleValue,
      width > 0, height > 0
    else { return nil }
    let long = max(width, height)
    let short = min(width, height)
    let target = Double(side) * 4
    let pixels = min(long, (target * long / short).rounded(.up), target * 3)
    let options: [CFString: Any] = [
      kCGImageSourceCreateThumbnailFromImageAlways: true,
      kCGImageSourceThumbnailMaxPixelSize: Int(pixels),
      kCGImageSourceCreateThumbnailWithTransform: true,
      kCGImageSourceShouldCacheImmediately: true,
    ]
    guard let scaled = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary) else { return nil }
    return UIImage(cgImage: scaled)
  }

  /// The square kept, in the working photo's pixels, as a JPEG at the upload's side, or nil where
  /// it cannot be made.
  static func jpeg(_ image: UIImage, crop: CGRect) -> Data? {
    guard let cg = image.cgImage else { return nil }
    let bounds = CGRect(x: 0, y: 0, width: cg.width, height: cg.height)
    let square = crop.integral.intersection(bounds)
    guard !square.isEmpty, let cropped = cg.cropping(to: square) else { return nil }

    let format = UIGraphicsImageRendererFormat()
    format.scale = 1
    format.opaque = true
    let canvas = CGRect(x: 0, y: 0, width: side, height: side)
    let rendered = UIGraphicsImageRenderer(size: canvas.size, format: format).image { context in
      // A JPEG has no transparency; a transparent picture's clear parts stand on white, not black.
      UIColor.white.setFill()
      context.fill(canvas)
      UIImage(cgImage: cropped).draw(in: canvas)
    }
    for quality in [0.85, 0.7, 0.55] {
      if let jpeg = rendered.jpegData(compressionQuality: quality), jpeg.count <= limit { return jpeg }
    }
    return nil
  }
}
