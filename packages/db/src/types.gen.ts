
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {

  "public": {
          Tables: {
            "ai_allowance_resets": {
                  Row: {
                    "actor": string | null,"affected": number,"created_at": string,"everyone": boolean,"id": string,"target": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "actor"?: string | null,"affected": number,"created_at"?: string,"everyone": boolean,"id"?: string,"target"?: string | null
                  }
                  Update: {
                    "actor"?: string | null,"affected"?: number,"created_at"?: string,"everyone"?: boolean,"id"?: string,"target"?: string | null
                  }
                  Relationships: [

                  ]
                },"ai_chat_usage": {
                  Row: {
                    "active_deep": boolean,"active_request": string | null,"active_until": string | null,"burst_at": string,"burst_tokens": number,"day": string,"deeper": number,"messages": number,"subject": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "active_deep"?: boolean,"active_request"?: string | null,"active_until"?: string | null,"burst_at"?: string,"burst_tokens"?: number,"day": string,"deeper"?: number,"messages"?: number,"subject": string,"user_id"?: string | null
                  }
                  Update: {
                    "active_deep"?: boolean,"active_request"?: string | null,"active_until"?: string | null,"burst_at"?: string,"burst_tokens"?: number,"day"?: string,"deeper"?: number,"messages"?: number,"subject"?: string,"user_id"?: string | null
                  }
                  Relationships: [

                  ]
                },"ai_conversations": {
                  Row: {
                    "answering_request": string | null,"answering_until": string | null,"created_at": string,"id": string,"scope": string,"share_id": string | null,"shared_at": string | null,"shared_through": number | null,"title": string,"updated_at": string,"user_id": string | null,"work": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "answering_request"?: string | null,"answering_until"?: string | null,"created_at"?: string,"id": string,"scope"?: string,"share_id"?: string | null,"shared_at"?: string | null,"shared_through"?: number | null,"title": string,"updated_at"?: string,"user_id"?: string | null,"work"?: string | null
                  }
                  Update: {
                    "answering_request"?: string | null,"answering_until"?: string | null,"created_at"?: string,"id"?: string,"scope"?: string,"share_id"?: string | null,"shared_at"?: string | null,"shared_through"?: number | null,"title"?: string,"updated_at"?: string,"user_id"?: string | null,"work"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "ai_conversations_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ai_conversations_work_fkey"
      columns: ["work"]
isOneToOne: false
      referencedRelation: "library_catalog"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ai_conversations_work_fkey"
      columns: ["work"]
isOneToOne: false
      referencedRelation: "library_works"
      referencedColumns: ["id"]
    }
                  ]
                },"ai_documents": {
                  Row: {
                    "code": string,"content_hash": string,"enabled": boolean,"id": string,"indexed_at": string,"key": string,"last_error": string | null,"last_error_at": string | null,"library_work_id": string | null,"meta": NonNullable<Json>,"passage_count": number,"source_id": string,"title": string,"url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "code"?: string,"content_hash": string,"enabled"?: boolean,"id"?: string,"indexed_at"?: string,"key": string,"last_error"?: string | null,"last_error_at"?: string | null,"library_work_id"?: string | null,"meta"?: NonNullable<Json>,"passage_count"?: number,"source_id": string,"title": string,"url"?: string | null
                  }
                  Update: {
                    "code"?: string,"content_hash"?: string,"enabled"?: boolean,"id"?: string,"indexed_at"?: string,"key"?: string,"last_error"?: string | null,"last_error_at"?: string | null,"library_work_id"?: string | null,"meta"?: NonNullable<Json>,"passage_count"?: number,"source_id"?: string,"title"?: string,"url"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "ai_documents_library_work_id_fkey"
      columns: ["library_work_id"]
isOneToOne: false
      referencedRelation: "library_catalog"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ai_documents_library_work_id_fkey"
      columns: ["library_work_id"]
isOneToOne: false
      referencedRelation: "library_works"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ai_documents_source_id_fkey"
      columns: ["source_id"]
isOneToOne: false
      referencedRelation: "ai_source_summary"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ai_documents_source_id_fkey"
      columns: ["source_id"]
isOneToOne: false
      referencedRelation: "ai_sources"
      referencedColumns: ["id"]
    }
                  ]
                },"ai_limits": {
                  Row: {
                    "guest_messages": number,"guest_overviews": number,"guest_per_minute": number,"id": string,"member_deeper": number,"member_messages": number,"member_per_minute": number,"service_answers": number,"service_microdollars": number,"service_overview_microdollars": number,"service_searches": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "guest_messages"?: number,"guest_overviews"?: number,"guest_per_minute"?: number,"id"?: string,"member_deeper"?: number,"member_messages"?: number,"member_per_minute"?: number,"service_answers"?: number,"service_microdollars"?: number,"service_overview_microdollars"?: number,"service_searches"?: number,"updated_at"?: string
                  }
                  Update: {
                    "guest_messages"?: number,"guest_overviews"?: number,"guest_per_minute"?: number,"id"?: string,"member_deeper"?: number,"member_messages"?: number,"member_per_minute"?: number,"service_answers"?: number,"service_microdollars"?: number,"service_overview_microdollars"?: number,"service_searches"?: number,"updated_at"?: string
                  }
                  Relationships: [

                  ]
                },"ai_messages": {
                  Row: {
                    "conversation_id": string,"created_at": string,"id": string,"imported": boolean,"model": string | null,"protected": boolean,"request_id": string,"role": string,"seq": number,"sources": NonNullable<Json>,"status": string,"text": string
                  }
                  ComputedFields: never
                  Insert: {
                    "conversation_id": string,"created_at"?: string,"id"?: string,"imported"?: boolean,"model"?: string | null,"protected"?: boolean,"request_id": string,"role": string,"seq": number,"sources"?: NonNullable<Json>,"status"?: string,"text": string
                  }
                  Update: {
                    "conversation_id"?: string,"created_at"?: string,"id"?: string,"imported"?: boolean,"model"?: string | null,"protected"?: boolean,"request_id"?: string,"role"?: string,"seq"?: number,"sources"?: NonNullable<Json>,"status"?: string,"text"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ai_messages_conversation_id_fkey"
      columns: ["conversation_id"]
isOneToOne: false
      referencedRelation: "ai_conversations"
      referencedColumns: ["id"]
    }
                  ]
                },"ai_overview_usage": {
                  Row: {
                    "day": string,"overviews": number,"subject": string
                  }
                  ComputedFields: never
                  Insert: {
                    "day": string,"overviews"?: number,"subject": string
                  }
                  Update: {
                    "day"?: string,"overviews"?: number,"subject"?: string
                  }
                  Relationships: [

                  ]
                },"ai_passages": {
                  Row: {
                    "body": string,"content_hash": string,"context": string,"document_id": string,"embedding": string | null,"embedding_model": string | null,"id": string,"locator": string,"meta": NonNullable<Json>,"position": number,"quality": number,"search": unknown,"source_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"content_hash": string,"context"?: string,"document_id": string,"embedding"?: string | null,"embedding_model"?: string | null,"id"?: string,"locator"?: string,"meta"?: NonNullable<Json>,"position": number,"quality"?: number,"search"?: never,"source_id"?: string | null
                  }
                  Update: {
                    "body"?: string,"content_hash"?: string,"context"?: string,"document_id"?: string,"embedding"?: string | null,"embedding_model"?: string | null,"id"?: string,"locator"?: string,"meta"?: NonNullable<Json>,"position"?: number,"quality"?: number,"search"?: never,"source_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "ai_passages_document_id_fkey"
      columns: ["document_id"]
isOneToOne: false
      referencedRelation: "ai_documents"
      referencedColumns: ["id"]
    }
                  ]
                },"ai_position_evidence": {
                  Row: {
                    "checked_at": string,"id": string,"location": string,"part": number,"part_hash": string,"position_id": string,"quote": string,"state": string,"voice": string
                  }
                  ComputedFields: never
                  Insert: {
                    "checked_at"?: string,"id"?: string,"location"?: string,"part": number,"part_hash"?: string,"position_id": string,"quote": string,"state"?: string,"voice"?: string
                  }
                  Update: {
                    "checked_at"?: string,"id"?: string,"location"?: string,"part"?: number,"part_hash"?: string,"position_id"?: string,"quote"?: string,"state"?: string,"voice"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ai_position_evidence_position_id_fkey"
      columns: ["position_id"]
isOneToOne: false
      referencedRelation: "ai_positions"
      referencedColumns: ["id"]
    }
                  ]
                },"ai_position_topics": {
                  Row: {
                    "position_id": string,"topic_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "position_id": string,"topic_id": string
                  }
                  Update: {
                    "position_id"?: string,"topic_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ai_position_topics_position_id_fkey"
      columns: ["position_id"]
isOneToOne: false
      referencedRelation: "ai_positions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ai_position_topics_topic_id_fkey"
      columns: ["topic_id"]
isOneToOne: false
      referencedRelation: "library_topics"
      referencedColumns: ["id"]
    }
                  ]
                },"ai_position_vectors": {
                  Row: {
                    "embedded_at": string,"embedding": string,"embedding_model": string,"position_id": string,"statement_hash": string
                  }
                  ComputedFields: never
                  Insert: {
                    "embedded_at"?: string,"embedding": string,"embedding_model": string,"position_id": string,"statement_hash": string
                  }
                  Update: {
                    "embedded_at"?: string,"embedding"?: string,"embedding_model"?: string,"position_id"?: string,"statement_hash"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ai_position_vectors_position_id_fkey"
      columns: ["position_id"]
isOneToOne: true
      referencedRelation: "ai_positions"
      referencedColumns: ["id"]
    }
                  ]
                },"ai_positions": {
                  Row: {
                    "code": string,"created_at": string,"id": string,"model": string,"revision": number,"search": unknown,"state": string,"statement": string,"updated_at": string,"voice": string,"work_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code"?: string,"created_at"?: string,"id"?: string,"model"?: string,"revision"?: number,"search"?: never,"state"?: string,"statement": string,"updated_at"?: string,"voice"?: string,"work_id": string
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"id"?: string,"model"?: string,"revision"?: number,"search"?: never,"state"?: string,"statement"?: string,"updated_at"?: string,"voice"?: string,"work_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ai_positions_work_id_fkey"
      columns: ["work_id"]
isOneToOne: false
      referencedRelation: "library_catalog"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ai_positions_work_id_fkey"
      columns: ["work_id"]
isOneToOne: false
      referencedRelation: "library_works"
      referencedColumns: ["id"]
    }
                  ]
                },"ai_prompts": {
                  Row: {
                    "body": string,"id": string,"position": number,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string,"id": string,"position"?: number,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "body"?: string,"id"?: string,"position"?: number,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [

                  ]
                },"ai_runs": {
                  Row: {
                    "code": string,"detail": NonNullable<Json>,"documents_changed": number,"documents_failed": number,"documents_removed": number,"documents_seen": number,"error": string | null,"finished_at": string | null,"id": string,"ok": boolean,"passages_embedded": number,"positions_embedded": number,"sources": (string)[],"started_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code"?: string,"detail"?: NonNullable<Json>,"documents_changed"?: number,"documents_failed"?: number,"documents_removed"?: number,"documents_seen"?: number,"error"?: string | null,"finished_at"?: string | null,"id"?: string,"ok": boolean,"passages_embedded"?: number,"positions_embedded"?: number,"sources"?: (string)[],"started_at": string
                  }
                  Update: {
                    "code"?: string,"detail"?: NonNullable<Json>,"documents_changed"?: number,"documents_failed"?: number,"documents_removed"?: number,"documents_seen"?: number,"error"?: string | null,"finished_at"?: string | null,"id"?: string,"ok"?: boolean,"passages_embedded"?: number,"positions_embedded"?: number,"sources"?: (string)[],"started_at"?: string
                  }
                  Relationships: [

                  ]
                },"ai_service_usage": {
                  Row: {
                    "answers": number,"day": string,"guest_answers": number,"member_answers": number,"microdollars": number,"overview_microdollars": number,"overviews": number,"searches": number
                  }
                  ComputedFields: never
                  Insert: {
                    "answers"?: number,"day": string,"guest_answers"?: number,"member_answers"?: number,"microdollars"?: number,"overview_microdollars"?: number,"overviews"?: number,"searches"?: number
                  }
                  Update: {
                    "answers"?: number,"day"?: string,"guest_answers"?: number,"member_answers"?: number,"microdollars"?: number,"overview_microdollars"?: number,"overviews"?: number,"searches"?: number
                  }
                  Relationships: [

                  ]
                },"ai_sources": {
                  Row: {
                    "created_at": string,"description": string,"enabled": boolean,"id": string,"kind": string,"settings": NonNullable<Json>,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string,"enabled"?: boolean,"id": string,"kind": string,"settings"?: NonNullable<Json>,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"description"?: string,"enabled"?: boolean,"id"?: string,"kind"?: string,"settings"?: NonNullable<Json>,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [

                  ]
                },"ai_spend_reservations": {
                  Row: {
                    "day": string,"id": string,"microdollars": number,"pool": string,"settled": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "day": string,"id": string,"microdollars": number,"pool"?: string,"settled"?: boolean
                  }
                  Update: {
                    "day"?: string,"id"?: string,"microdollars"?: number,"pool"?: string,"settled"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "ai_spend_reservations_day_fkey"
      columns: ["day"]
isOneToOne: false
      referencedRelation: "ai_service_usage"
      referencedColumns: ["day"]
    }
                  ]
                },"ai_topic_entries": {
                  Row: {
                    "entry": string,"model": string,"positions": number,"revision": number,"state": string,"topic_id": string,"updated_at": string,"written_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "entry": string,"model": string,"positions"?: number,"revision"?: number,"state"?: string,"topic_id": string,"updated_at"?: string,"written_at"?: string
                  }
                  Update: {
                    "entry"?: string,"model"?: string,"positions"?: number,"revision"?: number,"state"?: string,"topic_id"?: string,"updated_at"?: string,"written_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ai_topic_entries_topic_id_fkey"
      columns: ["topic_id"]
isOneToOne: true
      referencedRelation: "library_topics"
      referencedColumns: ["id"]
    }
                  ]
                },"app_action_counts": {
                  Row: {
                    "activity": string,"day": string,"platform": string,"signed_in": number,"signed_out": number
                  }
                  ComputedFields: never
                  Insert: {
                    "activity": string,"day": string,"platform": string,"signed_in"?: number,"signed_out"?: number
                  }
                  Update: {
                    "activity"?: string,"day"?: string,"platform"?: string,"signed_in"?: number,"signed_out"?: number
                  }
                  Relationships: [

                  ]
                },"app_activity_counts": {
                  Row: {
                    "day": string,"gap": number,"platform": string,"signed_in": number,"signed_out": number
                  }
                  ComputedFields: never
                  Insert: {
                    "day": string,"gap": number,"platform": string,"signed_in"?: number,"signed_out"?: number
                  }
                  Update: {
                    "day"?: string,"gap"?: number,"platform"?: string,"signed_in"?: number,"signed_out"?: number
                  }
                  Relationships: [

                  ]
                },"avatar_removals": {
                  Row: {
                    "created_at": string,"path": string,"removed_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"path": string,"removed_at"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"path"?: string,"removed_at"?: string | null
                  }
                  Relationships: [

                  ]
                },"backup_runs": {
                  Row: {
                    "bytes": number,"copied_at": string | null,"finished_at": string,"id": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "bytes": number,"copied_at"?: string | null,"finished_at"?: string,"id"?: string,"name": string
                  }
                  Update: {
                    "bytes"?: number,"copied_at"?: string | null,"finished_at"?: string,"id"?: string,"name"?: string
                  }
                  Relationships: [

                  ]
                },"bookmarks": {
                  Row: {
                    "created_at": string,"id": string,"kind": string,"note": string,"ref": string,"tags": (string)[],"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"kind": string,"note"?: string,"ref": string,"tags"?: (string)[],"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"kind"?: string,"note"?: string,"ref"?: string,"tags"?: (string)[],"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "bookmarks_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"collaborators": {
                  Row: {
                    "added_at": string,"email": string | null,"id": string,"kind": string,"member": string | null,"subject": string
                  }
                  ComputedFields: never
                  Insert: {
                    "added_at"?: string,"email"?: string | null,"id"?: string,"kind": string,"member"?: string | null,"subject": string
                  }
                  Update: {
                    "added_at"?: string,"email"?: string | null,"id"?: string,"kind"?: string,"member"?: string | null,"subject"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "collaborators_member_fkey"
      columns: ["member"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"communities": {
                  Row: {
                    "address": string,"aliases": (string)[],"area": string,"country": string,"created_at": string,"description": string,"disclaimer": boolean,"id": string,"image_url": string,"latitude": number | null,"locality": string,"longitude": number | null,"name": string,"place_id": string,"position": number,"published": boolean,"region": string,"time_zone": string,"updated_at": string,"vicinity": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string,"aliases"?: (string)[],"area"?: string,"country"?: string,"created_at"?: string,"description"?: string,"disclaimer"?: boolean,"id": string,"image_url"?: string,"latitude"?: number | null,"locality"?: string,"longitude"?: number | null,"name": string,"place_id"?: string,"position"?: number,"published"?: boolean,"region"?: string,"time_zone"?: string,"updated_at"?: string,"vicinity"?: string
                  }
                  Update: {
                    "address"?: string,"aliases"?: (string)[],"area"?: string,"country"?: string,"created_at"?: string,"description"?: string,"disclaimer"?: boolean,"id"?: string,"image_url"?: string,"latitude"?: number | null,"locality"?: string,"longitude"?: number | null,"name"?: string,"place_id"?: string,"position"?: number,"published"?: boolean,"region"?: string,"time_zone"?: string,"updated_at"?: string,"vicinity"?: string
                  }
                  Relationships: [

                  ]
                },"community_areas": {
                  Row: {
                    "countries": (string)[],"id": string,"position": number,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "countries"?: (string)[],"id": string,"position"?: number,"title": string
                  }
                  Update: {
                    "countries"?: (string)[],"id"?: string,"position"?: number,"title"?: string
                  }
                  Relationships: [

                  ]
                },"community_contacts": {
                  Row: {
                    "community_id": string,"contact_id": string,"position": number
                  }
                  ComputedFields: never
                  Insert: {
                    "community_id": string,"contact_id": string,"position"?: number
                  }
                  Update: {
                    "community_id"?: string,"contact_id"?: string,"position"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "community_contacts_community_id_fkey"
      columns: ["community_id"]
isOneToOne: false
      referencedRelation: "communities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "community_contacts_contact_id_fkey"
      columns: ["contact_id"]
isOneToOne: false
      referencedRelation: "contacts"
      referencedColumns: ["id"]
    }
                  ]
                },"community_locations": {
                  Row: {
                    "community_id": string,"location_id": string,"position": number
                  }
                  ComputedFields: never
                  Insert: {
                    "community_id": string,"location_id": string,"position"?: number
                  }
                  Update: {
                    "community_id"?: string,"location_id"?: string,"position"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "community_locations_community_id_fkey"
      columns: ["community_id"]
isOneToOne: false
      referencedRelation: "communities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "community_locations_location_id_fkey"
      columns: ["location_id"]
isOneToOne: false
      referencedRelation: "locations"
      referencedColumns: ["id"]
    }
                  ]
                },"community_meetup_kinds": {
                  Row: {
                    "id": string,"position": number,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id": string,"position"?: number,"title": string
                  }
                  Update: {
                    "id"?: string,"position"?: number,"title"?: string
                  }
                  Relationships: [

                  ]
                },"community_meetups": {
                  Row: {
                    "code": string,"community_id": string,"created_at": string,"ends_at": string | null,"from_date": string | null,"id": string,"kind": string,"location_id": string | null,"name": string,"notes": string,"nth": number | null,"on_date": string | null,"position": number,"repeat": string,"starts_at": string,"sun": string | null,"sun_offset": number | null,"tags": (string)[],"updated_at": string,"url": string | null,"weekday": number
                  }
                  ComputedFields: never
                  Insert: {
                    "code"?: string,"community_id": string,"created_at"?: string,"ends_at"?: string | null,"from_date"?: string | null,"id"?: string,"kind"?: string,"location_id"?: string | null,"name"?: string,"notes"?: string,"nth"?: number | null,"on_date"?: string | null,"position"?: number,"repeat"?: string,"starts_at"?: string,"sun"?: string | null,"sun_offset"?: number | null,"tags"?: (string)[],"updated_at"?: string,"url"?: string | null,"weekday"?: number
                  }
                  Update: {
                    "code"?: string,"community_id"?: string,"created_at"?: string,"ends_at"?: string | null,"from_date"?: string | null,"id"?: string,"kind"?: string,"location_id"?: string | null,"name"?: string,"notes"?: string,"nth"?: number | null,"on_date"?: string | null,"position"?: number,"repeat"?: string,"starts_at"?: string,"sun"?: string | null,"sun_offset"?: number | null,"tags"?: (string)[],"updated_at"?: string,"url"?: string | null,"weekday"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "community_meetups_community_id_fkey"
      columns: ["community_id"]
isOneToOne: false
      referencedRelation: "communities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "community_meetups_location_id_fkey"
      columns: ["location_id"]
isOneToOne: false
      referencedRelation: "locations"
      referencedColumns: ["id"]
    }
                  ]
                },"community_vicinities": {
                  Row: {
                    "id": string,"image_url": string,"position": number,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id": string,"image_url"?: string,"position"?: number,"title": string
                  }
                  Update: {
                    "id"?: string,"image_url"?: string,"position"?: number,"title"?: string
                  }
                  Relationships: [

                  ]
                },"contacts": {
                  Row: {
                    "code": string,"created_at": string,"discord": string | null,"email": string | null,"id": string,"instagram": string | null,"name": string,"phone": string | null,"short_name": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code"?: string,"created_at"?: string,"discord"?: string | null,"email"?: string | null,"id"?: string,"instagram"?: string | null,"name": string,"phone"?: string | null,"short_name"?: never,"updated_at"?: string
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"discord"?: string | null,"email"?: string | null,"id"?: string,"instagram"?: string | null,"name"?: string,"phone"?: string | null,"short_name"?: never,"updated_at"?: string
                  }
                  Relationships: [

                  ]
                },"content_changes": {
                  Row: {
                    "actor": string | null,"actor_label": string | null,"actor_role": string,"changed_at": string,"column_name": string | null,"id": string,"new_value": Json | null,"old_value": Json | null,"operation": string,"row_key": NonNullable<Json>,"table_name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actor"?: string | null,"actor_label"?: string | null,"actor_role": string,"changed_at"?: string,"column_name"?: string | null,"id"?: string,"new_value"?: Json | null,"old_value"?: Json | null,"operation": string,"row_key": NonNullable<Json>,"table_name": string
                  }
                  Update: {
                    "actor"?: string | null,"actor_label"?: string | null,"actor_role"?: string,"changed_at"?: string,"column_name"?: string | null,"id"?: string,"new_value"?: Json | null,"old_value"?: Json | null,"operation"?: string,"row_key"?: NonNullable<Json>,"table_name"?: string
                  }
                  Relationships: [

                  ]
                },"content_revisions": {
                  Row: {
                    "revision": number,"table_name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "revision"?: number,"table_name": string
                  }
                  Update: {
                    "revision"?: number,"table_name"?: string
                  }
                  Relationships: [

                  ]
                },"contribution_events": {
                  Row: {
                    "actor": string | null,"concern": string,"created_at": string,"id": string,"kind": string,"note": string,"profile_id": string,"request_id": string | null,"scope": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actor"?: string | null,"concern": string,"created_at"?: string,"id"?: string,"kind": string,"note"?: string,"profile_id": string,"request_id"?: string | null,"scope"?: string
                  }
                  Update: {
                    "actor"?: string | null,"concern"?: string,"created_at"?: string,"id"?: string,"kind"?: string,"note"?: string,"profile_id"?: string,"request_id"?: string | null,"scope"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "contribution_events_actor_fkey"
      columns: ["actor"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "contribution_events_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "contribution_events_request_id_fkey"
      columns: ["request_id"]
isOneToOne: false
      referencedRelation: "contribution_requests"
      referencedColumns: ["id"]
    }
                  ]
                },"contribution_grants": {
                  Row: {
                    "concern": string,"created_at": string,"granted_by": string | null,"profile_id": string,"scope": string
                  }
                  ComputedFields: never
                  Insert: {
                    "concern": string,"created_at"?: string,"granted_by"?: string | null,"profile_id": string,"scope"?: string
                  }
                  Update: {
                    "concern"?: string,"created_at"?: string,"granted_by"?: string | null,"profile_id"?: string,"scope"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "contribution_grants_granted_by_fkey"
      columns: ["granted_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "contribution_grants_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"contribution_requests": {
                  Row: {
                    "answer": string,"concern": string,"created_at": string,"decided_at": string | null,"decided_by": string | null,"id": string,"note": string,"profile_id": string,"scope": string,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "answer"?: string,"concern": string,"created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"id"?: string,"note"?: string,"profile_id": string,"scope"?: string,"status"?: string
                  }
                  Update: {
                    "answer"?: string,"concern"?: string,"created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"id"?: string,"note"?: string,"profile_id"?: string,"scope"?: string,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "contribution_requests_decided_by_fkey"
      columns: ["decided_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "contribution_requests_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"document_signatures": {
                  Row: {
                    "document": string,"id": string,"mark": string | null,"signed_at": string,"signed_on": string | null,"signer": string,"version": string
                  }
                  ComputedFields: never
                  Insert: {
                    "document": string,"id"?: string,"mark"?: string | null,"signed_at"?: string,"signed_on"?: string | null,"signer": string,"version": string
                  }
                  Update: {
                    "document"?: string,"id"?: string,"mark"?: string | null,"signed_at"?: string,"signed_on"?: string | null,"signer"?: string,"version"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "document_signatures_signer_fkey"
      columns: ["signer"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"graphics_prompts": {
                  Row: {
                    "body": string,"id": string,"parent_id": string | null,"position": number,"size": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string,"id": string,"parent_id"?: string | null,"position"?: number,"size"?: string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "body"?: string,"id"?: string,"parent_id"?: string | null,"position"?: number,"size"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "graphics_prompts_parent_id_fkey"
      columns: ["parent_id"]
isOneToOne: false
      referencedRelation: "graphics_prompts"
      referencedColumns: ["id"]
    }
                  ]
                },"graphics_runs": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"image_path": string | null,"model": string,"prompt": string,"prompt_id": string,"size": string,"topic": string,"transparent": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"image_path"?: string | null,"model": string,"prompt": string,"prompt_id": string,"size": string,"topic": string,"transparent"?: boolean
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"image_path"?: string | null,"model"?: string,"prompt"?: string,"prompt_id"?: string,"size"?: string,"topic"?: string,"transparent"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "graphics_runs_prompt_id_fkey"
      columns: ["prompt_id"]
isOneToOne: false
      referencedRelation: "graphics_prompts"
      referencedColumns: ["id"]
    }
                  ]
                },"history_cleared": {
                  Row: {
                    "cleared_at": string,"id": string,"since": string | null,"user_id": string,"what": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cleared_at"?: string,"id"?: string,"since"?: string | null,"user_id": string,"what": string
                  }
                  Update: {
                    "cleared_at"?: string,"id"?: string,"since"?: string | null,"user_id"?: string,"what"?: string
                  }
                  Relationships: [

                  ]
                },"history_forgotten": {
                  Row: {
                    "forgotten_at": string,"id": string,"user_id": string,"what": string
                  }
                  ComputedFields: never
                  Insert: {
                    "forgotten_at"?: string,"id": string,"user_id": string,"what": string
                  }
                  Update: {
                    "forgotten_at"?: string,"id"?: string,"user_id"?: string,"what"?: string
                  }
                  Relationships: [

                  ]
                },"legacy_accounts": {
                  Row: {
                    "apple_sub": string | null,"bookmarks": NonNullable<Json>,"claimed_at": string | null,"claimed_by": string | null,"created_at": string,"email": string,"google_sub": string | null,"id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "apple_sub"?: string | null,"bookmarks"?: NonNullable<Json>,"claimed_at"?: string | null,"claimed_by"?: string | null,"created_at"?: string,"email": string,"google_sub"?: string | null,"id"?: string
                  }
                  Update: {
                    "apple_sub"?: string | null,"bookmarks"?: NonNullable<Json>,"claimed_at"?: string | null,"claimed_by"?: string | null,"created_at"?: string,"email"?: string,"google_sub"?: string | null,"id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "legacy_accounts_claimed_by_fkey"
      columns: ["claimed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"library_authors": {
                  Row: {
                    "code": string,"created_at": string,"id": string,"name": string,"revision": number,"slug": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code"?: string,"created_at"?: string,"id"?: string,"name": string,"revision"?: number,"slug": string
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"id"?: string,"name"?: string,"revision"?: number,"slug"?: string
                  }
                  Relationships: [

                  ]
                },"library_resources": {
                  Row: {
                    "code": string,"created_at": string,"extraction_error": string | null,"file_hash": string | null,"id": string,"kind": string,"label": string,"media_type": string | null,"size_bytes": number | null,"storage_path": string | null,"url": string | null,"work_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code"?: string,"created_at"?: string,"extraction_error"?: string | null,"file_hash"?: string | null,"id"?: string,"kind": string,"label"?: string,"media_type"?: string | null,"size_bytes"?: number | null,"storage_path"?: string | null,"url"?: string | null,"work_id": string
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"extraction_error"?: string | null,"file_hash"?: string | null,"id"?: string,"kind"?: string,"label"?: string,"media_type"?: string | null,"size_bytes"?: number | null,"storage_path"?: string | null,"url"?: string | null,"work_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "library_resources_work_id_fkey"
      columns: ["work_id"]
isOneToOne: false
      referencedRelation: "library_catalog"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "library_resources_work_id_fkey"
      columns: ["work_id"]
isOneToOne: false
      referencedRelation: "library_works"
      referencedColumns: ["id"]
    }
                  ]
                },"library_shelves": {
                  Row: {
                    "ai_enabled": boolean,"ai_weight": number | null,"card_line": string,"code": string,"created_at": string,"description": string,"id": string,"listed": boolean | null,"parent_id": string | null,"position": number,"revision": number,"slug": string,"sort": string,"title": string,"visibility": string
                  }
                  ComputedFields: never
                  Insert: {
                    "ai_enabled"?: boolean,"ai_weight"?: number | null,"card_line"?: string,"code"?: string,"created_at"?: string,"description"?: string,"id"?: string,"listed"?: never,"parent_id"?: string | null,"position"?: number,"revision"?: number,"slug": string,"sort"?: string,"title": string,"visibility"?: string
                  }
                  Update: {
                    "ai_enabled"?: boolean,"ai_weight"?: number | null,"card_line"?: string,"code"?: string,"created_at"?: string,"description"?: string,"id"?: string,"listed"?: never,"parent_id"?: string | null,"position"?: number,"revision"?: number,"slug"?: string,"sort"?: string,"title"?: string,"visibility"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "library_shelves_parent_id_fkey"
      columns: ["parent_id"]
isOneToOne: false
      referencedRelation: "library_shelves"
      referencedColumns: ["id"]
    }
                  ]
                },"library_text_parts": {
                  Row: {
                    "block": number | null,"body": string,"chapter": number | null,"end_seconds": number | null,"id": string,"location_kind": string,"meta": NonNullable<Json>,"page": string | null,"position": number,"speaker": string | null,"start_seconds": number | null,"verse": number | null,"work_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "block"?: number | null,"body": string,"chapter"?: number | null,"end_seconds"?: number | null,"id"?: string,"location_kind": string,"meta"?: NonNullable<Json>,"page"?: string | null,"position": number,"speaker"?: string | null,"start_seconds"?: number | null,"verse"?: number | null,"work_id": string
                  }
                  Update: {
                    "block"?: number | null,"body"?: string,"chapter"?: number | null,"end_seconds"?: number | null,"id"?: string,"location_kind"?: string,"meta"?: NonNullable<Json>,"page"?: string | null,"position"?: number,"speaker"?: string | null,"start_seconds"?: number | null,"verse"?: number | null,"work_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "library_text_parts_work_id_fkey"
      columns: ["work_id"]
isOneToOne: false
      referencedRelation: "library_catalog"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "library_text_parts_work_id_fkey"
      columns: ["work_id"]
isOneToOne: false
      referencedRelation: "library_works"
      referencedColumns: ["id"]
    }
                  ]
                },"library_topic_passages": {
                  Row: {
                    "position": number,"ref": string,"topic_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "position": number,"ref": string,"topic_id": string
                  }
                  Update: {
                    "position"?: number,"ref"?: string,"topic_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "library_topic_passages_topic_id_fkey"
      columns: ["topic_id"]
isOneToOne: false
      referencedRelation: "library_topics"
      referencedColumns: ["id"]
    }
                  ]
                },"library_topics": {
                  Row: {
                    "code": string,"id": string,"kind": string,"revision": number,"slug": string,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code"?: string,"id"?: string,"kind"?: string,"revision"?: number,"slug": string,"title": string
                  }
                  Update: {
                    "code"?: string,"id"?: string,"kind"?: string,"revision"?: number,"slug"?: string,"title"?: string
                  }
                  Relationships: [

                  ]
                },"library_work_authors": {
                  Row: {
                    "author_id": string,"position": number,"role": string,"work_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id": string,"position"?: number,"role"?: string,"work_id": string
                  }
                  Update: {
                    "author_id"?: string,"position"?: number,"role"?: string,"work_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "library_work_authors_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "library_authors"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "library_work_authors_work_id_fkey"
      columns: ["work_id"]
isOneToOne: false
      referencedRelation: "library_catalog"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "library_work_authors_work_id_fkey"
      columns: ["work_id"]
isOneToOne: false
      referencedRelation: "library_works"
      referencedColumns: ["id"]
    }
                  ]
                },"library_work_topics": {
                  Row: {
                    "topic_id": string,"work_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "topic_id": string,"work_id": string
                  }
                  Update: {
                    "topic_id"?: string,"work_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "library_work_topics_topic_id_fkey"
      columns: ["topic_id"]
isOneToOne: false
      referencedRelation: "library_topics"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "library_work_topics_work_id_fkey"
      columns: ["work_id"]
isOneToOne: false
      referencedRelation: "library_catalog"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "library_work_topics_work_id_fkey"
      columns: ["work_id"]
isOneToOne: false
      referencedRelation: "library_works"
      referencedColumns: ["id"]
    }
                  ]
                },"library_works": {
                  Row: {
                    "access": string,"ai_allowed": boolean,"ai_preface": string,"attention": string | null,"authority": string,"code": string,"created_at": string,"description": string,"domain_ref": Json | null,"format": string,"id": string,"import_hash": string | null,"meta": NonNullable<Json>,"position": number | null,"published_on": string | null,"publisher": string,"revision": number,"shelf_id": string,"slug": string,"source_id": string,"source_key": string,"status": string,"title": string,"updated_at": string,"was_live": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "access"?: string,"ai_allowed"?: boolean,"ai_preface"?: string,"attention"?: string | null,"authority"?: string,"code"?: string,"created_at"?: string,"description"?: string,"domain_ref"?: Json | null,"format": string,"id"?: string,"import_hash"?: string | null,"meta"?: NonNullable<Json>,"position"?: number | null,"published_on"?: string | null,"publisher"?: string,"revision"?: number,"shelf_id": string,"slug": string,"source_id": string,"source_key": string,"status"?: string,"title": string,"updated_at"?: string,"was_live"?: boolean
                  }
                  Update: {
                    "access"?: string,"ai_allowed"?: boolean,"ai_preface"?: string,"attention"?: string | null,"authority"?: string,"code"?: string,"created_at"?: string,"description"?: string,"domain_ref"?: Json | null,"format"?: string,"id"?: string,"import_hash"?: string | null,"meta"?: NonNullable<Json>,"position"?: number | null,"published_on"?: string | null,"publisher"?: string,"revision"?: number,"shelf_id"?: string,"slug"?: string,"source_id"?: string,"source_key"?: string,"status"?: string,"title"?: string,"updated_at"?: string,"was_live"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "library_works_shelf_id_fkey"
      columns: ["shelf_id"]
isOneToOne: false
      referencedRelation: "library_shelves"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "library_works_source_id_fkey"
      columns: ["source_id"]
isOneToOne: false
      referencedRelation: "ai_source_summary"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "library_works_source_id_fkey"
      columns: ["source_id"]
isOneToOne: false
      referencedRelation: "ai_sources"
      referencedColumns: ["id"]
    }
                  ]
                },"locations": {
                  Row: {
                    "address": string,"approximate": boolean,"code": string,"created_at": string,"email": string | null,"id": string,"instagram": string | null,"latitude": number | null,"longitude": number | null,"name": string,"notes": string,"phone": string | null,"place_id": string,"updated_at": string,"website": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string,"approximate"?: boolean,"code"?: string,"created_at"?: string,"email"?: string | null,"id"?: string,"instagram"?: string | null,"latitude"?: number | null,"longitude"?: number | null,"name": string,"notes"?: string,"phone"?: string | null,"place_id"?: string,"updated_at"?: string,"website"?: string | null
                  }
                  Update: {
                    "address"?: string,"approximate"?: boolean,"code"?: string,"created_at"?: string,"email"?: string | null,"id"?: string,"instagram"?: string | null,"latitude"?: number | null,"longitude"?: number | null,"name"?: string,"notes"?: string,"phone"?: string | null,"place_id"?: string,"updated_at"?: string,"website"?: string | null
                  }
                  Relationships: [

                  ]
                },"media": {
                  Row: {
                    "category": string,"id": number,"start_timestamp": string,"title": string,"transcript": string,"youtube_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "category": string,"id": number,"start_timestamp": string,"title": string,"transcript": string,"youtube_id": string
                  }
                  Update: {
                    "category"?: string,"id"?: number,"start_timestamp"?: string,"title"?: string,"transcript"?: string,"youtube_id"?: string
                  }
                  Relationships: [

                  ]
                },"music_artists": {
                  Row: {
                    "bio": string,"code": string,"created_at": string,"id": string,"image_path": string | null,"name": string,"position": number,"slug": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "bio"?: string,"code"?: string,"created_at"?: string,"id"?: string,"image_path"?: string | null,"name": string,"position"?: number,"slug": string,"updated_at"?: string
                  }
                  Update: {
                    "bio"?: string,"code"?: string,"created_at"?: string,"id"?: string,"image_path"?: string | null,"name"?: string,"position"?: number,"slug"?: string,"updated_at"?: string
                  }
                  Relationships: [

                  ]
                },"music_covers": {
                  Row: {
                    "created_at": string,"id": string,"model": string,"note": string,"path": string,"subject": string,"track_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"model": string,"note"?: string,"path": string,"subject": string,"track_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"model"?: string,"note"?: string,"path"?: string,"subject"?: string,"track_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "music_covers_track_id_fkey"
      columns: ["track_id"]
isOneToOne: false
      referencedRelation: "music_tracks"
      referencedColumns: ["id"]
    }
                  ]
                },"music_favorites": {
                  Row: {
                    "created_at": string,"track_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"track_id": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"track_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "music_favorites_track_id_fkey"
      columns: ["track_id"]
isOneToOne: false
      referencedRelation: "music_tracks"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "music_favorites_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"music_genres": {
                  Row: {
                    "code": string,"created_at": string,"id": string,"name": string,"position": number,"slug": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code"?: string,"created_at"?: string,"id"?: string,"name": string,"position"?: number,"slug": string,"updated_at"?: string
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"id"?: string,"name"?: string,"position"?: number,"slug"?: string,"updated_at"?: string
                  }
                  Relationships: [

                  ]
                },"music_jobs": {
                  Row: {
                    "audio_path": string | null,"cost_usd": number,"created_at": string,"detail": string,"finished_at": string | null,"id": string,"kind": string,"note": string,"requested_by": string | null,"seconds": number,"sound_id": string | null,"started_at": string | null,"status": string,"take_id": string | null,"takes": number,"track_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "audio_path"?: string | null,"cost_usd"?: number,"created_at"?: string,"detail"?: string,"finished_at"?: string | null,"id"?: string,"kind": string,"note"?: string,"requested_by"?: string | null,"seconds"?: number,"sound_id"?: string | null,"started_at"?: string | null,"status"?: string,"take_id"?: string | null,"takes"?: number,"track_id"?: string | null
                  }
                  Update: {
                    "audio_path"?: string | null,"cost_usd"?: number,"created_at"?: string,"detail"?: string,"finished_at"?: string | null,"id"?: string,"kind"?: string,"note"?: string,"requested_by"?: string | null,"seconds"?: number,"sound_id"?: string | null,"started_at"?: string | null,"status"?: string,"take_id"?: string | null,"takes"?: number,"track_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "music_jobs_sound_id_fkey"
      columns: ["sound_id"]
isOneToOne: false
      referencedRelation: "music_sounds"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "music_jobs_take_id_fkey"
      columns: ["take_id"]
isOneToOne: false
      referencedRelation: "music_takes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "music_jobs_track_id_fkey"
      columns: ["track_id"]
isOneToOne: false
      referencedRelation: "music_tracks"
      referencedColumns: ["id"]
    }
                  ]
                },"music_pieces": {
                  Row: {
                    "brief": string,"created_at": string,"created_by": string | null,"passage_from": string | null,"passage_to": string | null,"said": string,"sample_id": string | null,"score": Json | null,"seconds": number | null,"sound_id": string | null,"sung": boolean | null,"take_id": string | null,"titled": string | null,"track_id": string,"updated_at": string,"voice": string | null,"words": string
                  }
                  ComputedFields: never
                  Insert: {
                    "brief"?: string,"created_at"?: string,"created_by"?: string | null,"passage_from"?: string | null,"passage_to"?: string | null,"said": string,"sample_id"?: string | null,"score"?: Json | null,"seconds"?: number | null,"sound_id"?: string | null,"sung"?: boolean | null,"take_id"?: string | null,"titled"?: string | null,"track_id": string,"updated_at"?: string,"voice"?: string | null,"words"?: string
                  }
                  Update: {
                    "brief"?: string,"created_at"?: string,"created_by"?: string | null,"passage_from"?: string | null,"passage_to"?: string | null,"said"?: string,"sample_id"?: string | null,"score"?: Json | null,"seconds"?: number | null,"sound_id"?: string | null,"sung"?: boolean | null,"take_id"?: string | null,"titled"?: string | null,"track_id"?: string,"updated_at"?: string,"voice"?: string | null,"words"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "music_pieces_passage_from_fkey"
      columns: ["passage_from"]
isOneToOne: false
      referencedRelation: "quran_verses"
      referencedColumns: ["verse_id"]
    },{
      foreignKeyName: "music_pieces_passage_to_fkey"
      columns: ["passage_to"]
isOneToOne: false
      referencedRelation: "quran_verses"
      referencedColumns: ["verse_id"]
    },{
      foreignKeyName: "music_pieces_sample_id_fkey"
      columns: ["sample_id"]
isOneToOne: false
      referencedRelation: "music_samples"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "music_pieces_sound_id_fkey"
      columns: ["sound_id"]
isOneToOne: false
      referencedRelation: "music_sounds"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "music_pieces_take_fkey"
      columns: ["take_id"]
isOneToOne: false
      referencedRelation: "music_takes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "music_pieces_track_id_fkey"
      columns: ["track_id"]
isOneToOne: true
      referencedRelation: "music_tracks"
      referencedColumns: ["id"]
    }
                  ]
                },"music_samples": {
                  Row: {
                    "added": boolean,"audio_path": string,"created_at": string,"id": string,"kept": boolean,"let_go": boolean,"model": string,"note": string,"peaks": (number)[],"plan": Json | null,"seconds": number,"song_id": string | null,"sound_id": string,"styles": (string)[]
                  }
                  ComputedFields: never
                  Insert: {
                    "added"?: boolean,"audio_path": string,"created_at"?: string,"id"?: string,"kept"?: boolean,"let_go"?: boolean,"model": string,"note"?: string,"peaks"?: (number)[],"plan"?: Json | null,"seconds": number,"song_id"?: string | null,"sound_id": string,"styles"?: (string)[]
                  }
                  Update: {
                    "added"?: boolean,"audio_path"?: string,"created_at"?: string,"id"?: string,"kept"?: boolean,"let_go"?: boolean,"model"?: string,"note"?: string,"peaks"?: (number)[],"plan"?: Json | null,"seconds"?: number,"song_id"?: string | null,"sound_id"?: string,"styles"?: (string)[]
                  }
                  Relationships: [
                    {
      foreignKeyName: "music_samples_sound_id_fkey"
      columns: ["sound_id"]
isOneToOne: false
      referencedRelation: "music_sounds"
      referencedColumns: ["id"]
    }
                  ]
                },"music_sounds": {
                  Row: {
                    "artist": string,"code": string,"created_at": string,"description": string,"id": string,"look": string,"pattern": string,"picture_path": string | null,"refused": (string)[],"tempo_high": number,"tempo_low": number,"tone": string,"updated_at": string,"wanted": (string)[],"work": string
                  }
                  ComputedFields: never
                  Insert: {
                    "artist": string,"code"?: string,"created_at"?: string,"description"?: string,"id"?: string,"look"?: string,"pattern"?: string,"picture_path"?: string | null,"refused"?: (string)[],"tempo_high"?: number,"tempo_low"?: number,"tone"?: string,"updated_at"?: string,"wanted"?: (string)[],"work"?: string
                  }
                  Update: {
                    "artist"?: string,"code"?: string,"created_at"?: string,"description"?: string,"id"?: string,"look"?: string,"pattern"?: string,"picture_path"?: string | null,"refused"?: (string)[],"tempo_high"?: number,"tempo_low"?: number,"tone"?: string,"updated_at"?: string,"wanted"?: (string)[],"work"?: string
                  }
                  Relationships: [

                  ]
                },"music_studio": {
                  Row: {
                    "id": boolean,"monthly_dollars": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: boolean,"monthly_dollars"?: number,"updated_at"?: string
                  }
                  Update: {
                    "id"?: boolean,"monthly_dollars"?: number,"updated_at"?: string
                  }
                  Relationships: [

                  ]
                },"music_takes": {
                  Row: {
                    "audio_path": string,"created_at": string,"from_take": string | null,"id": string,"let_go": boolean,"model": string,"note": string,"peaks": (number)[],"plan": NonNullable<Json>,"score": NonNullable<Json>,"seconds": number,"song_id": string | null,"track_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "audio_path": string,"created_at"?: string,"from_take"?: string | null,"id"?: string,"let_go"?: boolean,"model": string,"note"?: string,"peaks"?: (number)[],"plan": NonNullable<Json>,"score": NonNullable<Json>,"seconds": number,"song_id"?: string | null,"track_id": string
                  }
                  Update: {
                    "audio_path"?: string,"created_at"?: string,"from_take"?: string | null,"id"?: string,"let_go"?: boolean,"model"?: string,"note"?: string,"peaks"?: (number)[],"plan"?: NonNullable<Json>,"score"?: NonNullable<Json>,"seconds"?: number,"song_id"?: string | null,"track_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "music_takes_from_take_fkey"
      columns: ["from_take"]
isOneToOne: false
      referencedRelation: "music_takes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "music_takes_track_id_fkey"
      columns: ["track_id"]
isOneToOne: false
      referencedRelation: "music_pieces"
      referencedColumns: ["track_id"]
    }
                  ]
                },"music_track_artists": {
                  Row: {
                    "artist_id": string,"position": number,"track_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "artist_id": string,"position": number,"track_id": string
                  }
                  Update: {
                    "artist_id"?: string,"position"?: number,"track_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "music_track_artists_artist_id_fkey"
      columns: ["artist_id"]
isOneToOne: false
      referencedRelation: "music_artists"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "music_track_artists_track_id_fkey"
      columns: ["track_id"]
isOneToOne: false
      referencedRelation: "music_tracks"
      referencedColumns: ["id"]
    }
                  ]
                },"music_tracks": {
                  Row: {
                    "audio_path": string | null,"code": string,"cover_path": string | null,"created_at": string,"duration": number | null,"featured": boolean,"former_slugs": (string)[],"genre_id": string | null,"id": string,"lyrics": string,"published": boolean,"released": string | null,"rights": string | null,"rights_note": string,"slug": string,"title": string,"updated_at": string,"was_live": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "audio_path"?: string | null,"code"?: string,"cover_path"?: string | null,"created_at"?: string,"duration"?: number | null,"featured"?: boolean,"former_slugs"?: (string)[],"genre_id"?: string | null,"id"?: string,"lyrics"?: string,"published"?: boolean,"released"?: string | null,"rights"?: string | null,"rights_note"?: string,"slug": string,"title": string,"updated_at"?: string,"was_live"?: boolean
                  }
                  Update: {
                    "audio_path"?: string | null,"code"?: string,"cover_path"?: string | null,"created_at"?: string,"duration"?: number | null,"featured"?: boolean,"former_slugs"?: (string)[],"genre_id"?: string | null,"id"?: string,"lyrics"?: string,"published"?: boolean,"released"?: string | null,"rights"?: string | null,"rights_note"?: string,"slug"?: string,"title"?: string,"updated_at"?: string,"was_live"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "music_tracks_genre_id_fkey"
      columns: ["genre_id"]
isOneToOne: false
      referencedRelation: "music_genres"
      referencedColumns: ["id"]
    }
                  ]
                },"newsletters": {
                  Row: {
                    "content": string | null,"id": number,"month": string,"page": number,"year": number
                  }
                  ComputedFields: never
                  Insert: {
                    "content"?: string | null,"id": number,"month": string,"page": number,"year": number
                  }
                  Update: {
                    "content"?: string | null,"id"?: number,"month"?: string,"page"?: number,"year"?: number
                  }
                  Relationships: [

                  ]
                },"notices": {
                  Row: {
                    "action_href": string | null,"action_label": string | null,"audience": NonNullable<Json>,"body": string,"code": string,"created_at": string,"dismissible": boolean,"ends_at": string | null,"id": string,"priority": string,"published": boolean,"starts_at": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action_href"?: string | null,"action_label"?: string | null,"audience"?: NonNullable<Json>,"body"?: string,"code"?: string,"created_at"?: string,"dismissible"?: boolean,"ends_at"?: string | null,"id"?: string,"priority"?: string,"published"?: boolean,"starts_at"?: string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "action_href"?: string | null,"action_label"?: string | null,"audience"?: NonNullable<Json>,"body"?: string,"code"?: string,"created_at"?: string,"dismissible"?: boolean,"ends_at"?: string | null,"id"?: string,"priority"?: string,"published"?: boolean,"starts_at"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [

                  ]
                },"notification_announcements": {
                  Row: {
                    "action_href": string | null,"action_label": string | null,"audience": NonNullable<Json>,"body": string,"by_email": boolean,"by_push": boolean,"email_action_href": string | null,"email_action_label": string | null,"email_body": string | null,"email_subject": string | null,"email_title": string | null,"id": string,"published_at": string,"request_id": string | null,"title": string,"withdrawn_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "action_href"?: string | null,"action_label"?: string | null,"audience"?: NonNullable<Json>,"body": string,"by_email"?: boolean,"by_push"?: boolean,"email_action_href"?: string | null,"email_action_label"?: string | null,"email_body"?: string | null,"email_subject"?: string | null,"email_title"?: string | null,"id"?: string,"published_at"?: string,"request_id"?: string | null,"title": string,"withdrawn_at"?: string | null
                  }
                  Update: {
                    "action_href"?: string | null,"action_label"?: string | null,"audience"?: NonNullable<Json>,"body"?: string,"by_email"?: boolean,"by_push"?: boolean,"email_action_href"?: string | null,"email_action_label"?: string | null,"email_body"?: string | null,"email_subject"?: string | null,"email_title"?: string | null,"id"?: string,"published_at"?: string,"request_id"?: string | null,"title"?: string,"withdrawn_at"?: string | null
                  }
                  Relationships: [

                  ]
                },"notification_deliveries": {
                  Row: {
                    "attempts": number,"claimed_at": string | null,"created_at": string,"device_id": string,"due_at": string,"expires_at": string,"id": string,"key": string,"last_error": string | null,"next_attempt_at": string | null,"owned_since": string | null,"payload": Json | null,"sent_at": string | null,"status": string,"stream": string,"test": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"claimed_at"?: string | null,"created_at"?: string,"device_id": string,"due_at": string,"expires_at": string,"id"?: string,"key": string,"last_error"?: string | null,"next_attempt_at"?: string | null,"owned_since"?: string | null,"payload"?: Json | null,"sent_at"?: string | null,"status"?: string,"stream": string,"test"?: boolean
                  }
                  Update: {
                    "attempts"?: number,"claimed_at"?: string | null,"created_at"?: string,"device_id"?: string,"due_at"?: string,"expires_at"?: string,"id"?: string,"key"?: string,"last_error"?: string | null,"next_attempt_at"?: string | null,"owned_since"?: string | null,"payload"?: Json | null,"sent_at"?: string | null,"status"?: string,"stream"?: string,"test"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "notification_deliveries_device_id_fkey"
      columns: ["device_id"]
isOneToOne: false
      referencedRelation: "notification_devices"
      referencedColumns: ["id"]
    }
                  ]
                },"notification_devices": {
                  Row: {
                    "address": string,"app_version": string | null,"created_at": string,"disabled_at": string | null,"disabled_reason": string | null,"enabled": boolean,"environment": string | null,"hour12": boolean,"id": string,"keys": Json | null,"kind": string,"label": string,"latitude": number | null,"locale": string | null,"longitude": number | null,"owned_since": string,"place_label": string | null,"plan_hash": string | null,"secret_hash": string,"seen_at": string,"settings": NonNullable<Json>,"time_zone": string | null,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "address": string,"app_version"?: string | null,"created_at"?: string,"disabled_at"?: string | null,"disabled_reason"?: string | null,"enabled"?: boolean,"environment"?: string | null,"hour12"?: boolean,"id"?: string,"keys"?: Json | null,"kind": string,"label": string,"latitude"?: number | null,"locale"?: string | null,"longitude"?: number | null,"owned_since"?: string,"place_label"?: string | null,"plan_hash"?: string | null,"secret_hash": string,"seen_at"?: string,"settings"?: NonNullable<Json>,"time_zone"?: string | null,"user_id"?: string | null
                  }
                  Update: {
                    "address"?: string,"app_version"?: string | null,"created_at"?: string,"disabled_at"?: string | null,"disabled_reason"?: string | null,"enabled"?: boolean,"environment"?: string | null,"hour12"?: boolean,"id"?: string,"keys"?: Json | null,"kind"?: string,"label"?: string,"latitude"?: number | null,"locale"?: string | null,"longitude"?: number | null,"owned_since"?: string,"place_label"?: string | null,"plan_hash"?: string | null,"secret_hash"?: string,"seen_at"?: string,"settings"?: NonNullable<Json>,"time_zone"?: string | null,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "notification_devices_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"notification_emails": {
                  Row: {
                    "announcement_id": string | null,"body": string | null,"created_at": string,"day": string | null,"error": string | null,"id": string,"key": string | null,"message_id": string | null,"sent_at": string | null,"status": string,"subject": string | null,"title": string | null,"unsubscribe_hash": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "announcement_id"?: string | null,"body"?: string | null,"created_at"?: string,"day"?: string | null,"error"?: string | null,"id"?: string,"key"?: string | null,"message_id"?: string | null,"sent_at"?: string | null,"status": string,"subject"?: string | null,"title"?: string | null,"unsubscribe_hash": string,"user_id": string
                  }
                  Update: {
                    "announcement_id"?: string | null,"body"?: string | null,"created_at"?: string,"day"?: string | null,"error"?: string | null,"id"?: string,"key"?: string | null,"message_id"?: string | null,"sent_at"?: string | null,"status"?: string,"subject"?: string | null,"title"?: string | null,"unsubscribe_hash"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notification_emails_announcement_id_fkey"
      columns: ["announcement_id"]
isOneToOne: false
      referencedRelation: "notification_announcements"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notification_emails_message_id_fkey"
      columns: ["message_id"]
isOneToOne: false
      referencedRelation: "notification_messages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notification_emails_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"notification_messages": {
                  Row: {
                    "body": string,"created_at": string,"id": string,"path": string | null,"stream": string,"title": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string,"created_at"?: string,"id"?: string,"path"?: string | null,"stream": string,"title": string,"user_id": string
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"id"?: string,"path"?: string | null,"stream"?: string,"title"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notification_messages_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"notification_runs": {
                  Row: {
                    "disabled": number,"error": string | null,"failed": number,"finished_at": string,"id": string,"missed": number,"ok": boolean,"planned": number,"retried": number,"sent": number,"started_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "disabled"?: number,"error"?: string | null,"failed"?: number,"finished_at"?: string,"id"?: string,"missed"?: number,"ok": boolean,"planned"?: number,"retried"?: number,"sent"?: number,"started_at": string
                  }
                  Update: {
                    "disabled"?: number,"error"?: string | null,"failed"?: number,"finished_at"?: string,"id"?: string,"missed"?: number,"ok"?: boolean,"planned"?: number,"retried"?: number,"sent"?: number,"started_at"?: string
                  }
                  Relationships: [

                  ]
                },"notification_templates": {
                  Row: {
                    "body": string | null,"due": string | null,"due_title": string | null,"friday_greeting": string | null,"stream": string,"title": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string | null,"due"?: string | null,"due_title"?: string | null,"friday_greeting"?: string | null,"stream": string,"title"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "body"?: string | null,"due"?: string | null,"due_title"?: string | null,"friday_greeting"?: string | null,"stream"?: string,"title"?: string | null,"updated_at"?: string
                  }
                  Relationships: [

                  ]
                },"notification_worker": {
                  Row: {
                    "dry_run": boolean,"id": string,"loops": NonNullable<Json>,"seen_at": string,"senders": (string)[],"started_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "dry_run"?: boolean,"id"?: string,"loops"?: NonNullable<Json>,"seen_at"?: string,"senders"?: (string)[],"started_at": string
                  }
                  Update: {
                    "dry_run"?: boolean,"id"?: string,"loops"?: NonNullable<Json>,"seen_at"?: string,"senders"?: (string)[],"started_at"?: string
                  }
                  Relationships: [

                  ]
                },"online_communities": {
                  Row: {
                    "access": string,"community_id": string | null,"created_at": string,"description": string,"disclaimer": boolean,"id": string,"name": string,"platform": string,"position": number,"published": boolean,"tags": (string)[],"updated_at": string,"url": string
                  }
                  ComputedFields: never
                  Insert: {
                    "access"?: string,"community_id"?: string | null,"created_at"?: string,"description"?: string,"disclaimer"?: boolean,"id": string,"name": string,"platform": string,"position"?: number,"published"?: boolean,"tags"?: (string)[],"updated_at"?: string,"url": string
                  }
                  Update: {
                    "access"?: string,"community_id"?: string | null,"created_at"?: string,"description"?: string,"disclaimer"?: boolean,"id"?: string,"name"?: string,"platform"?: string,"position"?: number,"published"?: boolean,"tags"?: (string)[],"updated_at"?: string,"url"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "online_communities_community_id_fkey"
      columns: ["community_id"]
isOneToOne: false
      referencedRelation: "communities"
      referencedColumns: ["id"]
    }
                  ]
                },"online_community_contacts": {
                  Row: {
                    "contact_id": string,"online_id": string,"position": number
                  }
                  ComputedFields: never
                  Insert: {
                    "contact_id": string,"online_id": string,"position"?: number
                  }
                  Update: {
                    "contact_id"?: string,"online_id"?: string,"position"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "online_community_contacts_contact_id_fkey"
      columns: ["contact_id"]
isOneToOne: false
      referencedRelation: "contacts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "online_community_contacts_online_id_fkey"
      columns: ["online_id"]
isOneToOne: false
      referencedRelation: "online_communities"
      referencedColumns: ["id"]
    }
                  ]
                },"practice_places": {
                  Row: {
                    "label": string,"latitude": number,"longitude": number,"time_zone": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "label": string,"latitude": number,"longitude": number,"time_zone": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "label"?: string,"latitude"?: number,"longitude"?: number,"time_zone"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "practice_places_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"prayer_marks": {
                  Row: {
                    "day": string,"marked_at": string,"prayer": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "day": string,"marked_at"?: string,"prayer": number,"user_id": string
                  }
                  Update: {
                    "day"?: string,"marked_at"?: string,"prayer"?: number,"user_id"?: string
                  }
                  Relationships: [

                  ]
                },"preferences": {
                  Row: {
                    "key": string,"updated_at": string,"user_id": string,"value": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "key": string,"updated_at"?: string,"user_id": string,"value": NonNullable<Json>
                  }
                  Update: {
                    "key"?: string,"updated_at"?: string,"user_id"?: string,"value"?: NonNullable<Json>
                  }
                  Relationships: [
                    {
      foreignKeyName: "preferences_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "avatar_path": string | null,"avatar_style": Json | null,"avatar_url": string | null,"bio": string,"community_id": string | null,"created_at": string,"display_name": string,"email": string | null,"id": string,"providers": (string)[],"religion": string | null,"religion_given_at": string | null,"role": Database["public"]['Enums']["app_role"],"updated_at": string,"account_name": string | null
                  }
                  ComputedFields: "account_name"
                  Insert: {
                    "avatar_path"?: string | null,"avatar_style"?: Json | null,"avatar_url"?: string | null,"bio"?: string,"community_id"?: string | null,"created_at"?: string,"display_name"?: string,"email"?: string | null,"id": string,"providers"?: (string)[],"religion"?: string | null,"religion_given_at"?: string | null,"role"?: Database["public"]['Enums']["app_role"],"updated_at"?: string
                  }
                  Update: {
                    "avatar_path"?: string | null,"avatar_style"?: Json | null,"avatar_url"?: string | null,"bio"?: string,"community_id"?: string | null,"created_at"?: string,"display_name"?: string,"email"?: string | null,"id"?: string,"providers"?: (string)[],"religion"?: string | null,"religion_given_at"?: string | null,"role"?: Database["public"]['Enums']["app_role"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "profiles_community_id_fkey"
      columns: ["community_id"]
isOneToOne: false
      referencedRelation: "communities"
      referencedColumns: ["id"]
    }
                  ]
                },"quran_chapters": {
                  Row: {
                    "chapter_number": number,"revelation_order": number,"title_arabic": string,"title_bahasa": string,"title_bengali": string,"title_english": string,"title_french": string,"title_german": string,"title_persian": string,"title_russian": string,"title_spanish": string,"title_swedish": string,"title_tamil": string,"title_transliterated": string,"title_turkish": string,"title_urdu": string,"verse_count": number
                  }
                  ComputedFields: never
                  Insert: {
                    "chapter_number": number,"revelation_order": number,"title_arabic": string,"title_bahasa": string,"title_bengali": string,"title_english": string,"title_french": string,"title_german": string,"title_persian": string,"title_russian": string,"title_spanish": string,"title_swedish": string,"title_tamil": string,"title_transliterated": string,"title_turkish": string,"title_urdu": string,"verse_count": number
                  }
                  Update: {
                    "chapter_number"?: number,"revelation_order"?: number,"title_arabic"?: string,"title_bahasa"?: string,"title_bengali"?: string,"title_english"?: string,"title_french"?: string,"title_german"?: string,"title_persian"?: string,"title_russian"?: string,"title_spanish"?: string,"title_swedish"?: string,"title_tamil"?: string,"title_transliterated"?: string,"title_turkish"?: string,"title_urdu"?: string,"verse_count"?: number
                  }
                  Relationships: [

                  ]
                },"quran_days": {
                  Row: {
                    "cards": NonNullable<Json>,"cover_chapter": number | null,"date": string,"edited_at": string | null,"heading": string | null,"kind": string,"model": string,"passage_from": string | null,"passage_to": string | null,"prompt_version": string,"reminder": string,"study": Json | null,"theme": string,"verse_id": string,"written_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cards"?: NonNullable<Json>,"cover_chapter"?: number | null,"date": string,"edited_at"?: string | null,"heading"?: string | null,"kind"?: string,"model": string,"passage_from"?: string | null,"passage_to"?: string | null,"prompt_version": string,"reminder": string,"study"?: Json | null,"theme": string,"verse_id": string,"written_at"?: string
                  }
                  Update: {
                    "cards"?: NonNullable<Json>,"cover_chapter"?: number | null,"date"?: string,"edited_at"?: string | null,"heading"?: string | null,"kind"?: string,"model"?: string,"passage_from"?: string | null,"passage_to"?: string | null,"prompt_version"?: string,"reminder"?: string,"study"?: Json | null,"theme"?: string,"verse_id"?: string,"written_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "quran_days_cover_chapter_fkey"
      columns: ["cover_chapter"]
isOneToOne: false
      referencedRelation: "quran_chapters"
      referencedColumns: ["chapter_number"]
    },{
      foreignKeyName: "quran_days_passage_from_fkey"
      columns: ["passage_from"]
isOneToOne: false
      referencedRelation: "quran_verses"
      referencedColumns: ["verse_id"]
    },{
      foreignKeyName: "quran_days_passage_to_fkey"
      columns: ["passage_to"]
isOneToOne: false
      referencedRelation: "quran_verses"
      referencedColumns: ["verse_id"]
    },{
      foreignKeyName: "quran_days_verse_id_fkey"
      columns: ["verse_id"]
isOneToOne: false
      referencedRelation: "quran_verses"
      referencedColumns: ["verse_id"]
    }
                  ]
                },"quran_document_blocks": {
                  Row: {
                    "content": NonNullable<Json>,"document": string,"kind": string,"page": string,"plain": string | null,"position": number
                  }
                  ComputedFields: never
                  Insert: {
                    "content": NonNullable<Json>,"document": string,"kind": string,"page": string,"plain"?: never,"position": number
                  }
                  Update: {
                    "content"?: NonNullable<Json>,"document"?: string,"kind"?: string,"page"?: string,"plain"?: never,"position"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "quran_document_blocks_document_fkey"
      columns: ["document"]
isOneToOne: false
      referencedRelation: "quran_documents"
      referencedColumns: ["key"]
    }
                  ]
                },"quran_document_figures": {
                  Row: {
                    "data": string,"height": number,"id": string,"mime": string,"width": number
                  }
                  ComputedFields: never
                  Insert: {
                    "data": string,"height": number,"id": string,"mime"?: string,"width": number
                  }
                  Update: {
                    "data"?: string,"height"?: number,"id"?: string,"mime"?: string,"width"?: number
                  }
                  Relationships: [

                  ]
                },"quran_documents": {
                  Row: {
                    "appendix_number": number | null,"first_page": string,"key": string,"last_page": string,"position": number,"preview": string | null,"source_pdf": string,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "appendix_number"?: number | null,"first_page": string,"key": string,"last_page": string,"position": number,"preview"?: string | null,"source_pdf": string,"title": string
                  }
                  Update: {
                    "appendix_number"?: number | null,"first_page"?: string,"key"?: string,"last_page"?: string,"position"?: number,"preview"?: string | null,"source_pdf"?: string,"title"?: string
                  }
                  Relationships: [

                  ]
                },"quran_editions": {
                  Row: {
                    "built_from": string,"file_hash": string,"key": string,"size_bytes": number,"storage_path": string
                  }
                  ComputedFields: never
                  Insert: {
                    "built_from": string,"file_hash": string,"key": string,"size_bytes": number,"storage_path": string
                  }
                  Update: {
                    "built_from"?: string,"file_hash"?: string,"key"?: string,"size_bytes"?: number,"storage_path"?: string
                  }
                  Relationships: [

                  ]
                },"quran_footnotes": {
                  Row: {
                    "bahasa": string,"bengali": string,"chapter_number": number,"english": string,"french": string,"german": string,"persian": string,"russian": string,"spanish": string,"swedish": string,"tamil": string,"turkish": string,"urdu": string,"verse_id": string,"verse_number": number
                  }
                  ComputedFields: never
                  Insert: {
                    "bahasa"?: string,"bengali"?: string,"chapter_number": number,"english"?: string,"french"?: string,"german"?: string,"persian"?: string,"russian"?: string,"spanish"?: string,"swedish"?: string,"tamil"?: string,"turkish"?: string,"urdu"?: string,"verse_id": string,"verse_number": number
                  }
                  Update: {
                    "bahasa"?: string,"bengali"?: string,"chapter_number"?: number,"english"?: string,"french"?: string,"german"?: string,"persian"?: string,"russian"?: string,"spanish"?: string,"swedish"?: string,"tamil"?: string,"turkish"?: string,"urdu"?: string,"verse_id"?: string,"verse_number"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "quran_footnotes_chapter_number_fkey"
      columns: ["chapter_number"]
isOneToOne: false
      referencedRelation: "quran_chapters"
      referencedColumns: ["chapter_number"]
    },{
      foreignKeyName: "quran_footnotes_verse_id_fkey"
      columns: ["verse_id"]
isOneToOne: true
      referencedRelation: "quran_verses"
      referencedColumns: ["verse_id"]
    }
                  ]
                },"quran_overviews": {
                  Row: {
                    "generated_at": string,"kind": string,"model": string,"name": string,"sources": NonNullable<Json>,"text": string
                  }
                  ComputedFields: never
                  Insert: {
                    "generated_at"?: string,"kind"?: string,"model": string,"name": string,"sources"?: NonNullable<Json>,"text": string
                  }
                  Update: {
                    "generated_at"?: string,"kind"?: string,"model"?: string,"name"?: string,"sources"?: NonNullable<Json>,"text"?: string
                  }
                  Relationships: [

                  ]
                },"quran_reciter_albums": {
                  Row: {
                    "album": string,"created_at": string,"origin": string,"reciter": string
                  }
                  ComputedFields: never
                  Insert: {
                    "album": string,"created_at"?: string,"origin": string,"reciter": string
                  }
                  Update: {
                    "album"?: string,"created_at"?: string,"origin"?: string,"reciter"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "quran_reciter_albums_album_fkey"
      columns: ["album"]
isOneToOne: true
      referencedRelation: "studio_albums"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "quran_reciter_albums_reciter_fkey"
      columns: ["reciter"]
isOneToOne: true
      referencedRelation: "quran_reciters"
      referencedColumns: ["id"]
    }
                  ]
                },"quran_reciter_assets": {
                  Row: {
                    "asset": string,"chapter_number": number,"coming": number | null,"made_of": string,"making": string | null,"reciter": string
                  }
                  ComputedFields: never
                  Insert: {
                    "asset": string,"chapter_number": number,"coming"?: number | null,"made_of"?: string,"making"?: string | null,"reciter": string
                  }
                  Update: {
                    "asset"?: string,"chapter_number"?: number,"coming"?: number | null,"made_of"?: string,"making"?: string | null,"reciter"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "quran_reciter_assets_asset_fkey"
      columns: ["asset"]
isOneToOne: true
      referencedRelation: "studio_assets"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "quran_reciter_assets_chapter_number_fkey"
      columns: ["chapter_number"]
isOneToOne: false
      referencedRelation: "quran_chapters"
      referencedColumns: ["chapter_number"]
    },{
      foreignKeyName: "quran_reciter_assets_reciter_fkey"
      columns: ["reciter"]
isOneToOne: false
      referencedRelation: "quran_reciter_albums"
      referencedColumns: ["reciter"]
    }
                  ]
                },"quran_reciter_pictures": {
                  Row: {
                    "created_at": string,"id": string,"model": string,"note": string,"path": string,"reciter": string,"subject": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"model": string,"note"?: string,"path": string,"reciter": string,"subject": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"model"?: string,"note"?: string,"path"?: string,"reciter"?: string,"subject"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "quran_reciter_pictures_reciter_fkey"
      columns: ["reciter"]
isOneToOne: false
      referencedRelation: "quran_reciters"
      referencedColumns: ["id"]
    }
                  ]
                },"quran_reciters": {
                  Row: {
                    "created_at": string,"gender": string,"id": string,"in_progress": boolean,"is_default": boolean,"language": string,"name": string,"picture_path": string,"position": number,"published": boolean,"short_name": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"gender"?: string,"id": string,"in_progress"?: boolean,"is_default"?: boolean,"language": string,"name": string,"picture_path"?: string,"position"?: number,"published"?: boolean,"short_name"?: string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"gender"?: string,"id"?: string,"in_progress"?: boolean,"is_default"?: boolean,"language"?: string,"name"?: string,"picture_path"?: string,"position"?: number,"published"?: boolean,"short_name"?: string,"updated_at"?: string
                  }
                  Relationships: [

                  ]
                },"quran_subtitles": {
                  Row: {
                    "bahasa": string,"bengali": string,"chapter_number": number,"english": string,"french": string,"german": string,"persian": string,"russian": string,"spanish": string,"swedish": string,"tamil": string,"turkish": string,"urdu": string,"verse_id": string,"verse_number": number
                  }
                  ComputedFields: never
                  Insert: {
                    "bahasa"?: string,"bengali"?: string,"chapter_number": number,"english"?: string,"french"?: string,"german"?: string,"persian"?: string,"russian"?: string,"spanish"?: string,"swedish"?: string,"tamil"?: string,"turkish"?: string,"urdu"?: string,"verse_id": string,"verse_number": number
                  }
                  Update: {
                    "bahasa"?: string,"bengali"?: string,"chapter_number"?: number,"english"?: string,"french"?: string,"german"?: string,"persian"?: string,"russian"?: string,"spanish"?: string,"swedish"?: string,"tamil"?: string,"turkish"?: string,"urdu"?: string,"verse_id"?: string,"verse_number"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "quran_subtitles_chapter_number_fkey"
      columns: ["chapter_number"]
isOneToOne: false
      referencedRelation: "quran_chapters"
      referencedColumns: ["chapter_number"]
    },{
      foreignKeyName: "quran_subtitles_verse_id_fkey"
      columns: ["verse_id"]
isOneToOne: true
      referencedRelation: "quran_verses"
      referencedColumns: ["verse_id"]
    }
                  ]
                },"quran_suggestion_runs": {
                  Row: {
                    "detail": NonNullable<Json>,"error": string | null,"finished_at": string,"id": string,"model": string | null,"ok": boolean,"prompt_version": string | null,"started_at": string,"written": number
                  }
                  ComputedFields: never
                  Insert: {
                    "detail"?: NonNullable<Json>,"error"?: string | null,"finished_at"?: string,"id"?: string,"model"?: string | null,"ok": boolean,"prompt_version"?: string | null,"started_at": string,"written"?: number
                  }
                  Update: {
                    "detail"?: NonNullable<Json>,"error"?: string | null,"finished_at"?: string,"id"?: string,"model"?: string | null,"ok"?: boolean,"prompt_version"?: string | null,"started_at"?: string,"written"?: number
                  }
                  Relationships: [

                  ]
                },"quran_suggestions": {
                  Row: {
                    "appendix_number": number | null,"chapter_number": number | null,"generated_at": string,"kind": string,"note": string,"position": number,"query": string | null,"section": string,"slot": string,"title": string,"topic_id": string | null,"verse_number": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "appendix_number"?: number | null,"chapter_number"?: number | null,"generated_at"?: string,"kind": string,"note"?: string,"position"?: number,"query"?: string | null,"section"?: string,"slot": string,"title"?: string,"topic_id"?: string | null,"verse_number"?: number | null
                  }
                  Update: {
                    "appendix_number"?: number | null,"chapter_number"?: number | null,"generated_at"?: string,"kind"?: string,"note"?: string,"position"?: number,"query"?: string | null,"section"?: string,"slot"?: string,"title"?: string,"topic_id"?: string | null,"verse_number"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "quran_suggestions_topic_id_fkey"
      columns: ["topic_id"]
isOneToOne: false
      referencedRelation: "library_topics"
      referencedColumns: ["id"]
    }
                  ]
                },"quran_verse_notes": {
                  Row: {
                    "chapter_number": number,"generated_at": string,"gist": string,"model": string,"related": (string)[],"topics": (string)[],"verse_id": string,"verse_number": number
                  }
                  ComputedFields: never
                  Insert: {
                    "chapter_number": number,"generated_at"?: string,"gist": string,"model": string,"related"?: (string)[],"topics"?: (string)[],"verse_id": string,"verse_number": number
                  }
                  Update: {
                    "chapter_number"?: number,"generated_at"?: string,"gist"?: string,"model"?: string,"related"?: (string)[],"topics"?: (string)[],"verse_id"?: string,"verse_number"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "quran_verse_notes_verse_id_fkey"
      columns: ["verse_id"]
isOneToOne: true
      referencedRelation: "quran_verses"
      referencedColumns: ["verse_id"]
    }
                  ]
                },"quran_verses": {
                  Row: {
                    "arabic": string,"arabic_clean": string,"bahasa": string,"bengali": string,"chapter_number": number,"english": string,"french": string,"german": string,"persian": string,"russian": string,"spanish": string,"swedish": string,"tamil": string,"transliterated": string,"turkish": string,"urdu": string,"verse_id": string,"verse_index": number,"verse_number": number
                  }
                  ComputedFields: never
                  Insert: {
                    "arabic": string,"arabic_clean": string,"bahasa": string,"bengali": string,"chapter_number": number,"english": string,"french": string,"german": string,"persian": string,"russian": string,"spanish": string,"swedish": string,"tamil": string,"transliterated": string,"turkish": string,"urdu": string,"verse_id": string,"verse_index": number,"verse_number": number
                  }
                  Update: {
                    "arabic"?: string,"arabic_clean"?: string,"bahasa"?: string,"bengali"?: string,"chapter_number"?: number,"english"?: string,"french"?: string,"german"?: string,"persian"?: string,"russian"?: string,"spanish"?: string,"swedish"?: string,"tamil"?: string,"transliterated"?: string,"turkish"?: string,"urdu"?: string,"verse_id"?: string,"verse_index"?: number,"verse_number"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "quran_verses_chapter_number_fkey"
      columns: ["chapter_number"]
isOneToOne: false
      referencedRelation: "quran_chapters"
      referencedColumns: ["chapter_number"]
    }
                  ]
                },"quran_words": {
                  Row: {
                    "arabic": string,"chapter_number": number,"english": string,"meanings": string | null,"root_word": string,"transliterated": string,"verse_id": string,"verse_number": number,"word_index": number
                  }
                  ComputedFields: never
                  Insert: {
                    "arabic": string,"chapter_number": number,"english": string,"meanings"?: string | null,"root_word": string,"transliterated": string,"verse_id": string,"verse_number": number,"word_index": number
                  }
                  Update: {
                    "arabic"?: string,"chapter_number"?: number,"english"?: string,"meanings"?: string | null,"root_word"?: string,"transliterated"?: string,"verse_id"?: string,"verse_number"?: number,"word_index"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "quran_words_chapter_number_fkey"
      columns: ["chapter_number"]
isOneToOne: false
      referencedRelation: "quran_chapters"
      referencedColumns: ["chapter_number"]
    },{
      foreignKeyName: "quran_words_verse_id_fkey"
      columns: ["verse_id"]
isOneToOne: false
      referencedRelation: "quran_verses"
      referencedColumns: ["verse_id"]
    }
                  ]
                },"reading_history": {
                  Row: {
                    "began": string | null,"client": string,"id": string,"kind": string,"last_at": string,"listened": boolean,"progress": number | null,"reached": string | null,"ref": string,"seconds": number,"started_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "began"?: string | null,"client"?: string,"id"?: string,"kind": string,"last_at"?: string,"listened"?: boolean,"progress"?: number | null,"reached"?: string | null,"ref": string,"seconds"?: number,"started_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "began"?: string | null,"client"?: string,"id"?: string,"kind"?: string,"last_at"?: string,"listened"?: boolean,"progress"?: number | null,"reached"?: string | null,"ref"?: string,"seconds"?: number,"started_at"?: string,"user_id"?: string
                  }
                  Relationships: [

                  ]
                },"role_changes": {
                  Row: {
                    "actor": string | null,"actor_label": string | null,"actor_role": string,"changed_at": string,"id": string,"new_role": Database["public"]['Enums']["app_role"],"old_role": Database["public"]['Enums']["app_role"],"profile_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actor"?: string | null,"actor_label"?: string | null,"actor_role": string,"changed_at"?: string,"id"?: string,"new_role": Database["public"]['Enums']["app_role"],"old_role": Database["public"]['Enums']["app_role"],"profile_id": string
                  }
                  Update: {
                    "actor"?: string | null,"actor_label"?: string | null,"actor_role"?: string,"changed_at"?: string,"id"?: string,"new_role"?: Database["public"]['Enums']["app_role"],"old_role"?: Database["public"]['Enums']["app_role"],"profile_id"?: string
                  }
                  Relationships: [

                  ]
                },"search_history": {
                  Row: {
                    "client": string,"id": string,"opened": string | null,"query": string,"scope": string,"searched_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "client"?: string,"id"?: string,"opened"?: string | null,"query": string,"scope"?: string,"searched_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "client"?: string,"id"?: string,"opened"?: string | null,"query"?: string,"scope"?: string,"searched_at"?: string,"user_id"?: string
                  }
                  Relationships: [

                  ]
                },"search_overviews": {
                  Row: {
                    "generated_at": string,"model": string,"query": string,"scope": string,"sources": NonNullable<Json>,"text": string
                  }
                  ComputedFields: never
                  Insert: {
                    "generated_at"?: string,"model": string,"query": string,"scope": string,"sources"?: NonNullable<Json>,"text": string
                  }
                  Update: {
                    "generated_at"?: string,"model"?: string,"query"?: string,"scope"?: string,"sources"?: NonNullable<Json>,"text"?: string
                  }
                  Relationships: [

                  ]
                },"studio_album_invites": {
                  Row: {
                    "album": string,"member": string
                  }
                  ComputedFields: never
                  Insert: {
                    "album": string,"member": string
                  }
                  Update: {
                    "album"?: string,"member"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "studio_album_invites_album_fkey"
      columns: ["album"]
isOneToOne: false
      referencedRelation: "studio_albums"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "studio_album_invites_member_fkey"
      columns: ["member"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"studio_albums": {
                  Row: {
                    "about": string,"ai_label": boolean,"code": string,"contributors": (string)[],"created_at": string,"credit": string,"id": string,"invite_only": boolean,"language": string,"link": string,"open": boolean,"owner": string | null,"picture_path": string,"rights": string,"shelf": string,"sort_by": string,"source": string,"terms": string,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "about"?: string,"ai_label"?: boolean,"code"?: string,"contributors"?: (string)[],"created_at"?: string,"credit"?: string,"id"?: string,"invite_only"?: boolean,"language"?: string,"link"?: string,"open"?: boolean,"owner"?: string | null,"picture_path"?: string,"rights"?: string,"shelf": string,"sort_by"?: string,"source"?: string,"terms"?: string,"title": string
                  }
                  Update: {
                    "about"?: string,"ai_label"?: boolean,"code"?: string,"contributors"?: (string)[],"created_at"?: string,"credit"?: string,"id"?: string,"invite_only"?: boolean,"language"?: string,"link"?: string,"open"?: boolean,"owner"?: string | null,"picture_path"?: string,"rights"?: string,"shelf"?: string,"sort_by"?: string,"source"?: string,"terms"?: string,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "studio_albums_owner_fkey"
      columns: ["owner"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"studio_assets": {
                  Row: {
                    "album": string,"archival": boolean,"bytes": number,"code": string,"created_at": string,"credit": string,"description": string,"details": NonNullable<Json>,"filename": string,"height": number | null,"id": string,"kind": string,"medium": string,"mime": string | null,"moods": (string)[],"origin": string,"place": number | null,"rights": string,"source": string,"state": string,"still": boolean,"style": string,"subjects": (string)[],"terms": string,"themes": (string)[],"title": string,"updated_at": string,"uploaded_by": string,"uses": (string)[],"was_live": boolean,"width": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "album": string,"archival"?: boolean,"bytes": number,"code"?: string,"created_at"?: string,"credit"?: string,"description"?: string,"details"?: NonNullable<Json>,"filename": string,"height"?: number | null,"id"?: string,"kind"?: string,"medium": string,"mime"?: string | null,"moods"?: (string)[],"origin"?: string,"place"?: number | null,"rights"?: string,"source"?: string,"state"?: string,"still"?: boolean,"style"?: string,"subjects"?: (string)[],"terms"?: string,"themes"?: (string)[],"title": string,"updated_at"?: string,"uploaded_by"?: string,"uses"?: (string)[],"was_live"?: boolean,"width"?: number | null
                  }
                  Update: {
                    "album"?: string,"archival"?: boolean,"bytes"?: number,"code"?: string,"created_at"?: string,"credit"?: string,"description"?: string,"details"?: NonNullable<Json>,"filename"?: string,"height"?: number | null,"id"?: string,"kind"?: string,"medium"?: string,"mime"?: string | null,"moods"?: (string)[],"origin"?: string,"place"?: number | null,"rights"?: string,"source"?: string,"state"?: string,"still"?: boolean,"style"?: string,"subjects"?: (string)[],"terms"?: string,"themes"?: (string)[],"title"?: string,"updated_at"?: string,"uploaded_by"?: string,"uses"?: (string)[],"was_live"?: boolean,"width"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "studio_assets_album_fkey"
      columns: ["album"]
isOneToOne: false
      referencedRelation: "studio_albums"
      referencedColumns: ["id"]
    }
                  ]
                },"studio_featured": {
                  Row: {
                    "album": string | null,"asset": string | null,"featured_at": string,"id": string,"place": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "album"?: string | null,"asset"?: string | null,"featured_at"?: string,"id"?: string,"place"?: number | null
                  }
                  Update: {
                    "album"?: string | null,"asset"?: string | null,"featured_at"?: string,"id"?: string,"place"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "studio_featured_album_fkey"
      columns: ["album"]
isOneToOne: true
      referencedRelation: "studio_albums"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "studio_featured_asset_fkey"
      columns: ["asset"]
isOneToOne: true
      referencedRelation: "studio_assets"
      referencedColumns: ["id"]
    }
                  ]
                },"studio_order": {
                  Row: {
                    "id": string,"shelves": (string)[]
                  }
                  ComputedFields: never
                  Insert: {
                    "id": string,"shelves": (string)[]
                  }
                  Update: {
                    "id"?: string,"shelves"?: (string)[]
                  }
                  Relationships: [

                  ]
                },"suggestions": {
                  Row: {
                    "answer": string,"body": string,"code": string,"created_at": string,"decided_at": string | null,"decided_by": string | null,"id": string,"kind": string,"profile_id": string,"status": string,"subject": string,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "answer"?: string,"body": string,"code"?: string,"created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"id"?: string,"kind": string,"profile_id": string,"status"?: string,"subject": string,"title"?: string
                  }
                  Update: {
                    "answer"?: string,"body"?: string,"code"?: string,"created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"id"?: string,"kind"?: string,"profile_id"?: string,"status"?: string,"subject"?: string,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "suggestions_decided_by_fkey"
      columns: ["decided_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "suggestions_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"whats_new_editions": {
                  Row: {
                    "code": string,"created_at": string,"id": string,"platform": string,"published_at": string | null,"title": string,"updated_at": string,"version": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code"?: string,"created_at"?: string,"id"?: string,"platform"?: string,"published_at"?: string | null,"title"?: string,"updated_at"?: string,"version": string
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"id"?: string,"platform"?: string,"published_at"?: string | null,"title"?: string,"updated_at"?: string,"version"?: string
                  }
                  Relationships: [

                  ]
                },"whats_new_features": {
                  Row: {
                    "body": string,"created_at": string,"edition": string,"href": string | null,"id": string,"image_url": string | null,"position": number,"symbol": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"created_at"?: string,"edition": string,"href"?: string | null,"id"?: string,"image_url"?: string | null,"position"?: number,"symbol"?: string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"edition"?: string,"href"?: string | null,"id"?: string,"image_url"?: string | null,"position"?: number,"symbol"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "whats_new_features_edition_fkey"
      columns: ["edition"]
isOneToOne: false
      referencedRelation: "whats_new_editions"
      referencedColumns: ["id"]
    }
                  ]
                },"writer_jobs": {
                  Row: {
                    "cost_usd": number,"created_at": string,"detail": string,"finished_at": string | null,"id": string,"note": string,"reason": string,"requested_by": string | null,"reserved_usd": number,"started_at": string | null,"status": string,"target": string,"writer": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cost_usd"?: number,"created_at"?: string,"detail"?: string,"finished_at"?: string | null,"id"?: string,"note"?: string,"reason": string,"requested_by"?: string | null,"reserved_usd"?: number,"started_at"?: string | null,"status"?: string,"target": string,"writer": string
                  }
                  Update: {
                    "cost_usd"?: number,"created_at"?: string,"detail"?: string,"finished_at"?: string | null,"id"?: string,"note"?: string,"reason"?: string,"requested_by"?: string | null,"reserved_usd"?: number,"started_at"?: string | null,"status"?: string,"target"?: string,"writer"?: string
                  }
                  Relationships: [

                  ]
                },"writer_settings": {
                  Row: {
                    "ahead": number,"daily_dollars": number,"enabled": boolean,"updated_at": string,"writer": string
                  }
                  ComputedFields: never
                  Insert: {
                    "ahead"?: number,"daily_dollars"?: number,"enabled"?: boolean,"updated_at"?: string,"writer": string
                  }
                  Update: {
                    "ahead"?: number,"daily_dollars"?: number,"enabled"?: boolean,"updated_at"?: string,"writer"?: string
                  }
                  Relationships: [

                  ]
                }
          }
          Views: {
            "ai_source_summary": {
                  Row: {
                    "description": string,"documents": number | null,"documents_failed": number | null,"documents_off": number | null,"enabled": boolean,"id": string,"kind": string,"last_indexed_at": string | null,"passages": number | null,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Relationships: [

                  ]
                },"library_catalog": {
                  Row: {
                    "access": string,"ai_allowed": boolean,"attention": string | null,"author": string | null,"author_ids": (string)[] | null,"card_line": string | null,"code": string,"created_at": string,"description": string,"format": string,"hosted": (string)[] | null,"id": string,"linked": (string)[] | null,"position": number | null,"published_on": string | null,"publisher": string,"section_id": string | null,"section_slug": string | null,"section_title": string | null,"shelf_id": string,"shelf_slug": string,"shelf_title": string,"slug": string,"status": string,"title": string,"topic_ids": (string)[] | null,"updated_at": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "library_works_shelf_id_fkey"
      columns: ["shelf_id"]
isOneToOne: false
      referencedRelation: "library_shelves"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Functions: {
            "account_name":
{ Args: { "p": Omit<Database["public"]['Tables']["profiles"]['Row'], Database["public"]['Tables']["profiles"]['ComputedFields']> }; Returns: string
                           },
"account_of":
{ Args: { "p_email": string }; Returns: string
                           },
"add_ai_evidence":
{ Args: { "p_part": number,"p_position": string,"p_quote": string,"p_voice": string }; Returns: string
                           },
"add_ai_prompt":
{ Args: { "p_body": string,"p_id": string,"p_title": string }; Returns: boolean
                           },
"add_collaborators":
{ Args: { "p_emails": (string)[],"p_kind": string,"p_members"?: (string)[],"p_subject": string }; Returns: undefined
                           },
"add_library_resource":
{ Args: { "p_data": Json,"p_revision"?: number,"p_work": string }; Returns: string
                           },
"add_music_sample":
{ Args: { "p_path": string,"p_sound": string }; Returns: undefined
                           },
"admin_remove_notification_device":
{ Args: { "p_device": string }; Returns: undefined
                           },
"admin_set_notification_device":
{ Args: { "p_device": string,"p_enabled": boolean }; Returns: undefined
                           },
"ai_chat_allowance":
{ Args: { "p_user"?: string }; Returns: {
              "concurrent": number,"deeper": number,"messages": number,"per_minute": number
            }[]
                           },
"ai_chat_allowance_of":
{ Args: { "p_subject": string,"p_user"?: string }; Returns: Json
                           },
"ai_chat_begin":
{ Args: { "p_conversation": string,"p_request": string,"p_scope": string,"p_seed"?: Json,"p_staff": boolean,"p_text": string,"p_turns": number,"p_user": string,"p_work": string }; Returns: Json
                           },
"ai_chat_finish":
{ Args: { "p_conversation": string,"p_model": string,"p_protected": boolean,"p_request": string,"p_sources": Json,"p_status": string,"p_text": string,"p_user": string }; Returns: undefined
                           },
"ai_chat_open":
{ Args: { "p_conversation": string,"p_scope": string,"p_seed": Json,"p_user": string,"p_work": string }; Returns: undefined
                           },
"ai_conversation_messages":
{ Args: { "p_conversation": string }; Returns: {
              "created_at": string,"id": string,"imported": boolean,"role": string,"seq": number,"sources": Json,"status": string,"text": string,"withheld": boolean
            }[]
                           },
"ai_flat":
{ Args: { "p_text": string }; Returns: string
                           },
"ai_library_makeup":
{ Args: Record<PropertyKey, never>; Returns: {
              "documents": number,"passages": number,"section_slug": string,"section_title": string
            }[]
                           },
"ai_library_shelves":
{ Args: Record<PropertyKey, never>; Returns: {
              "ai_enabled": boolean,"ai_weight": number,"documents": number,"failed": number,"id": string,"parent_id": string,"passages": number,"shelf_position": number,"slug": string,"title": string
            }[]
                           },
"ai_limit_settings":
{ Args: Record<PropertyKey, never>; Returns: {
              "guest_messages": number,"guest_overviews": number,"guest_per_minute": number,"member_deeper": number,"member_messages": number,"member_per_minute": number,"service_answers": number,"service_microdollars": number,"service_overview_microdollars": number,"service_searches": number
            }[]
                           },
"ai_part_body":
{ Args: { "p_part": number,"p_work": string }; Returns: string
                           },
"ai_part_location":
{ Args: { "p_part": number,"p_work": string }; Returns: string
                           },
"ai_position_counts":
{ Args: { "p_query"?: string }; Returns: {
              "positions": number,"state": string,"topic_id": string
            }[]
                           },
"ai_position_touch":
{ Args: { "p_id": string,"p_revision": number }; Returns: undefined
                           },
"ai_quote_found":
{ Args: { "p_body": string,"p_quote": string }; Returns: boolean
                           },
"ai_shared_conversation":
{ Args: { "p_share": string }; Returns: {
              "imported": boolean,"role": string,"seq": number,"shared_at": string,"sources": Json,"text": string,"title": string,"withheld": boolean
            }[]
                           },
"ai_usage_accounts":
{ Args: { "p_days"?: number,"p_limit"?: number }; Returns: {
              "conversations": number,"days": number,"email": string,"last_at": string,"messages": number,"name": string,"role": string,"user_id": string
            }[]
                           },
"ai_usage_days":
{ Args: { "p_days"?: number }; Returns: {
              "accounts": number,"answers": number,"day": string,"guest_answers": number,"member_answers": number,"messages": number,"microdollars": number,"overviews": number,"searches": number
            }[]
                           },
"announcement_app_versions":
{ Args: Record<PropertyKey, never>; Returns: {
              "devices": number,"version": string
            }[]
                           },
"announcement_people":
{ Args: { "p_limit"?: number,"p_offset"?: number,"p_query"?: string,"p_role"?: Database["public"]['Enums']["app_role"] }; Returns: {
              "android": number,"email": string,"emailed": boolean,"id": string,"ios": number,"muted": boolean,"name": string,"role": Database["public"]['Enums']["app_role"],"total": number,"web": number
            }[]
                           },
"announcement_reach":
{ Args: { "p_audience": Json }; Returns: {
              "devices": number,"emails": number
            }[]
                           },
"apns_addresses_known":
{ Args: { "p_addresses": (string)[] }; Returns: string[]
                           },
"app_action_days":
{ Args: Record<PropertyKey, never>; Returns: {
              "activity": string,"day": string,"platform": string,"signed_in": number,"signed_out": number
            }[]
                           },
"app_activity":
{ Args: Record<PropertyKey, never>; Returns: {
              "day": string,"days": number,"platform": string,"returning_installs": number,"signed_in": number,"signed_out": number
            }[]
                           },
"app_history_activity":
{ Args: Record<PropertyKey, never>; Returns: {
              "active": number,"android_readers": number,"days": number,"ios_readers": number,"listens": number,"readers": number,"repeat_accounts": number,"searches": number,"visits": number
            }[]
                           },
"app_versions_of":
{ Args: { "meta": Json }; Returns: Json
                           },
"arabic_form":
{ Args: { "word": string }; Returns: string
                           },
"bookmark_tags":
{ Args: { "tags": (string)[] }; Returns: (string)[]
                           },
"bookmark_tags_hold":
{ Args: { "tags": (string)[] }; Returns: boolean
                           },
"can_contribute":
{ Args: { "p_concern": string,"p_scope"?: string }; Returns: boolean
                           },
"can_keep_community":
{ Args: { "p_community": string }; Returns: boolean
                           },
"can_keep_contact":
{ Args: { "p_community": string,"p_contact": string }; Returns: boolean
                           },
"can_keep_location":
{ Args: { "p_community": string,"p_location": string }; Returns: boolean
                           },
"can_keep_vicinity":
{ Args: { "p_id": string }; Returns: boolean
                           },
"can_save_community":
{ Args: { "p_id": string,"p_patch": Json }; Returns: boolean
                           },
"cancel_music_jobs":
{ Args: { "p_track": string }; Returns: undefined
                           },
"cancel_writer_job":
{ Args: { "p_id": string }; Returns: undefined
                           },
"change_community_id":
{ Args: { "p_id": string,"p_new": string }; Returns: undefined
                           },
"claim_legacy_accounts":
{ Args: { "p_confirmed": boolean,"p_email": string,"p_user": string }; Returns: number
                           },
"claim_music_job":
{ Args: { "p_dollars": number,"p_stale_minutes"?: number,"p_width"?: number }; Returns: {
              "audio_path": string | null,
"cost_usd": number,
"created_at": string,
"detail": string,
"finished_at": string | null,
"id": string,
"kind": string,
"note": string,
"requested_by": string | null,
"seconds": number,
"sound_id": string | null,
"started_at": string | null,
"status": string,
"take_id": string | null,
"takes": number,
"track_id": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "music_jobs"
        isOneToOne: true
        isSetofReturn: false
      } },
"claim_notification_deliveries":
{ Args: { "p_size": number }; Returns: {
              "attempts": number,
"claimed_at": string | null,
"created_at": string,
"device_id": string,
"due_at": string,
"expires_at": string,
"id": string,
"key": string,
"last_error": string | null,
"next_attempt_at": string | null,
"owned_since": string | null,
"payload": Json | null,
"sent_at": string | null,
"status": string,
"stream": string,
"test": boolean
            }[]
                          SetofOptions: {
        from: "*"
        to: "notification_deliveries"
        isOneToOne: false
        isSetofReturn: true
      } },
"claim_writer_job":
{ Args: { "p_bounds": Json,"p_scheduled": (string)[],"p_stale_minutes"?: number }; Returns: {
              "cost_usd": number,
"created_at": string,
"detail": string,
"finished_at": string | null,
"id": string,
"note": string,
"reason": string,
"requested_by": string | null,
"reserved_usd": number,
"started_at": string | null,
"status": string,
"target": string,
"writer": string
            }
                          SetofOptions: {
        from: "*"
        to: "writer_jobs"
        isOneToOne: true
        isSetofReturn: false
      } },
"clear_avatar":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"clear_document_signatures":
{ Args: { "p_document": string }; Returns: number
                           },
"collaborators_of":
{ Args: { "p_kind": string,"p_subject": string }; Returns: {
              "avatar_path": string,"avatar_url": string,"email": string,"id": string,"member": string,"name": string
            }[]
                           },
"community_history":
{ Args: { "p_community": string,"p_max_rows"?: number }; Returns: {
              "actor": string,"actor_label": string,"actor_name": string,"actor_role": string,"changed_at": string,"column_name": string,"id": string,"new_value": Json,"old_value": Json,"operation": string,"row_key": Json,"subject": string,"table_name": string
            }[]
                           },
"content_revisions":
{ Args: { "p_tables": (string)[] }; Returns: {
              "changed": string,"revision": number,"table_name": string
            }[]
                           },
"content_versions":
{ Args: { "p_tables": (string)[] }; Returns: {
              "changed": string,"table_name": string
            }[]
                           },
"contribution_access":
{ Args: { "p_profile"?: string }; Returns: {
              "community": string,"concern": string,"created_at": string,"granted_by": string,"scope": string,"title": string
            }[]
                           },
"contribution_history":
{ Args: { "p_limit"?: number,"p_profile"?: string }; Returns: {
              "actor": string,"concern": string,"created_at": string,"id": string,"kind": string,"note": string,"request_id": string,"scope": string,"title": string
            }[]
                           },
"contribution_holdable":
{ Args: { "p_concern": string,"p_profile": string,"p_scope": string }; Returns: boolean
                           },
"contribution_kinds":
{ Args: { "p_concern": string }; Returns: (string)[]
                           },
"contribution_member_kinds":
{ Args: { "p_concern": string }; Returns: (string)[]
                           },
"contribution_open_limit":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"contribution_path":
{ Args: { "p_concern": string,"p_scope": string }; Returns: string
                           },
"contribution_request_list":
{ Args: { "p_everyone"?: boolean,"p_limit"?: number,"p_profile"?: string }; Returns: {
              "answer": string,"community": string,"concern": string,"created_at": string,"decided_at": string,"decided_by": string,"id": string,"note": string,"person": string,"profile_id": string,"scope": string,"status": string,"title": string
            }[]
                           },
"contribution_scope_kind":
{ Args: { "p_concern": string,"p_scope": string }; Returns: string
                           },
"contribution_scope_ok":
{ Args: { "p_concern": string,"p_scope": string }; Returns: boolean
                           },
"contribution_title":
{ Args: { "p_concern": string,"p_scope": string }; Returns: string
                           },
"contribution_within":
{ Args: { "p_concern": string,"p_scope": string }; Returns: (string)[]
                           },
"count_app_action":
{ Args: { "p_activity": string,"p_platform": string,"p_signed_in": boolean }; Returns: number
                           },
"count_app_open":
{ Args: { "p_gap": number,"p_platform": string,"p_signed_in": boolean }; Returns: number
                           },
"day_card_ok":
{ Args: { "c": Json,"p_top": boolean }; Returns: boolean
                           },
"day_cards_ok":
{ Args: { "cards": Json }; Returns: boolean
                           },
"day_reading_ok":
{ Args: { "r": Json }; Returns: boolean
                           },
"day_study_ok":
{ Args: { "s": Json }; Returns: boolean
                           },
"decide_contribution_request":
{ Args: { "p_approve": boolean,"p_id": string,"p_note"?: string }; Returns: undefined
                           },
"decide_suggestion":
{ Args: { "p_id": string,"p_made": boolean,"p_note"?: string }; Returns: undefined
                           },
"delete_account":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"describe_studio_album":
{ Args: { "p_about": string,"p_contributors": (string)[],"p_id": string,"p_link": string }; Returns: undefined
                           },
"document_plain":
{ Args: { "v": Json }; Returns: string
                           },
"document_signers":
{ Args: { "p_document": string,"p_version": string }; Returns: {
              "id": string,"mark": string,"name": string,"signed_at": string,"signed_on": string
            }[]
                           },
"email_choices":
{ Args: { "p_token": string }; Returns: Json
                           },
"feature_in_studio":
{ Args: { "p_at"?: string,"p_featured": boolean,"p_id": string,"p_place"?: number }; Returns: undefined
                           },
"finish_ai_chat":
{ Args: { "p_refund": boolean,"p_request": string,"p_subject": string }; Returns: undefined
                           },
"finish_music_job":
{ Args: { "p_cost"?: number,"p_detail": string,"p_id": string,"p_made"?: Json,"p_seconds"?: number,"p_status": string }; Returns: boolean
                           },
"finish_notification_delivery":
{ Args: { "p_claimed_at": string,"p_delivery": string,"p_error"?: string,"p_outcome": string,"p_payload"?: Json,"p_retry_at"?: string }; Returns: boolean
                           },
"finish_quran_reciter_sura":
{ Args: { "p_chapter": number,"p_made_of": string,"p_reciter": string }; Returns: undefined
                           },
"finish_studio_asset":
{ Args: { "p_id": string }; Returns: undefined
                           },
"finish_writer_job":
{ Args: { "p_cost": number,"p_detail": string,"p_id": string,"p_status": string }; Returns: boolean
                           },
"forget_history":
{ Args: { "p_since"?: string,"p_what": string }; Returns: undefined
                           },
"forget_history_entry":
{ Args: { "p_id": string,"p_what": string }; Returns: undefined
                           },
"grant_contribution":
{ Args: { "p_concern": string,"p_notify"?: boolean,"p_profile": string,"p_scope"?: string }; Returns: undefined
                           },
"has_role":
{ Args: { "minimum": Database["public"]['Enums']["app_role"] }; Returns: boolean
                           },
"history_memory":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"history_paused":
{ Args: { "p_user": string }; Returns: boolean
                           },
"history_reading_cut":
{ Args: { "p_id": string,"p_last": string,"p_started": string,"p_user": string }; Returns: string
                           },
"history_search_refused":
{ Args: { "p_id": string,"p_searched": string,"p_user": string }; Returns: boolean
                           },
"import_ai_conversation":
{ Args: { "p_conversation": string,"p_messages": Json,"p_scope": string }; Returns: undefined
                           },
"import_bookmark":
{ Args: { "p_created_at"?: string,"p_kind": string,"p_note"?: string,"p_ref": string,"p_tags"?: (string)[] }; Returns: string
                           },
"import_library_work":
{ Args: { "p_data": Json,"p_key": string,"p_source": string }; Returns: string
                           },
"job_health":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"judge_music_sample":
{ Args: { "p_sample": string,"p_verdict": string }; Returns: undefined
                           },
"keeps_collaborators":
{ Args: { "p_kind": string,"p_subject": string }; Returns: boolean
                           },
"kept_communities":
{ Args: Record<PropertyKey, never>; Returns: string[]
                           },
"leave_contribution":
{ Args: { "p_concern": string,"p_scope"?: string }; Returns: undefined
                           },
"let_go_music_take":
{ Args: { "p_gone": boolean,"p_take": string }; Returns: undefined
                           },
"library_counts":
{ Args: { "p_query"?: string }; Returns: {
              "shelf_id": string,"total": number
            }[]
                           },
"library_credit":
{ Args: { "p_name": string,"p_work": string }; Returns: undefined
                           },
"library_credit_line":
{ Args: { "p_work": string }; Returns: string
                           },
"library_document_allowed":
{ Args: { "p_document": string,"p_private": boolean,"p_work": string }; Returns: boolean
                           },
"library_file_led":
{ Args: { "p_address": string }; Returns: {
              "file": string,"slug": string
            }[]
                           },
"library_file_moved":
{ Args: { "p_id": string }; Returns: {
              "file": string,"slug": string
            }[]
                           },
"library_slug":
{ Args: { "p_text": string }; Returns: string
                           },
"library_sources_visible":
{ Args: { "p_sources": Json }; Returns: boolean
                           },
"library_topic":
{ Args: { "p_slug": string }; Returns: Json
                           },
"library_topic_counts":
{ Args: Record<PropertyKey, never>; Returns: {
              "kind": string,"passages": number,"positions": number,"slug": string,"title": string,"topic_id": string,"works": number
            }[]
                           },
"library_topic_lines":
{ Args: Record<PropertyKey, never>; Returns: {
              "line": string,"slug": string
            }[]
                           },
"library_touch":
{ Args: { "p_revision": number,"p_work": string }; Returns: undefined
                           },
"library_work_visible":
{ Args: { "p_work": string }; Returns: boolean
                           },
"link_contact":
{ Args: { "p_community": string,"p_contact": string }; Returns: undefined
                           },
"link_location":
{ Args: { "p_community": string,"p_location": string }; Returns: undefined
                           },
"link_online_contact":
{ Args: { "p_contact": string,"p_online": string }; Returns: undefined
                           },
"link_opens":
{ Args: { "p_names": (string)[] }; Returns: boolean
                           },
"log_contribution":
{ Args: { "p_concern": string,"p_kind": string,"p_note"?: string,"p_profile": string,"p_request"?: string,"p_scope": string }; Returns: undefined
                           },
"make_music_live":
{ Args: { "p_audio": string,"p_lyrics": string,"p_take": string,"p_track": string }; Returns: undefined
                           },
"meetup_tags_ok":
{ Args: { "p_tags": (string)[] }; Returns: boolean
                           },
"member_ai_usage":
{ Args: { "p_member": string }; Returns: {
              "deeper_limit": number,"deeper_used": number,"messages_limit": number,"messages_used": number,"resets_at": string
            }[]
                           },
"member_directory":
{ Args: { "p_limit"?: number,"p_offset"?: number,"p_query"?: string,"p_role"?: string,"p_show"?: string,"p_sort"?: string }; Returns: {
              "app": Json,"community": string,"devices": number,"devices_on": number,"edits": string,"grants": Json,"id": string,"manager": boolean,"seen_at": string,"total": number
            }[]
                           },
"member_join_days":
{ Args: Record<PropertyKey, never>; Returns: {
              "day": string,"joined": number
            }[]
                           },
"member_notification_preferences":
{ Args: { "p_member": string }; Returns: {
              "key": string,"value": Json
            }[]
                           },
"member_snapshot":
{ Args: { "p_member": string }; Returns: {
              "ai_conversations": number,"ai_last_at": string,"ai_messages": number,"app": Json,"device_seen_at": string,"devices": number,"devices_on": number,"joined_at": string,"read_last_at": string,"read_seconds": number,"searched_at": string,"searches": number,"seen_at": string,"signed_in_at": string,"visits": number
            }[]
                           },
"message_account":
{ Args: { "p_body": string,"p_path": string,"p_title": string,"p_user": string }; Returns: undefined
                           },
"music_free_slug":
{ Args: { "p_own"?: string,"p_slug": string,"p_table": string }; Returns: string
                           },
"music_patch_check":
{ Args: { "p_fields": (string)[],"p_patch": Json }; Returns: undefined
                           },
"music_score_ok":
{ Args: { "s": Json }; Returns: boolean
                           },
"music_score_seconds":
{ Args: { "s": Json }; Returns: number
                           },
"music_score_sung":
{ Args: { "s": Json }; Returns: boolean
                           },
"music_score_words":
{ Args: { "s": Json }; Returns: string
                           },
"music_studio_state":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"my_ai_allowance":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"notice_audience":
{ Args: { "audience": Json }; Returns: Json
                           },
"notice_reaches":
{ Args: { "app_version": string,"audience": Json,"platform": string }; Returns: boolean
                           },
"notices_for":
{ Args: { "p_app_version"?: string,"p_platform": string }; Returns: {
              "action_href": string,"action_label": string,"body": string,"dismissible": boolean,"ends_at": string,"id": string,"priority": string,"starts_at": string,"title": string,"updated_at": string
            }[]
                           },
"notification_activity":
{ Args: { "p_channel"?: string,"p_limit"?: number,"p_status"?: string }; Returns: {
              "body": string,"channels": Json,"counts": Json,"devices": number,"due": string,"errors": Json,"guests": number,"key": string,"last_due": string,"late": number,"people": number,"sample": Json,"stream": string,"test": boolean,"title": string
            }[]
                           },
"notification_device_for":
{ Args: { "p_device": string,"p_secret": string }; Returns: {
              "address": string,
"app_version": string | null,
"created_at": string,
"disabled_at": string | null,
"disabled_reason": string | null,
"enabled": boolean,
"environment": string | null,
"hour12": boolean,
"id": string,
"keys": Json | null,
"kind": string,
"label": string,
"latitude": number | null,
"locale": string | null,
"longitude": number | null,
"owned_since": string,
"place_label": string | null,
"plan_hash": string | null,
"secret_hash": string,
"seen_at": string,
"settings": NonNullable<Json>,
"time_zone": string | null,
"user_id": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "notification_devices"
        isOneToOne: true
        isSetofReturn: false
      } },
"notification_secret_hash":
{ Args: { "secret": string }; Returns: string
                           },
"notification_sends":
{ Args: Record<PropertyKey, never>; Returns: {
              "body": string,"channel": string,"device": string,"due": string,"error": string,"grp": string,"id": string,"label": string,"owner": string,"sent_at": string,"status": string,"stream": string,"test": boolean,"title": string
            }[]
                           },
"offer_quran_reciter":
{ Args: { "p_ai_label": boolean,"p_credit": string,"p_origin": string,"p_reciter": string,"p_rights": string,"p_source": string,"p_terms": string,"p_title": string }; Returns: string
                           },
"order_quran_reciters":
{ Args: { "p_ids": (string)[] }; Returns: undefined
                           },
"order_studio_featured":
{ Args: { "p_ids": (string)[] }; Returns: undefined
                           },
"order_studio_shelves":
{ Args: { "p_shelves": (string)[] }; Returns: undefined
                           },
"order_whats_new_features":
{ Args: { "p_edition": string,"p_order": (string)[] }; Returns: undefined
                           },
"person_name":
{ Args: { "p_profile": string }; Returns: string
                           },
"plan_notification_deliveries":
{ Args: { "p_device": string,"p_hash": string,"p_owned_since"?: string,"p_planned": Json,"p_until": string }; Returns: number
                           },
"prayer_days":
{ Args: { "p_from": string,"p_to": string }; Returns: {
              "day": string,"prayers": (number)[]
            }[]
                           },
"provider_picture":
{ Args: { "p_meta": Json,"p_user": string }; Returns: string
                           },
"public_collaborators":
{ Args: { "p_kind": string,"p_subject": string }; Returns: {
              "avatar_path": string,"avatar_url": string,"name": string
            }[]
                           },
"publish_notification_announcement":
{ Args: { "p_action_href"?: string,"p_action_label"?: string,"p_audience"?: Json,"p_body": string,"p_by_email"?: boolean,"p_by_push"?: boolean,"p_email_action_href"?: string,"p_email_action_label"?: string,"p_email_body"?: string,"p_email_subject"?: string,"p_email_title"?: string,"p_request"?: string,"p_title": string }; Returns: string
                           },
"publish_quran_edition":
{ Args: { "p_built_from": string,"p_description": string,"p_hash": string,"p_key": string,"p_meta": Json,"p_position": number,"p_size": number,"p_title": string }; Returns: undefined
                           },
"queue_writer_jobs":
{ Args: { "p_targets": (string)[],"p_writer": string }; Returns: number
                           },
"quran_chapter_words":
{ Args: { "p_chapter": number,"p_only_verse"?: number }; Returns: {
              "arabic": (string)[],"glosses": (string)[],"root_gists": (string)[],"root_words": (number)[],"roots": (string)[],"transliterated": (string)[],"verse_number": number
            }[]
                           },
"quran_edition_languages":
{ Args: { "p_key": string }; Returns: (string)[]
                           },
"quran_language_mine":
{ Args: { "p_language": string }; Returns: {
              "last_verse": string,"today": number
            }[]
                           },
"quran_language_next":
{ Args: { "p_from"?: number,"p_language": string }; Returns: string
                           },
"quran_language_progress":
{ Args: { "p_languages": (string)[] }; Returns: {
              "footnotes": number,"language": string,"subtitles": number,"titles": number,"verses": number
            }[]
                           },
"quran_reciter_files":
{ Args: { "p_reciter": string }; Returns: {
              "chapter_number": number,"files": number
            }[]
                           },
"quran_reciter_suras":
{ Args: { "p_reciter": string }; Returns: {
              "asset": string,"chapter_number": number,"held": number,"held_of": string,"made_of": string,"state": string,"title": string,"verses": number
            }[]
                           },
"quran_recorded":
{ Args: { "p_reciter": string }; Returns: {
              "chapter_number": number,"verses": (number)[]
            }[]
                           },
"quran_root":
{ Args: { "p_root": string }; Returns: {
              "form": string,"gloss": string,"meanings": string,"spelling": string,"verses": number,"words": number
            }[]
                           },
"quran_root_verses":
{ Args: { "p_form"?: string,"p_max_rows"?: number,"p_root": string,"p_skip"?: number,"p_translation"?: string }; Returns: {
              "arabic": (string)[],"body": string,"chapter_number": number,"glosses": (string)[],"total": number,"verse_arabic": (string)[],"verse_gists": (string)[],"verse_glosses": (string)[],"verse_number": number,"verse_roots": (string)[],"verse_transliterated": (string)[],"word_indexes": (number)[]
            }[]
                           },
"quran_row_keys":
{ Args: { "p_table": string }; Returns: (string)[]
                           },
"recheck_ai_evidence":
{ Args: { "p_work": string }; Returns: undefined
                           },
"record_history_batch":
{ Args: { "p_searches"?: Json,"p_visits"?: Json }; Returns: Json
                           },
"record_offsite_copy":
{ Args: { "p_bytes": number,"p_name": string }; Returns: undefined
                           },
"record_reading":
{ Args: { "p_began"?: string,"p_client"?: string,"p_id": string,"p_kind": string,"p_last_at": string,"p_listened"?: boolean,"p_progress"?: number,"p_reached"?: string,"p_ref": string,"p_seconds": number,"p_started_at": string }; Returns: boolean
                           },
"record_search":
{ Args: { "p_client"?: string,"p_id": string,"p_opened"?: string,"p_query": string,"p_scope"?: string,"p_searched_at"?: string }; Returns: boolean
                           },
"register_notification_device":
{ Args: { "p_address": string,"p_app_version"?: string,"p_device"?: string,"p_environment"?: string,"p_hour12"?: boolean,"p_keys"?: Json,"p_kind": string,"p_label": string,"p_locale"?: string,"p_secret"?: string }; Returns: Json
                           },
"remove_ai_conversations":
{ Args: { "p_conversation": string }; Returns: number
                           },
"remove_ai_evidence":
{ Args: { "p_id": string }; Returns: undefined
                           },
"remove_ai_position":
{ Args: { "p_id": string }; Returns: undefined
                           },
"remove_bookmark":
{ Args: { "p_kind": string,"p_ref": string }; Returns: undefined
                           },
"remove_collaborator":
{ Args: { "p_id": string,"p_kind": string,"p_subject": string }; Returns: undefined
                           },
"remove_community":
{ Args: { "p_id": string }; Returns: undefined
                           },
"remove_contact":
{ Args: { "p_id": string }; Returns: undefined
                           },
"remove_library_author":
{ Args: { "p_id": string }; Returns: undefined
                           },
"remove_library_part":
{ Args: { "p_position": number,"p_revision": number,"p_work": string }; Returns: undefined
                           },
"remove_library_resource":
{ Args: { "p_resource": string,"p_revision": number,"p_work": string }; Returns: undefined
                           },
"remove_library_shelf":
{ Args: { "p_id": string }; Returns: undefined
                           },
"remove_library_topic":
{ Args: { "p_id": string }; Returns: undefined
                           },
"remove_library_work":
{ Args: { "p_work": string }; Returns: undefined
                           },
"remove_location":
{ Args: { "p_id": string }; Returns: undefined
                           },
"remove_meetup":
{ Args: { "p_id": string }; Returns: undefined
                           },
"remove_music_artist":
{ Args: { "p_id": string }; Returns: undefined
                           },
"remove_music_cover":
{ Args: { "p_cover": string }; Returns: string
                           },
"remove_music_genre":
{ Args: { "p_id": string }; Returns: undefined
                           },
"remove_music_sound":
{ Args: { "p_id": string }; Returns: undefined
                           },
"remove_music_track":
{ Args: { "p_id": string }; Returns: undefined
                           },
"remove_notice":
{ Args: { "p_notice": string }; Returns: undefined
                           },
"remove_notification_device":
{ Args: { "p_device": string,"p_secret"?: string }; Returns: undefined
                           },
"remove_online_community":
{ Args: { "p_id": string }; Returns: undefined
                           },
"remove_practice_place":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"remove_quran_edition":
{ Args: { "p_key": string }; Returns: undefined
                           },
"remove_quran_reciter":
{ Args: { "p_id": string }; Returns: undefined
                           },
"remove_quran_reciter_picture":
{ Args: { "p_picture": string }; Returns: string
                           },
"remove_religion":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"remove_studio_album":
{ Args: { "p_id": string }; Returns: undefined
                           },
"remove_studio_asset":
{ Args: { "p_id": string }; Returns: undefined
                           },
"remove_whats_new_edition":
{ Args: { "p_edition": string }; Returns: undefined
                           },
"remove_whats_new_feature":
{ Args: { "p_feature": string }; Returns: undefined
                           },
"rename_ai_conversation":
{ Args: { "p_conversation": string,"p_title": string }; Returns: undefined
                           },
"reorder_communities":
{ Args: { "p_ids": (string)[] }; Returns: undefined
                           },
"reorder_community_contacts":
{ Args: { "p_community": string,"p_contacts": (string)[] }; Returns: undefined
                           },
"reorder_community_meetups":
{ Args: { "p_community": string,"p_meetups": (string)[] }; Returns: undefined
                           },
"reorder_library_shelves":
{ Args: { "p_ids": (string)[] }; Returns: undefined
                           },
"reorder_library_works":
{ Args: { "p_from"?: number,"p_ids": (string)[],"p_shelf": string }; Returns: undefined
                           },
"reorder_music":
{ Args: { "p_ids": (string)[],"p_kind": string }; Returns: undefined
                           },
"reorder_online_communities":
{ Args: { "p_ids": (string)[] }; Returns: undefined
                           },
"replace_library_resource":
{ Args: { "p_data": Json,"p_resource": string,"p_revision": number,"p_work": string }; Returns: undefined
                           },
"replace_library_text":
{ Args: { "p_parts": Json,"p_revision": number,"p_work": string }; Returns: number
                           },
"replace_quran_suggestions":
{ Args: { "p_batch": Json,"p_expected": number }; Returns: number
                           },
"request_contribution":
{ Args: { "p_concern": string,"p_note"?: string,"p_scope"?: string }; Returns: string
                           },
"request_library_hosting":
{ Args: { "p_revision": number,"p_work": string }; Returns: undefined
                           },
"request_music_job":
{ Args: { "p_count"?: number,"p_kind": string,"p_note"?: string,"p_take"?: string,"p_track": string }; Returns: undefined
                           },
"request_music_sample":
{ Args: { "p_count"?: number,"p_sound": string }; Returns: undefined
                           },
"request_music_sound":
{ Args: { "p_note"?: string,"p_sound": string }; Returns: undefined
                           },
"request_writer_job":
{ Args: { "p_note"?: string,"p_target": string,"p_writer": string }; Returns: string
                           },
"reserve_ai_chat":
{ Args: { "p_deep"?: boolean,"p_request"?: string,"p_subject": string,"p_user"?: string }; Returns: Json
                           },
"reserve_ai_spend":
{ Args: { "p_id": string,"p_microdollars": number,"p_pool"?: string }; Returns: boolean
                           },
"reset_ai_allowances":
{ Args: { "p_user"?: string }; Returns: number
                           },
"retire_unused_avatars":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"return_ai_overview":
{ Args: { "p_subject": string }; Returns: undefined
                           },
"return_ai_service_allowance":
{ Args: { "p_allowance": string }; Returns: undefined
                           },
"revert_community_edit":
{ Args: { "p_args": Json,"p_expect": Json,"p_fn": string,"p_key": Json,"p_table": string }; Returns: undefined
                           },
"revoke_contribution":
{ Args: { "p_concern": string,"p_note"?: string,"p_notify"?: boolean,"p_profile": string,"p_scope"?: string }; Returns: undefined
                           },
"role_rank":
{ Args: { "r": Database["public"]['Enums']["app_role"] }; Returns: number
                           },
"save_ai_limits":
{ Args: { "p_patch": Json }; Returns: undefined
                           },
"save_ai_position":
{ Args: { "p_data": Json,"p_id"?: string,"p_revision"?: number }; Returns: string
                           },
"save_ai_topic_entry":
{ Args: { "p_entry": string,"p_model"?: string,"p_positions"?: number,"p_topic": string }; Returns: undefined
                           },
"save_community":
{ Args: { "p_fresh"?: boolean,"p_id": string,"p_patch": Json }; Returns: undefined
                           },
"save_contact":
{ Args: { "p_community": string,"p_id"?: string,"p_patch": Json }; Returns: string
                           },
"save_library_author":
{ Args: { "p_id"?: string,"p_name": string,"p_revision"?: number,"p_slug": string }; Returns: string
                           },
"save_library_part":
{ Args: { "p_data": Json,"p_position": number,"p_revision": number,"p_work": string }; Returns: number
                           },
"save_library_shelf":
{ Args: { "p_data": Json,"p_id"?: string,"p_revision"?: number }; Returns: string
                           },
"save_library_topic":
{ Args: { "p_id"?: string,"p_revision"?: number,"p_slug": string,"p_title": string }; Returns: string
                           },
"save_library_work":
{ Args: { "p_data": Json,"p_revision"?: number,"p_work"?: string }; Returns: string
                           },
"save_location":
{ Args: { "p_community": string,"p_id"?: string,"p_patch": Json }; Returns: string
                           },
"save_meetup":
{ Args: { "p_community": string,"p_id"?: string,"p_patch": Json }; Returns: string
                           },
"save_music_artist":
{ Args: { "p_id": string,"p_patch": Json }; Returns: string
                           },
"save_music_genre":
{ Args: { "p_id": string,"p_patch": Json }; Returns: string
                           },
"save_music_piece":
{ Args: { "p_patch": Json,"p_track": string }; Returns: undefined
                           },
"save_music_sound":
{ Args: { "p_id": string,"p_patch": Json }; Returns: string
                           },
"save_music_studio":
{ Args: { "p_dollars": number }; Returns: undefined
                           },
"save_music_track":
{ Args: { "p_id": string,"p_patch": Json }; Returns: string
                           },
"save_notice":
{ Args: { "p_action_href"?: string,"p_action_label"?: string,"p_audience"?: Json,"p_body": string,"p_dismissible"?: boolean,"p_ends_at"?: string,"p_notice"?: string,"p_priority"?: string,"p_starts_at"?: string,"p_title": string }; Returns: string
                           },
"save_notification_template":
{ Args: { "p_body"?: string,"p_due"?: string,"p_due_title"?: string,"p_friday_greeting"?: string,"p_stream": string,"p_title"?: string }; Returns: undefined
                           },
"save_online_community":
{ Args: { "p_fresh"?: boolean,"p_id": string,"p_patch": Json }; Returns: undefined
                           },
"save_online_contact":
{ Args: { "p_online": string,"p_patch": Json }; Returns: string
                           },
"save_quran_day":
{ Args: { "p_day": string,"p_heading": string,"p_reminder": string,"p_theme": string,"p_verse": string }; Returns: undefined
                           },
"save_quran_reciter":
{ Args: { "p_fresh"?: boolean,"p_id": string,"p_patch": Json }; Returns: undefined
                           },
"save_quran_text":
{ Args: { "p_column": string,"p_key": Json,"p_table": string,"p_value": string,"p_was": string }; Returns: undefined
                           },
"save_studio_album":
{ Args: { "p_ai_label"?: boolean,"p_credit": string,"p_id": string,"p_open": boolean,"p_rights": string,"p_source": string,"p_terms": string,"p_title": string }; Returns: number
                           },
"save_studio_asset":
{ Args: { "p_album": string,"p_archival": boolean,"p_credit": string,"p_description": string,"p_details": Json,"p_id": string,"p_kind": string,"p_medium": string,"p_moods": (string)[],"p_origin": string,"p_place"?: number,"p_rights": string,"p_source": string,"p_state": string,"p_style"?: string,"p_subjects": (string)[],"p_terms": string,"p_themes": (string)[],"p_title": string,"p_updated": string,"p_uses": (string)[] }; Returns: undefined
                           },
"save_vicinity":
{ Args: { "p_id": string,"p_patch": Json }; Returns: undefined
                           },
"save_whats_new_edition":
{ Args: { "p_edition"?: string,"p_platform"?: string,"p_title"?: string,"p_version": string }; Returns: string
                           },
"save_whats_new_feature":
{ Args: { "p_body": string,"p_edition": string,"p_feature"?: string,"p_href"?: string,"p_image_url"?: string,"p_symbol"?: string,"p_title": string }; Returns: string
                           },
"save_writer_settings":
{ Args: { "p_ahead": number,"p_daily_dollars": number,"p_enabled": boolean,"p_writer": string }; Returns: undefined
                           },
"search_ai_library":
{ Args: { "p_include_private"?: boolean,"p_match_count"?: number,"p_only_sections"?: (string)[],"p_only_sources"?: (string)[],"p_only_work"?: string,"p_query": string,"p_query_embedding"?: string }; Returns: {
              "body": string,"document_key": string,"document_meta": Json,"document_title": string,"document_url": string,"locator": string,"meta": Json,"passage_id": string,"preface": string,"score": number,"section_slug": string,"source_id": string,"source_kind": string,"source_public": boolean
            }[]
                           },
"search_ai_positions":
{ Args: { "p_include_private"?: boolean,"p_match_count"?: number,"p_only_sections"?: (string)[],"p_only_work"?: string,"p_query": string,"p_query_embedding"?: string }; Returns: {
              "evidence": Json,"position_id": string,"score": number,"section_slug": string,"statement": string,"voice": string,"work_author": string,"work_format": string,"work_id": string,"work_ref": Json,"work_slug": string,"work_title": string
            }[]
                           },
"search_fold":
{ Args: { "t": string }; Returns: string
                           },
"search_library":
{ Args: { "p_only_sections"?: (string)[],"p_only_sources"?: (string)[],"p_only_work"?: string,"p_per_source"?: number,"p_places"?: number,"p_query": string,"p_query_embedding"?: string,"p_whole_first"?: boolean }; Returns: {
              "document_key": string,"document_meta": Json,"document_title": string,"document_url": string,"exact": boolean,"places": Json,"score": number,"section_slug": string,"source_id": string,"source_kind": string,"whole": boolean
            }[]
                           },
"search_line":
{ Args: { "p_query": string }; Returns: string
                           },
"search_quran":
{ Args: { "p_max_rows"?: number,"p_only_chapter"?: number,"p_phrase": string,"p_segment": string,"p_translation": string,"p_words": (string)[] }; Returns: {
              "body": string,"chapter_number": number,"score": number,"total": number,"verse_number": number
            }[]
                           },
"search_quran_documents":
{ Args: { "p_max_rows"?: number,"p_phrase": string,"p_words": (string)[] }; Returns: {
              "appendix_number": number,"block": number,"body": string,"document": string,"page": string,"score": number,"title": string,"total": number
            }[]
                           },
"send_test_notification":
{ Args: { "p_device": string,"p_secret"?: string,"p_stream": string }; Returns: string
                           },
"set_ai_position_state":
{ Args: { "p_id": string,"p_revision": number,"p_state": string }; Returns: undefined
                           },
"set_ai_position_topic":
{ Args: { "p_id": string,"p_on": boolean,"p_topic": string }; Returns: undefined
                           },
"set_ai_topic_entry_state":
{ Args: { "p_revision": number,"p_state": string,"p_topic": string }; Returns: undefined
                           },
"set_avatar":
{ Args: { "p_path": string,"p_style"?: Json }; Returns: string
                           },
"set_bookmark":
{ Args: { "p_created_at"?: string,"p_kind": string,"p_note"?: string,"p_ref": string,"p_tags"?: (string)[] }; Returns: undefined
                           },
"set_community_aliases":
{ Args: { "p_aliases": (string)[],"p_id": string }; Returns: undefined
                           },
"set_community_disclaimer":
{ Args: { "p_id": string,"p_kind": string,"p_on": boolean }; Returns: undefined
                           },
"set_community_vicinity":
{ Args: { "p_community": string,"p_id"?: string,"p_title": string }; Returns: string
                           },
"set_default_quran_reciter":
{ Args: { "p_id": string }; Returns: undefined
                           },
"set_email_choice":
{ Args: { "p_key": string,"p_on": boolean,"p_token": string }; Returns: boolean
                           },
"set_library_ai_preface":
{ Args: { "p_revision": number,"p_text": string,"p_work": string }; Returns: undefined
                           },
"set_library_author":
{ Args: { "p_author": string,"p_link": boolean,"p_work": string }; Returns: undefined
                           },
"set_library_author_role":
{ Args: { "p_author": string,"p_role": string,"p_work": string }; Returns: undefined
                           },
"set_library_publication":
{ Args: { "p_access": string,"p_ai_allowed": boolean,"p_revision": number,"p_status": string,"p_work": string }; Returns: undefined
                           },
"set_library_shelf_ai":
{ Args: { "p_enabled"?: boolean,"p_inherit"?: boolean,"p_shelf": string,"p_weight"?: number }; Returns: undefined
                           },
"set_library_topic":
{ Args: { "p_link": boolean,"p_topic": string,"p_work": string }; Returns: undefined
                           },
"set_member":
{ Args: { "p_patch": Json,"p_target": string }; Returns: undefined
                           },
"set_music_favorite":
{ Args: { "p_on": boolean,"p_track": string }; Returns: undefined
                           },
"set_notice_published":
{ Args: { "p_notice": string,"p_published": boolean }; Returns: undefined
                           },
"set_notification_device":
{ Args: { "p_device": string,"p_enabled"?: boolean,"p_forget_place"?: boolean,"p_place"?: Json,"p_secret"?: string,"p_settings"?: Json }; Returns: undefined
                           },
"set_practice_place":
{ Args: { "p_label": string,"p_latitude": number,"p_longitude": number,"p_time_zone": string }; Returns: undefined
                           },
"set_prayer":
{ Args: { "p_day": string,"p_done": boolean,"p_prayer": number }; Returns: undefined
                           },
"set_preference":
{ Args: { "p_key": string,"p_value": Json }; Returns: undefined
                           },
"set_quran_reciter_picture":
{ Args: { "p_id": string,"p_path": string }; Returns: undefined
                           },
"set_religion":
{ Args: { "p_religion": string }; Returns: undefined
                           },
"set_role":
{ Args: { "p_email": string,"p_role": Database["public"]['Enums']["app_role"] }; Returns: {
              "avatar_path": string | null,
"avatar_style": Json | null,
"avatar_url": string | null,
"bio": string,
"community_id": string | null,
"created_at": string,
"display_name": string,
"email": string | null,
"id": string,
"providers": (string)[],
"religion": string | null,
"religion_given_at": string | null,
"role": Database["public"]['Enums']["app_role"],
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "profiles"
        isOneToOne: true
        isSetofReturn: false
      } },
"set_studio_access":
{ Args: { "p_access": string,"p_id": string }; Returns: undefined
                           },
"set_studio_invite":
{ Args: { "p_id": string,"p_invited": boolean,"p_member": string }; Returns: undefined
                           },
"set_whats_new_published":
{ Args: { "p_edition": string,"p_published": boolean }; Returns: undefined
                           },
"settle_ai_spend":
{ Args: { "p_id": string,"p_microdollars": number }; Returns: undefined
                           },
"share_ai_conversation":
{ Args: { "p_conversation": string }; Returns: string
                           },
"share_guest_conversation":
{ Args: { "p_messages": Json,"p_scope": string,"p_work": string }; Returns: string
                           },
"short_code":
{ Args: { "p_length"?: number,"p_table"?: unknown }; Returns: string
                           },
"show_studio_asset":
{ Args: { "p_height": number,"p_id": string,"p_still": boolean,"p_width": number }; Returns: undefined
                           },
"shows_collaborators":
{ Args: { "p_kind": string,"p_subject": string }; Returns: boolean
                           },
"sign_document":
{ Args: { "p_document": string,"p_mark": string,"p_signed_on": string,"p_version": string }; Returns: string
                           },
"sort_studio_album":
{ Args: { "p_id": string,"p_sort": string }; Returns: undefined
                           },
"stand_studio_album":
{ Args: { "p_files": (string)[],"p_id": string,"p_live": boolean }; Returns: undefined
                           },
"start_music_track":
{ Args: { "p_artist": string,"p_from"?: string,"p_named"?: boolean,"p_said": string,"p_seconds"?: number,"p_slug": string,"p_sound"?: string,"p_sung"?: boolean,"p_title": string,"p_to"?: string,"p_voice"?: string,"p_words"?: string }; Returns: string
                           },
"start_quran_reciter_sura":
{ Args: { "p_bytes": number,"p_chapter": number,"p_language": string,"p_reciter": string }; Returns: string
                           },
"start_studio_album":
{ Args: { "p_shelf": string,"p_title": string }; Returns: string
                           },
"start_studio_asset":
{ Args: { "p_album": string,"p_bytes": number,"p_filename": string,"p_medium": string,"p_place"?: number,"p_title": string }; Returns: string
                           },
"studio_admits":
{ Args: { "p_album": string,"p_medium": string }; Returns: undefined
                           },
"studio_album_linked":
{ Args: { "p_album": string }; Returns: boolean
                           },
"studio_collections":
{ Args: { "p_query"?: string,"p_shelf"?: string,"p_states"?: (string)[] }; Returns: {
              "adds": boolean,"ai_label": boolean,"code": string,"credit": string,"firsts": (string)[],"id": string,"invite_only": boolean,"invited": boolean,"keeper": string,"keeps": boolean,"mine": boolean,"newest": string,"open": boolean,"pieces": number,"rights": string,"shelf": string,"source": string,"terms": string,"title": string
            }[]
                           },
"studio_edits":
{ Args: { "p_id": string }; Returns: boolean
                           },
"studio_files":
{ Args: { "p_about"?: string,"p_query"?: string,"p_shelf"?: string,"p_states": (string)[] }; Returns: {
              "album": string,"created_at": string,"id": string,"recited": boolean,"turn": number
            }[]
                           },
"studio_fold":
{ Args: { "p_about"?: string,"p_query"?: string,"p_shelf"?: string,"p_states": (string)[] }; Returns: {
              "album": string,"firsts": (string)[],"newest": string,"pieces": number,"place": number
            }[]
                           },
"studio_invited":
{ Args: { "p_album": string }; Returns: boolean
                           },
"studio_invitees":
{ Args: { "p_id": string }; Returns: {
              "invited": boolean,"member": string,"name": string
            }[]
                           },
"studio_keeps":
{ Args: { "p_album": string }; Returns: boolean
                           },
"studio_recitation":
{ Args: { "p_id": string }; Returns: Json
                           },
"studio_recited":
{ Args: Record<PropertyKey, never>; Returns: {
              "album": string,"place": number
            }[]
                           },
"studio_tags":
{ Args: Record<PropertyKey, never>; Returns: {
              "category": string,"label": string
            }[]
                           },
"submit_suggestion":
{ Args: { "p_body": string,"p_kind": string,"p_subject": string }; Returns: string
                           },
"suggestion_list":
{ Args: { "p_limit"?: number }; Returns: {
              "answer": string,"body": string,"code": string,"created_at": string,"decided_at": string,"decided_by": string,"id": string,"kind": string,"person": string,"profile_id": string,"status": string,"subject": string,"title": string
            }[]
                           },
"suggestion_open_limit":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"suggestion_path":
{ Args: { "p_kind": string,"p_subject": string }; Returns: string
                           },
"suggestion_subject":
{ Args: { "p_kind": string,"p_subject": string }; Returns: string
                           },
"take_ai_overview":
{ Args: { "p_subject": string }; Returns: boolean
                           },
"take_ai_service_allowance":
{ Args: { "p_allowance": string }; Returns: boolean
                           },
"take_quran_reciter_down":
{ Args: { "p_reciter": string }; Returns: (string)[]
                           },
"takes_announcements":
{ Args: { "p_settings": Json,"p_user": string }; Returns: boolean
                           },
"team":
{ Args: Record<PropertyKey, never>; Returns: {
              "avatar_path": string,"avatar_url": string,"bio": string,"community_id": string,"created_at": string,"id": string,"name": string,"role": Database["public"]['Enums']["app_role"]
            }[]
                           },
"time_zone_ok":
{ Args: { "p_zone": string }; Returns: boolean
                           },
"time_zone_region":
{ Args: { "zone": string }; Returns: string
                           },
"unlink_contact":
{ Args: { "p_community": string,"p_contact": string }; Returns: undefined
                           },
"unlink_location":
{ Args: { "p_community": string,"p_location": string }; Returns: undefined
                           },
"unlink_online_contact":
{ Args: { "p_contact": string,"p_online": string }; Returns: undefined
                           },
"unshare_ai_conversation":
{ Args: { "p_conversation": string }; Returns: undefined
                           },
"unsubscribe_email":
{ Args: { "p_token": string }; Returns: boolean
                           },
"uuid7":
{ Args: { "at"?: string }; Returns: string
                           },
"vary_music_piece":
{ Args: { "p_track": string }; Returns: undefined
                           },
"verse_key_ok":
{ Args: { "v": Json }; Returns: boolean
                           },
"version_parts":
{ Args: { "pad"?: number,"version": string }; Returns: (number)[]
                           },
"viewer_role":
{ Args: Record<PropertyKey, never>; Returns: Database["public"]['Enums']["app_role"]
                           },
"whats_new_for":
{ Args: { "p_app_version"?: string,"p_platform": string }; Returns: {
              "features": Json,"id": string,"published_at": string,"title": string,"updated_at": string,"version": string
            }[]
                           },
"whats_new_most":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"withdraw_contribution_request":
{ Args: { "p_id": string }; Returns: undefined
                           },
"withdraw_notification_announcement":
{ Args: { "p_announcement": string }; Returns: undefined
                           },
"withdraw_quran_reciter":
{ Args: { "p_reciter": string }; Returns: undefined
                           },
"write_quran_day":
{ Args: { "p_day": Json,"p_force"?: boolean,"p_job"?: string,"p_model": string,"p_prompt_version": string }; Returns: string
                           },
"writer_overview":
{ Args: { "p_limit"?: number,"p_writer": string }; Returns: Json
                           }
          }
          Enums: {
            "app_role": "member"|"contributor"|"developer"|"admin"|"board"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            "app_role": ["member", "contributor", "developer", "admin", "board"]
          }
        }
} as const
