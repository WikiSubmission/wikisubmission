import Foundation
import Supabase

/// The one Supabase client: the database through PostgREST, Auth and Storage, as the website
/// reads them. Rows are decoded into the shapes in `Models.swift`, named as `packages/db` names
/// the tables.
enum Backend {
  static let client = SupabaseClient(
    supabaseURL: AppConfig.supabaseURL,
    supabaseKey: AppConfig.supabaseAnonKey,
    options: SupabaseClientOptions(
      auth: .init(emitLocalSessionAsInitialSession: true)
    )
  )

  /// The database as the public reads it, whoever is signed in: the anonymous key and no session.
  /// The people to reach for a community or a group are read through it, as the site reads them: a
  /// signed-in member's own role reads no contact, since the row holds a full name the public
  /// never sees, and the app signed in had shown no one to reach.
  static let reader = PostgrestClient(
    url: AppConfig.supabaseURL.appending(path: "rest/v1"),
    headers: ["apikey": AppConfig.supabaseAnonKey, "Authorization": "Bearer \(AppConfig.supabaseAnonKey)"],
    logger: nil
  )

  /// A file in a public bucket, as `${backend}/storage/v1/object/public/<bucket>/<path>`.
  static func publicURL(bucket: String, path: String) -> URL {
    AppConfig.supabaseURL.appending(path: "storage/v1/object/public/\(bucket)/\(path)")
  }
}
