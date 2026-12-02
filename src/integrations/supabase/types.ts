export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      achievements: {
        Row: {
          code: string
          created_at: string
          description: string
          emoji: string
          title: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          description: string
          emoji: string
          title: string
        }
        Update: {
          code?: string
          created_at?: string
          description?: string
          emoji?: string
          title?: string
        }
        Relationships: []
      }
      acquisition_page_events: {
        Row: {
          ad_id: string | null
          campaign_id: string | null
          created_at: string
          id: string
          is_qa: boolean
          platform: string | null
          qa_reason: string | null
          source: string
          stage: string
        }
        ComputedFields: never
        Insert: {
          ad_id?: string | null
          campaign_id?: string | null
          created_at?: string
          id: string
          is_qa?: boolean
          platform?: string | null
          qa_reason?: string | null
          source?: string
          stage: string
        }
        Update: {
          ad_id?: string | null
          campaign_id?: string | null
          created_at?: string
          id?: string
          is_qa?: boolean
          platform?: string | null
          qa_reason?: string | null
          source?: string
          stage?: string
        }
        Relationships: []
      }
      activation_logs: {
        Row: {
          created_at: string | null
          id: string
          payment_id: string | null
          plan: string | null
          status_payment: string | null
          telegram_error: string | null
          telegram_sent: boolean | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          payment_id?: string | null
          plan?: string | null
          status_payment?: string | null
          telegram_error?: string | null
          telegram_sent?: boolean | null
          user_id?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          payment_id?: string | null
          plan?: string | null
          status_payment?: string | null
          telegram_error?: string | null
          telegram_sent?: boolean | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "activation_logs_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
        ]
      }
      ad_spend_daily: {
        Row: {
          ad_id: string
          ad_name: string | null
          campaign_id: string
          campaign_name: string | null
          clicks: number
          day: string
          impressions: number
          landing_page_views: number
          platform: string
          provider: string
          retrieved_at: string
          source: string
          spend_cents: number
        }
        ComputedFields: never
        Insert: {
          ad_id?: string
          ad_name?: string | null
          campaign_id: string
          campaign_name?: string | null
          clicks?: number
          day: string
          impressions?: number
          landing_page_views?: number
          platform?: string
          provider?: string
          retrieved_at?: string
          source?: string
          spend_cents: number
        }
        Update: {
          ad_id?: string
          ad_name?: string | null
          campaign_id?: string
          campaign_name?: string | null
          clicks?: number
          day?: string
          impressions?: number
          landing_page_views?: number
          platform?: string
          provider?: string
          retrieved_at?: string
          source?: string
          spend_cents?: number
        }
        Relationships: []
      }
      alert_channels: {
        Row: {
          created_at: string
          enabled: boolean
          id: string
          kind: Database["public"]["Enums"]["alert_kind"]
          name: string
          owner_id: string
          target: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          enabled?: boolean
          id?: string
          kind: Database["public"]["Enums"]["alert_kind"]
          name: string
          owner_id: string
          target: string
        }
        Update: {
          created_at?: string
          enabled?: boolean
          id?: string
          kind?: Database["public"]["Enums"]["alert_kind"]
          name?: string
          owner_id?: string
          target?: string
        }
        Relationships: []
      }
      alert_idempotency: {
        Row: {
          created_at: string
          id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id: string
        }
        Update: {
          created_at?: string
          id?: string
        }
        Relationships: []
      }
      android_client_associations: {
        Row: {
          client_password: string
          client_username: string
          id: string
          last_login_at: string | null
          reseller_id: string
          server_id: string
        }
        ComputedFields: never
        Insert: {
          client_password: string
          client_username: string
          id?: string
          last_login_at?: string | null
          reseller_id: string
          server_id: string
        }
        Update: {
          client_password?: string
          client_username?: string
          id?: string
          last_login_at?: string | null
          reseller_id?: string
          server_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "android_client_associations_reseller_id_fkey"
            columns: ["reseller_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "android_client_associations_server_id_fkey"
            columns: ["server_id"]
            isOneToOne: false
            referencedRelation: "servers"
            referencedColumns: ["id"]
          },
        ]
      }
      android_devices: {
        Row: {
          client_key: string | null
          created_at: string
          device_id: string
          id: string
          last_seen_at: string | null
          reseller_id: string | null
          revoked: boolean
          server_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          client_key?: string | null
          created_at?: string
          device_id: string
          id?: string
          last_seen_at?: string | null
          reseller_id?: string | null
          revoked?: boolean
          server_id?: string | null
          updated_at?: string
        }
        Update: {
          client_key?: string | null
          created_at?: string
          device_id?: string
          id?: string
          last_seen_at?: string | null
          reseller_id?: string | null
          revoked?: boolean
          server_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "android_devices_server_id_fkey"
            columns: ["server_id"]
            isOneToOne: false
            referencedRelation: "servers"
            referencedColumns: ["id"]
          },
        ]
      }
      android_resolution_grants: {
        Row: {
          candidate_server_ids: string[]
          client_key: string
          created_at: string
          expires_at: string
          grant_hash: string
          id: string
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          candidate_server_ids?: string[]
          client_key: string
          created_at?: string
          expires_at: string
          grant_hash: string
          id?: string
          used_at?: string | null
        }
        Update: {
          candidate_server_ids?: string[]
          client_key?: string
          created_at?: string
          expires_at?: string
          grant_hash?: string
          id?: string
          used_at?: string | null
        }
        Relationships: []
      }
      android_sessions: {
        Row: {
          access_token_hash: string
          client_key: string
          created_at: string
          device_uuid: string | null
          expires_at: string
          id: string
          refresh_expires_at: string
          refresh_token_hash: string
          reseller_id: string | null
          revoked_at: string | null
          scopes: string[]
          server_id: string | null
        }
        ComputedFields: never
        Insert: {
          access_token_hash: string
          client_key: string
          created_at?: string
          device_uuid?: string | null
          expires_at: string
          id?: string
          refresh_expires_at: string
          refresh_token_hash: string
          reseller_id?: string | null
          revoked_at?: string | null
          scopes?: string[]
          server_id?: string | null
        }
        Update: {
          access_token_hash?: string
          client_key?: string
          created_at?: string
          device_uuid?: string | null
          expires_at?: string
          id?: string
          refresh_expires_at?: string
          refresh_token_hash?: string
          reseller_id?: string | null
          revoked_at?: string | null
          scopes?: string[]
          server_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "android_sessions_device_uuid_fkey"
            columns: ["device_uuid"]
            isOneToOne: false
            referencedRelation: "android_devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "android_sessions_server_id_fkey"
            columns: ["server_id"]
            isOneToOne: false
            referencedRelation: "servers"
            referencedColumns: ["id"]
          },
        ]
      }
      api_allowed_ips: {
        Row: {
          account_id: string
          cidr: unknown
          created_at: string
          id: string
          key_id: string
          label: string | null
        }
        ComputedFields: never
        Insert: {
          account_id: string
          cidr: unknown
          created_at?: string
          id?: string
          key_id: string
          label?: string | null
        }
        Update: {
          account_id?: string
          cidr?: unknown
          created_at?: string
          id?: string
          key_id?: string
          label?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "api_allowed_ips_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "api_allowed_ips_key_id_fkey"
            columns: ["key_id"]
            isOneToOne: false
            referencedRelation: "api_keys"
            referencedColumns: ["id"]
          },
        ]
      }
      api_allowed_origins: {
        Row: {
          account_id: string
          created_at: string
          id: string
          key_id: string | null
          origin: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          created_at?: string
          id?: string
          key_id?: string | null
          origin: string
        }
        Update: {
          account_id?: string
          created_at?: string
          id?: string
          key_id?: string | null
          origin?: string
        }
        Relationships: [
          {
            foreignKeyName: "api_allowed_origins_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "api_allowed_origins_key_id_fkey"
            columns: ["key_id"]
            isOneToOne: false
            referencedRelation: "api_keys"
            referencedColumns: ["id"]
          },
        ]
      }
      api_key_scopes: {
        Row: {
          account_id: string
          created_at: string
          id: string
          key_id: string
          scope: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          created_at?: string
          id?: string
          key_id: string
          scope: string
        }
        Update: {
          account_id?: string
          created_at?: string
          id?: string
          key_id?: string
          scope?: string
        }
        Relationships: [
          {
            foreignKeyName: "api_key_scopes_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "api_key_scopes_key_id_fkey"
            columns: ["key_id"]
            isOneToOne: false
            referencedRelation: "api_keys"
            referencedColumns: ["id"]
          },
        ]
      }
      api_keys: {
        Row: {
          account_id: string
          created_at: string
          created_by: string | null
          environment: string
          expires_at: string | null
          id: string
          key_hash: string
          key_prefix: string
          last_four: string
          last_used_at: string | null
          name: string
          per_minute_limit_override: number | null
          rotated_from_id: string | null
          status: string
          subscription_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          created_at?: string
          created_by?: string | null
          environment: string
          expires_at?: string | null
          id?: string
          key_hash: string
          key_prefix: string
          last_four: string
          last_used_at?: string | null
          name: string
          per_minute_limit_override?: number | null
          rotated_from_id?: string | null
          status?: string
          subscription_id: string
          updated_at?: string
        }
        Update: {
          account_id?: string
          created_at?: string
          created_by?: string | null
          environment?: string
          expires_at?: string | null
          id?: string
          key_hash?: string
          key_prefix?: string
          last_four?: string
          last_used_at?: string | null
          name?: string
          per_minute_limit_override?: number | null
          rotated_from_id?: string | null
          status?: string
          subscription_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "api_keys_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "api_keys_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "api_keys_rotated_from_id_fkey"
            columns: ["rotated_from_id"]
            isOneToOne: false
            referencedRelation: "api_keys"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "api_keys_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "api_subscriptions"
            referencedColumns: ["id"]
          },
        ]
      }
      api_plans: {
        Row: {
          burst_limit: number
          code: string
          created_at: string
          description: string | null
          features: NonNullable<Json>
          history_days: number
          id: string
          is_active: boolean
          is_public: boolean
          max_keys: number
          max_webhooks: number
          monthly_price_cents: number | null
          monthly_request_limit: number
          name: string
          per_minute_limit: number
          retention_days: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          burst_limit: number
          code: string
          created_at?: string
          description?: string | null
          features?: NonNullable<Json>
          history_days?: number
          id?: string
          is_active?: boolean
          is_public?: boolean
          max_keys?: number
          max_webhooks?: number
          monthly_price_cents?: number | null
          monthly_request_limit: number
          name: string
          per_minute_limit: number
          retention_days?: number
          updated_at?: string
        }
        Update: {
          burst_limit?: number
          code?: string
          created_at?: string
          description?: string | null
          features?: NonNullable<Json>
          history_days?: number
          id?: string
          is_active?: boolean
          is_public?: boolean
          max_keys?: number
          max_webhooks?: number
          monthly_price_cents?: number | null
          monthly_request_limit?: number
          name?: string
          per_minute_limit?: number
          retention_days?: number
          updated_at?: string
        }
        Relationships: []
      }
      api_rate_limits: {
        Row: {
          bucket: string
          created_at: string
          hits: number
          id: string
          key_hash: string
          window_start: string
        }
        ComputedFields: never
        Insert: {
          bucket: string
          created_at?: string
          hits?: number
          id?: string
          key_hash: string
          window_start: string
        }
        Update: {
          bucket?: string
          created_at?: string
          hits?: number
          id?: string
          key_hash?: string
          window_start?: string
        }
        Relationships: []
      }
      api_request_logs: {
        Row: {
          account_id: string | null
          created_at: string
          duration_ms: number
          endpoint: string
          environment: string | null
          error_code: string | null
          id: string
          ip_hash: string | null
          key_id: string | null
          method: string
          request_id: string
          status_code: number
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          account_id?: string | null
          created_at?: string
          duration_ms?: number
          endpoint: string
          environment?: string | null
          error_code?: string | null
          id?: string
          ip_hash?: string | null
          key_id?: string | null
          method: string
          request_id: string
          status_code: number
          user_agent?: string | null
        }
        Update: {
          account_id?: string | null
          created_at?: string
          duration_ms?: number
          endpoint?: string
          environment?: string | null
          error_code?: string | null
          id?: string
          ip_hash?: string | null
          key_id?: string | null
          method?: string
          request_id?: string
          status_code?: number
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "api_request_logs_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "api_request_logs_key_id_fkey"
            columns: ["key_id"]
            isOneToOne: false
            referencedRelation: "api_keys"
            referencedColumns: ["id"]
          },
        ]
      }
      api_request_nonces: {
        Row: {
          created_at: string
          expires_at: string
          nonce_hash: string
          scope: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at: string
          nonce_hash: string
          scope: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          nonce_hash?: string
          scope?: string
        }
        Relationships: []
      }
      api_resource_ids: {
        Row: {
          account_id: string
          created_at: string
          id: string
          internal_id: string
          public_id: string
          resource_type: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          created_at?: string
          id?: string
          internal_id: string
          public_id: string
          resource_type: string
        }
        Update: {
          account_id?: string
          created_at?: string
          id?: string
          internal_id?: string
          public_id?: string
          resource_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "api_resource_ids_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      api_subscriptions: {
        Row: {
          account_id: string
          burst_limit_override: number | null
          created_at: string
          environment: string
          expires_at: string | null
          extra_requests: number
          id: string
          last_payment_id: string | null
          metadata: NonNullable<Json>
          monthly_limit_override: number | null
          per_minute_limit_override: number | null
          plan_id: string
          starts_at: string | null
          status: string
          suspended_at: string | null
          suspended_reason: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          burst_limit_override?: number | null
          created_at?: string
          environment?: string
          expires_at?: string | null
          extra_requests?: number
          id?: string
          last_payment_id?: string | null
          metadata?: NonNullable<Json>
          monthly_limit_override?: number | null
          per_minute_limit_override?: number | null
          plan_id: string
          starts_at?: string | null
          status?: string
          suspended_at?: string | null
          suspended_reason?: string | null
          updated_at?: string
        }
        Update: {
          account_id?: string
          burst_limit_override?: number | null
          created_at?: string
          environment?: string
          expires_at?: string | null
          extra_requests?: number
          id?: string
          last_payment_id?: string | null
          metadata?: NonNullable<Json>
          monthly_limit_override?: number | null
          per_minute_limit_override?: number | null
          plan_id?: string
          starts_at?: string | null
          status?: string
          suspended_at?: string | null
          suspended_reason?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "api_subscriptions_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "api_subscriptions_last_payment_id_fkey"
            columns: ["last_payment_id"]
            isOneToOne: false
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "api_subscriptions_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "api_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      api_usage_alerts: {
        Row: {
          account_id: string
          alert_type: string
          created_at: string
          id: string
          payload: NonNullable<Json>
          period_key: string
          sent_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          alert_type: string
          created_at?: string
          id?: string
          payload?: NonNullable<Json>
          period_key: string
          sent_at?: string | null
          status?: string
        }
        Update: {
          account_id?: string
          alert_type?: string
          created_at?: string
          id?: string
          payload?: NonNullable<Json>
          period_key?: string
          sent_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "api_usage_alerts_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      api_usage_daily: {
        Row: {
          account_id: string
          created_at: string
          endpoint: string
          environment: string
          error_count: number
          id: string
          key_id: string | null
          rate_limited_count: number
          request_count: number
          success_count: number
          total_duration_ms: number
          updated_at: string
          usage_date: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          created_at?: string
          endpoint: string
          environment: string
          error_count?: number
          id?: string
          key_id?: string | null
          rate_limited_count?: number
          request_count?: number
          success_count?: number
          total_duration_ms?: number
          updated_at?: string
          usage_date: string
        }
        Update: {
          account_id?: string
          created_at?: string
          endpoint?: string
          environment?: string
          error_count?: number
          id?: string
          key_id?: string | null
          rate_limited_count?: number
          request_count?: number
          success_count?: number
          total_duration_ms?: number
          updated_at?: string
          usage_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "api_usage_daily_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "api_usage_daily_key_id_fkey"
            columns: ["key_id"]
            isOneToOne: false
            referencedRelation: "api_keys"
            referencedColumns: ["id"]
          },
        ]
      }
      api_webhook_deliveries: {
        Row: {
          account_id: string
          attempt: number
          created_at: string
          delivered_at: string | null
          delivery_id: string
          error_code: string | null
          event_id: string
          id: string
          next_attempt_at: string | null
          response_excerpt: string | null
          response_status: number | null
          status: string
          updated_at: string
          webhook_id: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          attempt?: number
          created_at?: string
          delivered_at?: string | null
          delivery_id: string
          error_code?: string | null
          event_id: string
          id?: string
          next_attempt_at?: string | null
          response_excerpt?: string | null
          response_status?: number | null
          status?: string
          updated_at?: string
          webhook_id: string
        }
        Update: {
          account_id?: string
          attempt?: number
          created_at?: string
          delivered_at?: string | null
          delivery_id?: string
          error_code?: string | null
          event_id?: string
          id?: string
          next_attempt_at?: string | null
          response_excerpt?: string | null
          response_status?: number | null
          status?: string
          updated_at?: string
          webhook_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "api_webhook_deliveries_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "api_webhook_deliveries_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "api_webhook_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "api_webhook_deliveries_webhook_id_fkey"
            columns: ["webhook_id"]
            isOneToOne: false
            referencedRelation: "api_webhooks"
            referencedColumns: ["id"]
          },
        ]
      }
      api_webhook_events: {
        Row: {
          account_id: string
          created_at: string
          event_id: string
          event_type: string
          id: string
          occurred_at: string
          payload: NonNullable<Json>
          resource_public_id: string | null
          resource_type: string | null
        }
        ComputedFields: never
        Insert: {
          account_id: string
          created_at?: string
          event_id: string
          event_type: string
          id?: string
          occurred_at: string
          payload: NonNullable<Json>
          resource_public_id?: string | null
          resource_type?: string | null
        }
        Update: {
          account_id?: string
          created_at?: string
          event_id?: string
          event_type?: string
          id?: string
          occurred_at?: string
          payload?: NonNullable<Json>
          resource_public_id?: string | null
          resource_type?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "api_webhook_events_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      api_webhooks: {
        Row: {
          account_id: string
          created_at: string
          created_by: string | null
          event_types: string[]
          failure_count: number
          id: string
          last_delivery_at: string | null
          name: string
          secret_ciphertext: string
          secret_last_four: string
          status: string
          updated_at: string
          url: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          created_at?: string
          created_by?: string | null
          event_types?: string[]
          failure_count?: number
          id?: string
          last_delivery_at?: string | null
          name: string
          secret_ciphertext: string
          secret_last_four: string
          status?: string
          updated_at?: string
          url: string
        }
        Update: {
          account_id?: string
          created_at?: string
          created_by?: string | null
          event_types?: string[]
          failure_count?: number
          id?: string
          last_delivery_at?: string | null
          name?: string
          secret_ciphertext?: string
          secret_last_four?: string
          status?: string
          updated_at?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "api_webhooks_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "api_webhooks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      app_partner_commissions: {
        Row: {
          amount_cents: number
          created_at: string
          id: string
          paid_amount_cents: number
          partner_id: string
          payment_id: string
          rate_bps: number
          referred_user_id: string
          reversed_at: string | null
          stream_monitor_cents: number
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          created_at?: string
          id?: string
          paid_amount_cents: number
          partner_id: string
          payment_id: string
          rate_bps: number
          referred_user_id: string
          reversed_at?: string | null
          stream_monitor_cents: number
        }
        Update: {
          amount_cents?: number
          created_at?: string
          id?: string
          paid_amount_cents?: number
          partner_id?: string
          payment_id?: string
          rate_bps?: number
          referred_user_id?: string
          reversed_at?: string | null
          stream_monitor_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "app_partner_commissions_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "app_partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "app_partner_commissions_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: true
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
        ]
      }
      app_partner_health_checks: {
        Row: {
          checked_at: string
          evidence: string
          http_status: number | null
          id: string
          latency_ms: number | null
          partner_id: string
          probe_source: string
          provider_status: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          checked_at?: string
          evidence: string
          http_status?: number | null
          id?: string
          latency_ms?: number | null
          partner_id: string
          probe_source?: string
          provider_status?: string | null
          status: string
        }
        Update: {
          checked_at?: string
          evidence?: string
          http_status?: number | null
          id?: string
          latency_ms?: number | null
          partner_id?: string
          probe_source?: string
          provider_status?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "app_partner_health_checks_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "app_partners"
            referencedColumns: ["id"]
          },
        ]
      }
      app_partner_incidents: {
        Row: {
          alert_enqueued_at: string | null
          id: string
          partner_id: string
          recovered_at: string | null
          recovered_evidence: string | null
          recovery_enqueued_at: string | null
          severity: string
          started_at: string
          started_evidence: string
        }
        ComputedFields: never
        Insert: {
          alert_enqueued_at?: string | null
          id?: string
          partner_id: string
          recovered_at?: string | null
          recovered_evidence?: string | null
          recovery_enqueued_at?: string | null
          severity: string
          started_at?: string
          started_evidence: string
        }
        Update: {
          alert_enqueued_at?: string | null
          id?: string
          partner_id?: string
          recovered_at?: string | null
          recovered_evidence?: string | null
          recovery_enqueued_at?: string | null
          severity?: string
          started_at?: string
          started_evidence?: string
        }
        Relationships: [
          {
            foreignKeyName: "app_partner_incidents_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "app_partners"
            referencedColumns: ["id"]
          },
        ]
      }
      app_partner_members: {
        Row: {
          created_at: string
          partner_id: string
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          partner_id: string
          role?: string
          user_id: string
        }
        Update: {
          created_at?: string
          partner_id?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "app_partner_members_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "app_partners"
            referencedColumns: ["id"]
          },
        ]
      }
      app_partner_payout_requests: {
        Row: {
          amount_cents: number
          id: string
          paid_at: string | null
          partner_id: string
          payment_reference: string | null
          pix_key: string
          requested_at: string
          requested_by: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          id?: string
          paid_at?: string | null
          partner_id: string
          payment_reference?: string | null
          pix_key: string
          requested_at?: string
          requested_by: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
        }
        Update: {
          amount_cents?: number
          id?: string
          paid_at?: string | null
          partner_id?: string
          payment_reference?: string | null
          pix_key?: string
          requested_at?: string
          requested_by?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "app_partner_payout_requests_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "app_partners"
            referencedColumns: ["id"]
          },
        ]
      }
      app_partner_probe_jobs: {
        Row: {
          error_code: string | null
          id: number
          partner_id: string
          processed_at: string | null
          request_id: number
          requested_at: string
        }
        ComputedFields: never
        Insert: {
          error_code?: string | null
          id?: never
          partner_id: string
          processed_at?: string | null
          request_id: number
          requested_at?: string
        }
        Update: {
          error_code?: string | null
          id?: never
          partner_id?: string
          processed_at?: string | null
          request_id?: number
          requested_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "app_partner_probe_jobs_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "app_partners"
            referencedColumns: ["id"]
          },
        ]
      }
      app_partner_referrals: {
        Row: {
          created_at: string
          id: string
          partner_id: string
          referred_user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          partner_id: string
          referred_user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          partner_id?: string
          referred_user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "app_partner_referrals_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "app_partners"
            referencedColumns: ["id"]
          },
        ]
      }
      app_partner_service_statuses: {
        Row: {
          checked_at: string
          name: string
          partner_id: string
          service_id: string
          status: string
          uptime_30d: number | null
        }
        ComputedFields: never
        Insert: {
          checked_at?: string
          name: string
          partner_id: string
          service_id: string
          status?: string
          uptime_30d?: number | null
        }
        Update: {
          checked_at?: string
          name?: string
          partner_id?: string
          service_id?: string
          status?: string
          uptime_30d?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "app_partner_service_statuses_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "app_partners"
            referencedColumns: ["id"]
          },
        ]
      }
      app_partners: {
        Row: {
          accent_color: string
          api_kind: string
          api_url: string | null
          broadcast_enabled: boolean
          commission_on_renewals: boolean
          commission_rate_bps: number
          consecutive_healthy: number
          consecutive_unhealthy: number
          created_at: string
          id: string
          incidents_30d: number | null
          last_check_at: string | null
          last_error: string | null
          last_healthy_at: string | null
          logo_url: string | null
          monitor_enabled: boolean
          name: string
          partnership_status: string
          provider_updated_at: string | null
          slug: string
          stability_30d: number | null
          status: string
          updated_at: string
          website_url: string | null
        }
        ComputedFields: never
        Insert: {
          accent_color?: string
          api_kind?: string
          api_url?: string | null
          broadcast_enabled?: boolean
          commission_on_renewals?: boolean
          commission_rate_bps?: number
          consecutive_healthy?: number
          consecutive_unhealthy?: number
          created_at?: string
          id?: string
          incidents_30d?: number | null
          last_check_at?: string | null
          last_error?: string | null
          last_healthy_at?: string | null
          logo_url?: string | null
          monitor_enabled?: boolean
          name: string
          partnership_status?: string
          provider_updated_at?: string | null
          slug: string
          stability_30d?: number | null
          status?: string
          updated_at?: string
          website_url?: string | null
        }
        Update: {
          accent_color?: string
          api_kind?: string
          api_url?: string | null
          broadcast_enabled?: boolean
          commission_on_renewals?: boolean
          commission_rate_bps?: number
          consecutive_healthy?: number
          consecutive_unhealthy?: number
          created_at?: string
          id?: string
          incidents_30d?: number | null
          last_check_at?: string | null
          last_error?: string | null
          last_healthy_at?: string | null
          logo_url?: string | null
          monitor_enabled?: boolean
          name?: string
          partnership_status?: string
          provider_updated_at?: string | null
          slug?: string
          stability_30d?: number | null
          status?: string
          updated_at?: string
          website_url?: string | null
        }
        Relationships: []
      }
      app_releases: {
        Row: {
          created_at: string
          created_by: string | null
          file_size: number | null
          id: string
          mandatory: boolean
          message: string | null
          minimum_version_code: number
          published_at: string | null
          recommended_version_code: number | null
          sha256: string | null
          signing_fingerprint: string | null
          status: string
          update_url: string
          updated_at: string
          version_code: number
          version_name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          file_size?: number | null
          id?: string
          mandatory?: boolean
          message?: string | null
          minimum_version_code?: number
          published_at?: string | null
          recommended_version_code?: number | null
          sha256?: string | null
          signing_fingerprint?: string | null
          status?: string
          update_url: string
          updated_at?: string
          version_code: number
          version_name: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          file_size?: number | null
          id?: string
          mandatory?: boolean
          message?: string | null
          minimum_version_code?: number
          published_at?: string | null
          recommended_version_code?: number | null
          sha256?: string | null
          signing_fingerprint?: string | null
          status?: string
          update_url?: string
          updated_at?: string
          version_code?: number
          version_name?: string
        }
        Relationships: []
      }
      app_settings: {
        Row: {
          key: string
          updated_at: string
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          value: NonNullable<Json>
        }
        Update: {
          key?: string
          updated_at?: string
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      art_generations: {
        Row: {
          channels: NonNullable<Json>
          created_at: string
          created_by: string
          id: string
          movies: NonNullable<Json>
          period_hours: number
          series: NonNullable<Json>
          server_id: string
          server_name: string
          total_new: number
        }
        ComputedFields: never
        Insert: {
          channels?: NonNullable<Json>
          created_at?: string
          created_by: string
          id?: string
          movies?: NonNullable<Json>
          period_hours?: number
          series?: NonNullable<Json>
          server_id: string
          server_name: string
          total_new?: number
        }
        Update: {
          channels?: NonNullable<Json>
          created_at?: string
          created_by?: string
          id?: string
          movies?: NonNullable<Json>
          period_hours?: number
          series?: NonNullable<Json>
          server_id?: string
          server_name?: string
          total_new?: number
        }
        Relationships: [
          {
            foreignKeyName: "art_generations_server_id_fkey"
            columns: ["server_id"]
            isOneToOne: false
            referencedRelation: "servers"
            referencedColumns: ["id"]
          },
        ]
      }
      check_regions: {
        Row: {
          city: string
          code: string
          country: string
          created_at: string
          enabled: boolean
          flag: string
          latitude: number
          longitude: number
          name: string
        }
        ComputedFields: never
        Insert: {
          city: string
          code: string
          country: string
          created_at?: string
          enabled?: boolean
          flag: string
          latitude: number
          longitude: number
          name: string
        }
        Update: {
          city?: string
          code?: string
          country?: string
          created_at?: string
          enabled?: boolean
          flag?: string
          latitude?: number
          longitude?: number
          name?: string
        }
        Relationships: []
      }
      checks: {
        Row: {
          checked_at: string
          dns_resolved_ip: string | null
          error: string | null
          http_status: number | null
          id: number
          latency_ms: number | null
          server_id: string
          ssl_days_remaining: number | null
          status: Database["public"]["Enums"]["server_status"]
        }
        ComputedFields: never
        Insert: {
          checked_at?: string
          dns_resolved_ip?: string | null
          error?: string | null
          http_status?: number | null
          id?: number
          latency_ms?: number | null
          server_id: string
          ssl_days_remaining?: number | null
          status: Database["public"]["Enums"]["server_status"]
        }
        Update: {
          checked_at?: string
          dns_resolved_ip?: string | null
          error?: string | null
          http_status?: number | null
          id?: number
          latency_ms?: number | null
          server_id?: string
          ssl_days_remaining?: number | null
          status?: Database["public"]["Enums"]["server_status"]
        }
        Relationships: [
          {
            foreignKeyName: "checks_server_id_fkey"
            columns: ["server_id"]
            isOneToOne: false
            referencedRelation: "servers"
            referencedColumns: ["id"]
          },
        ]
      }
      checks_daily: {
        Row: {
          avg_latency_ms: number | null
          created_at: string
          day: string
          degraded: number
          downs: number
          incidents: number
          max_latency_ms: number | null
          server_id: string
          total: number
          ups: number
          uptime_pct: number | null
        }
        ComputedFields: never
        Insert: {
          avg_latency_ms?: number | null
          created_at?: string
          day: string
          degraded?: number
          downs?: number
          incidents?: number
          max_latency_ms?: number | null
          server_id: string
          total?: number
          ups?: number
          uptime_pct?: number | null
        }
        Update: {
          avg_latency_ms?: number | null
          created_at?: string
          day?: string
          degraded?: number
          downs?: number
          incidents?: number
          max_latency_ms?: number | null
          server_id?: string
          total?: number
          ups?: number
          uptime_pct?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "checks_daily_server_id_fkey"
            columns: ["server_id"]
            isOneToOne: false
            referencedRelation: "servers"
            referencedColumns: ["id"]
          },
        ]
      }
      checks_hourly: {
        Row: {
          avg_latency_ms: number | null
          created_at: string
          degraded: number
          downs: number
          first_detector_region: string | null
          hour: string
          max_latency_ms: number | null
          min_latency_ms: number | null
          server_id: string
          ssl_days_remaining: number | null
          total: number
          ups: number
        }
        ComputedFields: never
        Insert: {
          avg_latency_ms?: number | null
          created_at?: string
          degraded?: number
          downs?: number
          first_detector_region?: string | null
          hour: string
          max_latency_ms?: number | null
          min_latency_ms?: number | null
          server_id: string
          ssl_days_remaining?: number | null
          total?: number
          ups?: number
        }
        Update: {
          avg_latency_ms?: number | null
          created_at?: string
          degraded?: number
          downs?: number
          first_detector_region?: string | null
          hour?: string
          max_latency_ms?: number | null
          min_latency_ms?: number | null
          server_id?: string
          ssl_days_remaining?: number | null
          total?: number
          ups?: number
        }
        Relationships: [
          {
            foreignKeyName: "checks_hourly_server_id_fkey"
            columns: ["server_id"]
            isOneToOne: false
            referencedRelation: "servers"
            referencedColumns: ["id"]
          },
        ]
      }
      cloudflare_dns_probes: {
        Row: {
          applied: boolean
          avg_response_ms: number | null
          checked_at: string
          created_at: string
          details: NonNullable<Json>
          id: number
          probe_status: string
          resolved_ok: number
          resolver_count: number
          server_id: string
        }
        ComputedFields: never
        Insert: {
          applied?: boolean
          avg_response_ms?: number | null
          checked_at: string
          created_at?: string
          details?: NonNullable<Json>
          id?: number
          probe_status: string
          resolved_ok: number
          resolver_count: number
          server_id: string
        }
        Update: {
          applied?: boolean
          avg_response_ms?: number | null
          checked_at?: string
          created_at?: string
          details?: NonNullable<Json>
          id?: number
          probe_status?: string
          resolved_ok?: number
          resolver_count?: number
          server_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cloudflare_dns_probes_server_id_fkey"
            columns: ["server_id"]
            isOneToOne: false
            referencedRelation: "servers"
            referencedColumns: ["id"]
          },
        ]
      }
      content_alert_settings: {
        Row: {
          created_at: string
          id: string
          minimum_failures: number
          notify_channels: boolean
          notify_movies: boolean
          notify_only_favorites: boolean
          notify_recovery: boolean
          notify_series: boolean
          server_id: string | null
          telegram_enabled: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          minimum_failures?: number
          notify_channels?: boolean
          notify_movies?: boolean
          notify_only_favorites?: boolean
          notify_recovery?: boolean
          notify_series?: boolean
          server_id?: string | null
          telegram_enabled?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          minimum_failures?: number
          notify_channels?: boolean
          notify_movies?: boolean
          notify_only_favorites?: boolean
          notify_recovery?: boolean
          notify_series?: boolean
          server_id?: string | null
          telegram_enabled?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "content_alert_settings_server_id_fkey"
            columns: ["server_id"]
            isOneToOne: false
            referencedRelation: "servers"
            referencedColumns: ["id"]
          },
        ]
      }
      content_checks: {
        Row: {
          bytes_received: number | null
          checked_at: string
          checked_by: string | null
          content_id: string
          detected_format: string | null
          error_message: string | null
          first_byte_time_ms: number | null
          http_status: number | null
          id: number
          manual: boolean
          region: string
          response_time_ms: number | null
          server_id: string
          status: Database["public"]["Enums"]["content_status"]
        }
        ComputedFields: never
        Insert: {
          bytes_received?: number | null
          checked_at?: string
          checked_by?: string | null
          content_id: string
          detected_format?: string | null
          error_message?: string | null
          first_byte_time_ms?: number | null
          http_status?: number | null
          id?: number
          manual?: boolean
          region?: string
          response_time_ms?: number | null
          server_id: string
          status: Database["public"]["Enums"]["content_status"]
        }
        Update: {
          bytes_received?: number | null
          checked_at?: string
          checked_by?: string | null
          content_id?: string
          detected_format?: string | null
          error_message?: string | null
          first_byte_time_ms?: number | null
          http_status?: number | null
          id?: number
          manual?: boolean
          region?: string
          response_time_ms?: number | null
          server_id?: string
          status?: Database["public"]["Enums"]["content_status"]
        }
        Relationships: [
          {
            foreignKeyName: "content_checks_content_id_fkey"
            columns: ["content_id"]
            isOneToOne: false
            referencedRelation: "monitored_contents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "content_checks_server_id_fkey"
            columns: ["server_id"]
            isOneToOne: false
            referencedRelation: "servers"
            referencedColumns: ["id"]
          },
        ]
      }
      content_daily_summary: {
        Row: {
          average_response_time: number | null
          blocked_count: number
          created_at: string
          health_score: number | null
          id: string
          offline_count: number
          online_count: number
          recovered_count: number
          removed_count: number
          server_id: string
          slow_count: number
          summary_date: string
          total_contents: number
          unstable_count: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          average_response_time?: number | null
          blocked_count?: number
          created_at?: string
          health_score?: number | null
          id?: string
          offline_count?: number
          online_count?: number
          recovered_count?: number
          removed_count?: number
          server_id: string
          slow_count?: number
          summary_date: string
          total_contents?: number
          unstable_count?: number
          updated_at?: string
        }
        Update: {
          average_response_time?: number | null
          blocked_count?: number
          created_at?: string
          health_score?: number | null
          id?: string
          offline_count?: number
          online_count?: number
          recovered_count?: number
          removed_count?: number
          server_id?: string
          slow_count?: number
          summary_date?: string
          total_contents?: number
          unstable_count?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "content_daily_summary_server_id_fkey"
            columns: ["server_id"]
            isOneToOne: false
            referencedRelation: "servers"
            referencedColumns: ["id"]
          },
        ]
      }
      content_diagnostics: {
        Row: {
          bytes_read: number | null
          codec: string | null
          connection_ms: number | null
          content_id: string
          content_type: string
          created_at: string | null
          duration_ms: number | null
          error_message: string | null
          id: string
          is_cached: boolean | null
          resolution: string | null
          server_id: string
          status: string
          steps: Json | null
          ttfb_ms: number | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          bytes_read?: number | null
          codec?: string | null
          connection_ms?: number | null
          content_id: string
          content_type: string
          created_at?: string | null
          duration_ms?: number | null
          error_message?: string | null
          id?: string
          is_cached?: boolean | null
          resolution?: string | null
          server_id: string
          status: string
          steps?: Json | null
          ttfb_ms?: number | null
          user_id?: string | null
        }
        Update: {
          bytes_read?: number | null
          codec?: string | null
          connection_ms?: number | null
          content_id?: string
          content_type?: string
          created_at?: string | null
          duration_ms?: number | null
          error_message?: string | null
          id?: string
          is_cached?: boolean | null
          resolution?: string | null
          server_id?: string
          status?: string
          steps?: Json | null
          ttfb_ms?: number | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "content_diagnostics_server_id_fkey"
            columns: ["server_id"]
            isOneToOne: false
            referencedRelation: "servers"
            referencedColumns: ["id"]
          },
        ]
      }
      content_scan_runs: {
        Row: {
          failed: number
          finished_at: string | null
          general_failure: boolean
          id: string
          note: string | null
          recovered: number
          server_id: string
          started_at: string
          tested: number
          triggered_by: string | null
        }
        ComputedFields: never
        Insert: {
          failed?: number
          finished_at?: string | null
          general_failure?: boolean
          id?: string
          note?: string | null
          recovered?: number
          server_id: string
          started_at?: string
          tested?: number
          triggered_by?: string | null
        }
        Update: {
          failed?: number
          finished_at?: string | null
          general_failure?: boolean
          id?: string
          note?: string | null
          recovered?: number
          server_id?: string
          started_at?: string
          tested?: number
          triggered_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "content_scan_runs_server_id_fkey"
            columns: ["server_id"]
            isOneToOne: false
            referencedRelation: "servers"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          buyer_id: string
          buyer_read_at: string | null
          closed_at: string | null
          created_at: string
          id: string
          last_message_at: string | null
          listing_id: string | null
          seller_id: string
          seller_read_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          buyer_id: string
          buyer_read_at?: string | null
          closed_at?: string | null
          created_at?: string
          id?: string
          last_message_at?: string | null
          listing_id?: string | null
          seller_id: string
          seller_read_at?: string | null
          updated_at?: string
        }
        Update: {
          buyer_id?: string
          buyer_read_at?: string | null
          closed_at?: string | null
          created_at?: string
          id?: string
          last_message_at?: string | null
          listing_id?: string | null
          seller_id?: string
          seller_read_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversations_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      core_execution_logs: {
        Row: {
          created_at: string | null
          endpoint: string
          error_message: string | null
          execution_time_ms: number | null
          id: string
          request_payload: Json | null
          response_data: Json | null
          response_status: number | null
          status: string
          task_type: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          endpoint: string
          error_message?: string | null
          execution_time_ms?: number | null
          id?: string
          request_payload?: Json | null
          response_data?: Json | null
          response_status?: number | null
          status: string
          task_type: string
          user_id?: string | null
        }
        Update: {
          created_at?: string | null
          endpoint?: string
          error_message?: string | null
          execution_time_ms?: number | null
          id?: string
          request_payload?: Json | null
          response_data?: Json | null
          response_status?: number | null
          status?: string
          task_type?: string
          user_id?: string | null
        }
        Relationships: []
      }
      credit_history: {
        Row: {
          amount: number
          created_at: string | null
          description: string | null
          id: string
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string | null
          description?: string | null
          id?: string
          type: string
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string | null
          description?: string | null
          id?: string
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "credit_history_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      credit_pack_definitions: {
        Row: {
          credits_amount: number
          plan_id: Database["public"]["Enums"]["plan_type"]
          price_cents: number
        }
        ComputedFields: never
        Insert: {
          credits_amount: number
          plan_id: Database["public"]["Enums"]["plan_type"]
          price_cents: number
        }
        Update: {
          credits_amount?: number
          plan_id?: Database["public"]["Enums"]["plan_type"]
          price_cents?: number
        }
        Relationships: []
      }
      cron_locks: {
        Row: {
          expires_at: string
          holder: string | null
          locked_at: string
          name: string
        }
        ComputedFields: never
        Insert: {
          expires_at: string
          holder?: string | null
          locked_at?: string
          name: string
        }
        Update: {
          expires_at?: string
          holder?: string | null
          locked_at?: string
          name?: string
        }
        Relationships: []
      }
      customer_acquisition: {
        Row: {
          ad_id: string | null
          adset_id: string | null
          advertising_consent: boolean
          campaign_id: string | null
          click_id: string | null
          created_at: string
          evidence: string
          first_access_at: string
          platform: string | null
          registered_at: string
          source: string
          user_id: string
          utm_campaign: string | null
          utm_content: string | null
          utm_medium: string | null
          utm_source: string | null
          utm_term: string | null
        }
        ComputedFields: never
        Insert: {
          ad_id?: string | null
          adset_id?: string | null
          advertising_consent?: boolean
          campaign_id?: string | null
          click_id?: string | null
          created_at?: string
          evidence?: string
          first_access_at?: string
          platform?: string | null
          registered_at?: string
          source?: string
          user_id: string
          utm_campaign?: string | null
          utm_content?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          utm_term?: string | null
        }
        Update: {
          ad_id?: string | null
          adset_id?: string | null
          advertising_consent?: boolean
          campaign_id?: string | null
          click_id?: string | null
          created_at?: string
          evidence?: string
          first_access_at?: string
          platform?: string | null
          registered_at?: string
          source?: string
          user_id?: string
          utm_campaign?: string | null
          utm_content?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          utm_term?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "customer_acquisition_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      diagnostic_case_memory: {
        Row: {
          anonymized: boolean
          app_name: string | null
          consented: boolean
          created_at: string
          device_kind: string | null
          error_kind: string
          id: string
          observed_signals: NonNullable<Json>
          outcome: string
          owner_id: string
          region_code: string | null
          resolved_at: string | null
          server_id: string | null
          solution: string | null
        }
        ComputedFields: never
        Insert: {
          anonymized?: boolean
          app_name?: string | null
          consented?: boolean
          created_at?: string
          device_kind?: string | null
          error_kind: string
          id?: string
          observed_signals?: NonNullable<Json>
          outcome?: string
          owner_id: string
          region_code?: string | null
          resolved_at?: string | null
          server_id?: string | null
          solution?: string | null
        }
        Update: {
          anonymized?: boolean
          app_name?: string | null
          consented?: boolean
          created_at?: string
          device_kind?: string | null
          error_kind?: string
          id?: string
          observed_signals?: NonNullable<Json>
          outcome?: string
          owner_id?: string
          region_code?: string | null
          resolved_at?: string | null
          server_id?: string | null
          solution?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "diagnostic_case_memory_server_id_fkey"
            columns: ["server_id"]
            isOneToOne: false
            referencedRelation: "servers"
            referencedColumns: ["id"]
          },
        ]
      }
      diagnostic_circuit_breakers: {
        Row: {
          failure_count: number | null
          last_failure_at: string | null
          next_test_at: string | null
          opened_at: string | null
          server_id: string
          state: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          failure_count?: number | null
          last_failure_at?: string | null
          next_test_at?: string | null
          opened_at?: string | null
          server_id: string
          state?: string
          updated_at?: string | null
        }
        Update: {
          failure_count?: number | null
          last_failure_at?: string | null
          next_test_at?: string | null
          opened_at?: string | null
          server_id?: string
          state?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "diagnostic_circuit_breakers_server_id_fkey"
            columns: ["server_id"]
            isOneToOne: true
            referencedRelation: "servers"
            referencedColumns: ["id"]
          },
        ]
      }
      diagnostic_concurrency_control: {
        Row: {
          active_count: number | null
          count_10m: number | null
          count_1h: number | null
          count_20s: number | null
          key: string
          last_request_at: string | null
          last_window_reset_10m: string | null
          last_window_reset_1h: string | null
          last_window_reset_20s: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          active_count?: number | null
          count_10m?: number | null
          count_1h?: number | null
          count_20s?: number | null
          key: string
          last_request_at?: string | null
          last_window_reset_10m?: string | null
          last_window_reset_1h?: string | null
          last_window_reset_20s?: string | null
          updated_at?: string | null
        }
        Update: {
          active_count?: number | null
          count_10m?: number | null
          count_1h?: number | null
          count_20s?: number | null
          key?: string
          last_request_at?: string | null
          last_window_reset_10m?: string | null
          last_window_reset_1h?: string | null
          last_window_reset_20s?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      diagnostic_locks: {
        Row: {
          created_at: string | null
          lock_key: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          lock_key: string
        }
        Update: {
          created_at?: string | null
          lock_key?: string
        }
        Relationships: []
      }
      dns_alerts: {
        Row: {
          acknowledged_at: string | null
          created_at: string
          detail: string | null
          id: string
          kind: string
          server_id: string
          severity: string
          title: string
        }
        ComputedFields: never
        Insert: {
          acknowledged_at?: string | null
          created_at?: string
          detail?: string | null
          id?: string
          kind: string
          server_id: string
          severity?: string
          title: string
        }
        Update: {
          acknowledged_at?: string | null
          created_at?: string
          detail?: string | null
          id?: string
          kind?: string
          server_id?: string
          severity?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "dns_alerts_server_id_fkey"
            columns: ["server_id"]
            isOneToOne: false
            referencedRelation: "servers"
            referencedColumns: ["id"]
          },
        ]
      }
      dns_correlation_events: {
        Row: {
          confidence: number
          created_at: string
          failed_host: string | null
          group_key: string
          id: string
          offline_count: number
          online_count: number
          owner_id: string
          recovered_at: string | null
          recovery_seconds: number | null
          related: NonNullable<Json>
          server_id: string
          summary: string | null
          total_count: number
          verdict: string
        }
        ComputedFields: never
        Insert: {
          confidence?: number
          created_at?: string
          failed_host?: string | null
          group_key: string
          id?: string
          offline_count?: number
          online_count?: number
          owner_id: string
          recovered_at?: string | null
          recovery_seconds?: number | null
          related?: NonNullable<Json>
          server_id: string
          summary?: string | null
          total_count?: number
          verdict: string
        }
        Update: {
          confidence?: number
          created_at?: string
          failed_host?: string | null
          group_key?: string
          id?: string
          offline_count?: number
          online_count?: number
          owner_id?: string
          recovered_at?: string | null
          recovery_seconds?: number | null
          related?: NonNullable<Json>
          server_id?: string
          summary?: string | null
          total_count?: number
          verdict?: string
        }
        Relationships: [
          {
            foreignKeyName: "dns_correlation_events_server_id_fkey"
            columns: ["server_id"]
            isOneToOne: false
            referencedRelation: "servers"
            referencedColumns: ["id"]
          },
        ]
      }
      dns_ip_history: {
        Row: {
          changed_at: string
          id: string
          new_asn: string | null
          new_ip: string | null
          old_asn: string | null
          old_ip: string | null
          record_type: string
          seconds_since_previous: number | null
          server_id: string
        }
        ComputedFields: never
        Insert: {
          changed_at?: string
          id?: string
          new_asn?: string | null
          new_ip?: string | null
          old_asn?: string | null
          old_ip?: string | null
          record_type?: string
          seconds_since_previous?: number | null
          server_id: string
        }
        Update: {
          changed_at?: string
          id?: string
          new_asn?: string | null
          new_ip?: string | null
          old_asn?: string | null
          old_ip?: string | null
          record_type?: string
          seconds_since_previous?: number | null
          server_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "dns_ip_history_server_id_fkey"
            columns: ["server_id"]
            isOneToOne: false
            referencedRelation: "servers"
            referencedColumns: ["id"]
          },
        ]
      }
      dns_live_snapshot_pointers: {
        Row: {
          created_at: string
          server_id: string
          snapshot_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          server_id: string
          snapshot_id: string
        }
        Update: {
          created_at?: string
          server_id?: string
          snapshot_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "dns_live_snapshot_pointers_server_id_fkey"
            columns: ["server_id"]
            isOneToOne: true
            referencedRelation: "servers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dns_live_snapshot_pointers_snapshot_id_fkey"
            columns: ["snapshot_id"]
            isOneToOne: true
            referencedRelation: "dns_snapshots"
            referencedColumns: ["id"]
          },
        ]
      }
      dns_snapshots: {
        Row: {
          asn: string | null
          avg_response_ms: number | null
          checked_at: string
          city: string | null
          cloudflare_proxy: boolean | null
          consistent: boolean | null
          country: string | null
          created_at: string
          datacenter: string | null
          diagnosis: string[] | null
          dnssec: boolean | null
          domain_expires_at: string | null
          health_score: number | null
          id: string
          ipv4: string[] | null
          ipv6: string[] | null
          max_response_ms: number | null
          min_response_ms: number | null
          nameservers: string[] | null
          org: string | null
          primary_ip: string | null
          propagation: NonNullable<Json>
          propagation_pct: number | null
          records: NonNullable<Json>
          registrar: string | null
          resolved_ok: number
          resolver_count: number
          resolvers: NonNullable<Json>
          server_id: string
          status: string
          ttl_seconds: number | null
        }
        ComputedFields: never
        Insert: {
          asn?: string | null
          avg_response_ms?: number | null
          checked_at?: string
          city?: string | null
          cloudflare_proxy?: boolean | null
          consistent?: boolean | null
          country?: string | null
          created_at?: string
          datacenter?: string | null
          diagnosis?: string[] | null
          dnssec?: boolean | null
          domain_expires_at?: string | null
          health_score?: number | null
          id?: string
          ipv4?: string[] | null
          ipv6?: string[] | null
          max_response_ms?: number | null
          min_response_ms?: number | null
          nameservers?: string[] | null
          org?: string | null
          primary_ip?: string | null
          propagation?: NonNullable<Json>
          propagation_pct?: number | null
          records?: NonNullable<Json>
          registrar?: string | null
          resolved_ok?: number
          resolver_count?: number
          resolvers?: NonNullable<Json>
          server_id: string
          status?: string
          ttl_seconds?: number | null
        }
        Update: {
          asn?: string | null
          avg_response_ms?: number | null
          checked_at?: string
          city?: string | null
          cloudflare_proxy?: boolean | null
          consistent?: boolean | null
          country?: string | null
          created_at?: string
          datacenter?: string | null
          diagnosis?: string[] | null
          dnssec?: boolean | null
          domain_expires_at?: string | null
          health_score?: number | null
          id?: string
          ipv4?: string[] | null
          ipv6?: string[] | null
          max_response_ms?: number | null
          min_response_ms?: number | null
          nameservers?: string[] | null
          org?: string | null
          primary_ip?: string | null
          propagation?: NonNullable<Json>
          propagation_pct?: number | null
          records?: NonNullable<Json>
          registrar?: string | null
          resolved_ok?: number
          resolver_count?: number
          resolvers?: NonNullable<Json>
          server_id?: string
          status?: string
          ttl_seconds?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "dns_snapshots_server_id_fkey"
            columns: ["server_id"]
            isOneToOne: false
            referencedRelation: "servers"
            referencedColumns: ["id"]
          },
        ]
      }
      doctor_ai_cache: {
        Row: {
          cache_key: string
          created_at: string
          generated_text: string
        }
        ComputedFields: never
        Insert: {
          cache_key: string
          created_at?: string
          generated_text: string
        }
        Update: {
          cache_key?: string
          created_at?: string
          generated_text?: string
        }
        Relationships: []
      }
      doctor_ai_daily_usage: {
        Row: {
          owner_id: string
          requests: number
          updated_at: string
          usage_day: string
        }
        ComputedFields: never
        Insert: {
          owner_id: string
          requests?: number
          updated_at?: string
          usage_day: string
        }
        Update: {
          owner_id?: string
          requests?: number
          updated_at?: string
          usage_day?: string
        }
        Relationships: []
      }
      evidence_documents: {
        Row: {
          content_type: string
          created_at: string
          expires_at: string | null
          id: string
          incident_id: string | null
          owner_id: string
          server_id: string | null
          storage_path: string | null
          storage_provider: string
          title: string
        }
        ComputedFields: never
        Insert: {
          content_type: string
          created_at?: string
          expires_at?: string | null
          id?: string
          incident_id?: string | null
          owner_id: string
          server_id?: string | null
          storage_path?: string | null
          storage_provider?: string
          title: string
        }
        Update: {
          content_type?: string
          created_at?: string
          expires_at?: string | null
          id?: string
          incident_id?: string | null
          owner_id?: string
          server_id?: string | null
          storage_path?: string | null
          storage_provider?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "evidence_documents_incident_id_fkey"
            columns: ["incident_id"]
            isOneToOne: false
            referencedRelation: "incidents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "evidence_documents_server_id_fkey"
            columns: ["server_id"]
            isOneToOne: false
            referencedRelation: "servers"
            referencedColumns: ["id"]
          },
        ]
      }
      expiry_notices: {
        Row: {
          id: string
          kind: string
          sent_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          kind?: string
          sent_at?: string
          user_id: string
        }
        Update: {
          id?: string
          kind?: string
          sent_at?: string
          user_id?: string
        }
        Relationships: []
      }
      external_service_incidents: {
        Row: {
          created_at: string
          description: string | null
          id: string
          impact_assessment: string | null
          last_update_at: string
          resolved_at: string | null
          service_name: string
          source_url: string | null
          started_at: string
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          impact_assessment?: string | null
          last_update_at?: string
          resolved_at?: string | null
          service_name: string
          source_url?: string | null
          started_at?: string
          status: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          impact_assessment?: string | null
          last_update_at?: string
          resolved_at?: string | null
          service_name?: string
          source_url?: string | null
          started_at?: string
          status?: string
        }
        Relationships: []
      }
      football_broadcast_cache: {
        Row: {
          away_name: string
          channels: string[]
          fixture_key: string
          home_name: string
          match_day: string
          updated_at: string
          verified_at: string
          verified_source: string
        }
        ComputedFields: never
        Insert: {
          away_name: string
          channels?: string[]
          fixture_key: string
          home_name: string
          match_day: string
          updated_at?: string
          verified_at?: string
          verified_source: string
        }
        Update: {
          away_name?: string
          channels?: string[]
          fixture_key?: string
          home_name?: string
          match_day?: string
          updated_at?: string
          verified_at?: string
          verified_source?: string
        }
        Relationships: []
      }
      football_broadcast_lookup_attempts: {
        Row: {
          fixture_key: string
          last_attempt_at: string
          match_day: string
          result: string
        }
        ComputedFields: never
        Insert: {
          fixture_key: string
          last_attempt_at?: string
          match_day: string
          result: string
        }
        Update: {
          fixture_key?: string
          last_attempt_at?: string
          match_day?: string
          result?: string
        }
        Relationships: []
      }
      globalping_auto_confirmations: {
        Row: {
          created_at: string
          finished_at: string | null
          id: string
          measurement_id: string
          probes: NonNullable<Json>
          server_id: string
          status: string
          target_host: string
          verdict: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          finished_at?: string | null
          id?: string
          measurement_id: string
          probes?: NonNullable<Json>
          server_id: string
          status?: string
          target_host: string
          verdict?: string
        }
        Update: {
          created_at?: string
          finished_at?: string | null
          id?: string
          measurement_id?: string
          probes?: NonNullable<Json>
          server_id?: string
          status?: string
          target_host?: string
          verdict?: string
        }
        Relationships: [
          {
            foreignKeyName: "globalping_auto_confirmations_server_id_fkey"
            columns: ["server_id"]
            isOneToOne: false
            referencedRelation: "servers"
            referencedColumns: ["id"]
          },
        ]
      }
      globalping_dns_runs: {
        Row: {
          created_at: string
          error_code: string | null
          id: string
          measurement_id: string | null
          probes_count: number
          server_id: string
          status: string
          summary: NonNullable<Json>
          target_host: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_code?: string | null
          id?: string
          measurement_id?: string | null
          probes_count?: number
          server_id: string
          status?: string
          summary?: NonNullable<Json>
          target_host: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          error_code?: string | null
          id?: string
          measurement_id?: string | null
          probes_count?: number
          server_id?: string
          status?: string
          summary?: NonNullable<Json>
          target_host?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "globalping_dns_runs_server_id_fkey"
            columns: ["server_id"]
            isOneToOne: false
            referencedRelation: "servers"
            referencedColumns: ["id"]
          },
        ]
      }
      guardian_telegram_explanations: {
        Row: {
          alert_key: string
          created_at: string
          explanation: string
        }
        ComputedFields: never
        Insert: {
          alert_key: string
          created_at?: string
          explanation: string
        }
        Update: {
          alert_key?: string
          created_at?: string
          explanation?: string
        }
        Relationships: []
      }
      hub_profiles: {
        Row: {
          banned: boolean
          bio: string | null
          business_count: number
          created_at: string
          handle: string | null
          id: string
          location: string | null
          rating_avg: number
          rating_count: number
          updated_at: string
          verification_doc_path: string | null
          verification_status: Database["public"]["Enums"]["hub_verification_status"]
          verified_at: string | null
        }
        ComputedFields: never
        Insert: {
          banned?: boolean
          bio?: string | null
          business_count?: number
          created_at?: string
          handle?: string | null
          id: string
          location?: string | null
          rating_avg?: number
          rating_count?: number
          updated_at?: string
          verification_doc_path?: string | null
          verification_status?: Database["public"]["Enums"]["hub_verification_status"]
          verified_at?: string | null
        }
        Update: {
          banned?: boolean
          bio?: string | null
          business_count?: number
          created_at?: string
          handle?: string | null
          id?: string
          location?: string | null
          rating_avg?: number
          rating_count?: number
          updated_at?: string
          verification_doc_path?: string | null
          verification_status?: Database["public"]["Enums"]["hub_verification_status"]
          verified_at?: string | null
        }
        Relationships: []
      }
      hub_reports: {
        Row: {
          created_at: string
          detail: string | null
          id: string
          reason: Database["public"]["Enums"]["hub_report_reason"]
          reporter_id: string
          resolved_at: string | null
          resolved_by: string | null
          target_id: string
          target_kind: Database["public"]["Enums"]["hub_report_target"]
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          detail?: string | null
          id?: string
          reason: Database["public"]["Enums"]["hub_report_reason"]
          reporter_id: string
          resolved_at?: string | null
          resolved_by?: string | null
          target_id: string
          target_kind: Database["public"]["Enums"]["hub_report_target"]
        }
        Update: {
          created_at?: string
          detail?: string | null
          id?: string
          reason?: Database["public"]["Enums"]["hub_report_reason"]
          reporter_id?: string
          resolved_at?: string | null
          resolved_by?: string | null
          target_id?: string
          target_kind?: Database["public"]["Enums"]["hub_report_target"]
        }
        Relationships: []
      }
      incidents: {
        Row: {
          alert_sent: boolean
          ended_at: string | null
          failure_count: number
          id: string
          incident_type: string
          last_check_at: string | null
          notified: boolean
          reason: string | null
          regions: string | null
          server_id: string
          started_at: string
        }
        ComputedFields: never
        Insert: {
          alert_sent?: boolean
          ended_at?: string | null
          failure_count?: number
          id?: string
          incident_type?: string
          last_check_at?: string | null
          notified?: boolean
          reason?: string | null
          regions?: string | null
          server_id: string
          started_at?: string
        }
        Update: {
          alert_sent?: boolean
          ended_at?: string | null
          failure_count?: number
          id?: string
          incident_type?: string
          last_check_at?: string | null
          notified?: boolean
          reason?: string | null
          regions?: string | null
          server_id?: string
          started_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "incidents_server_id_fkey"
            columns: ["server_id"]
            isOneToOne: false
            referencedRelation: "servers"
            referencedColumns: ["id"]
          },
        ]
      }
      iptv_alert_state: {
        Row: {
          active: boolean
          created_at: string
          first_seen_at: string | null
          id: string
          kind: string
          last_seen_at: string | null
          notified_at: string | null
          pending_count: number
          recovery_since_at: string | null
          resolved_at: string | null
          server_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          first_seen_at?: string | null
          id?: string
          kind: string
          last_seen_at?: string | null
          notified_at?: string | null
          pending_count?: number
          recovery_since_at?: string | null
          resolved_at?: string | null
          server_id: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          first_seen_at?: string | null
          id?: string
          kind?: string
          last_seen_at?: string | null
          notified_at?: string | null
          pending_count?: number
          recovery_since_at?: string | null
          resolved_at?: string | null
          server_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "iptv_alert_state_server_id_fkey"
            columns: ["server_id"]
            isOneToOne: false
            referencedRelation: "servers"
            referencedColumns: ["id"]
          },
        ]
      }
      iptv_alerts: {
        Row: {
          acknowledged_at: string | null
          created_at: string
          detail: string | null
          id: string
          kind: string
          server_id: string
          severity: string
          title: string
        }
        ComputedFields: never
        Insert: {
          acknowledged_at?: string | null
          created_at?: string
          detail?: string | null
          id?: string
          kind: string
          server_id: string
          severity?: string
          title: string
        }
        Update: {
          acknowledged_at?: string | null
          created_at?: string
          detail?: string | null
          id?: string
          kind?: string
          server_id?: string
          severity?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "iptv_alerts_server_id_fkey"
            columns: ["server_id"]
            isOneToOne: false
            referencedRelation: "servers"
            referencedColumns: ["id"]
          },
        ]
      }
      iptv_catalog_changes: {
        Row: {
          action: string
          category: string | null
          detected_at: string
          external_id: string | null
          id: number
          kind: Database["public"]["Enums"]["iptv_stream_kind"]
          name: string
          server_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          category?: string | null
          detected_at?: string
          external_id?: string | null
          id?: never
          kind: Database["public"]["Enums"]["iptv_stream_kind"]
          name: string
          server_id: string
        }
        Update: {
          action?: string
          category?: string | null
          detected_at?: string
          external_id?: string | null
          id?: never
          kind?: Database["public"]["Enums"]["iptv_stream_kind"]
          name?: string
          server_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "iptv_catalog_changes_server_id_fkey"
            columns: ["server_id"]
            isOneToOne: false
            referencedRelation: "servers"
            referencedColumns: ["id"]
          },
        ]
      }
      iptv_catalog_daily: {
        Row: {
          added_channels: number
          added_movies: number
          added_series: number
          channels: number
          created_at: string
          day: string
          movies: number
          removed_count: number
          series: number
          server_id: string
          sync_ms: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          added_channels?: number
          added_movies?: number
          added_series?: number
          channels?: number
          created_at?: string
          day: string
          movies?: number
          removed_count?: number
          series?: number
          server_id: string
          sync_ms?: number | null
          updated_at?: string
        }
        Update: {
          added_channels?: number
          added_movies?: number
          added_series?: number
          channels?: number
          created_at?: string
          day?: string
          movies?: number
          removed_count?: number
          series?: number
          server_id?: string
          sync_ms?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "iptv_catalog_daily_server_id_fkey"
            columns: ["server_id"]
            isOneToOne: false
            referencedRelation: "servers"
            referencedColumns: ["id"]
          },
        ]
      }
      iptv_catalog_items: {
        Row: {
          category: string | null
          created_at: string
          external_id: string
          first_seen_at: string
          id: number
          kind: Database["public"]["Enums"]["iptv_stream_kind"]
          last_seen_at: string
          name: string
          removed_at: string | null
          server_id: string
          title_key: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          created_at?: string
          external_id: string
          first_seen_at?: string
          id?: never
          kind: Database["public"]["Enums"]["iptv_stream_kind"]
          last_seen_at?: string
          name: string
          removed_at?: string | null
          server_id: string
          title_key: string
          updated_at?: string
        }
        Update: {
          category?: string | null
          created_at?: string
          external_id?: string
          first_seen_at?: string
          id?: never
          kind?: Database["public"]["Enums"]["iptv_stream_kind"]
          last_seen_at?: string
          name?: string
          removed_at?: string | null
          server_id?: string
          title_key?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "iptv_catalog_items_server_id_fkey"
            columns: ["server_id"]
            isOneToOne: false
            referencedRelation: "servers"
            referencedColumns: ["id"]
          },
        ]
      }
      iptv_catalog_matches: {
        Row: {
          catalog_id: string | null
          detected_at: string | null
          external_id: string
          id: string
          raw_name: string
          server_id: string | null
        }
        ComputedFields: never
        Insert: {
          catalog_id?: string | null
          detected_at?: string | null
          external_id: string
          id?: string
          raw_name: string
          server_id?: string | null
        }
        Update: {
          catalog_id?: string | null
          detected_at?: string | null
          external_id?: string
          id?: string
          raw_name?: string
          server_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "iptv_catalog_matches_catalog_id_fkey"
            columns: ["catalog_id"]
            isOneToOne: false
            referencedRelation: "iptv_global_catalog"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "iptv_catalog_matches_server_id_fkey"
            columns: ["server_id"]
            isOneToOne: false
            referencedRelation: "servers"
            referencedColumns: ["id"]
          },
        ]
      }
      iptv_cluster_members: {
        Row: {
          cluster_id: string
          confidence: number
          matched_at: string
          server_id: string
          signals: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          cluster_id: string
          confidence?: number
          matched_at?: string
          server_id: string
          signals?: NonNullable<Json>
        }
        Update: {
          cluster_id?: string
          confidence?: number
          matched_at?: string
          server_id?: string
          signals?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "iptv_cluster_members_cluster_id_fkey"
            columns: ["cluster_id"]
            isOneToOne: false
            referencedRelation: "iptv_server_clusters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "iptv_cluster_members_server_id_fkey"
            columns: ["server_id"]
            isOneToOne: true
            referencedRelation: "servers"
            referencedColumns: ["id"]
          },
        ]
      }
      iptv_global_catalog: {
        Row: {
          first_detected_at: string | null
          first_server_id: string | null
          id: string
          is_rare: boolean | null
          last_detected_at: string | null
          media_type: string
          normalized_name: string
          poster_path: string | null
          release_year: number | null
          servers_found_count: number | null
          title_key: string
          tmdb_checked_at: string | null
          tmdb_id: number | null
          tmdb_status: string
          vote_average: number | null
        }
        ComputedFields: never
        Insert: {
          first_detected_at?: string | null
          first_server_id?: string | null
          id?: string
          is_rare?: boolean | null
          last_detected_at?: string | null
          media_type: string
          normalized_name: string
          poster_path?: string | null
          release_year?: number | null
          servers_found_count?: number | null
          title_key: string
          tmdb_checked_at?: string | null
          tmdb_id?: number | null
          tmdb_status?: string
          vote_average?: number | null
        }
        Update: {
          first_detected_at?: string | null
          first_server_id?: string | null
          id?: string
          is_rare?: boolean | null
          last_detected_at?: string | null
          media_type?: string
          normalized_name?: string
          poster_path?: string | null
          release_year?: number | null
          servers_found_count?: number | null
          title_key?: string
          tmdb_checked_at?: string | null
          tmdb_id?: number | null
          tmdb_status?: string
          vote_average?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "iptv_global_catalog_first_server_id_fkey"
            columns: ["first_server_id"]
            isOneToOne: false
            referencedRelation: "servers"
            referencedColumns: ["id"]
          },
        ]
      }
      iptv_ip_history: {
        Row: {
          changed_at: string
          city: string | null
          country: string | null
          datacenter: string | null
          id: string
          isp: string | null
          new_asn: string | null
          new_ip: string | null
          old_asn: string | null
          old_ip: string | null
          server_id: string
        }
        ComputedFields: never
        Insert: {
          changed_at?: string
          city?: string | null
          country?: string | null
          datacenter?: string | null
          id?: string
          isp?: string | null
          new_asn?: string | null
          new_ip?: string | null
          old_asn?: string | null
          old_ip?: string | null
          server_id: string
        }
        Update: {
          changed_at?: string
          city?: string | null
          country?: string | null
          datacenter?: string | null
          id?: string
          isp?: string | null
          new_asn?: string | null
          new_ip?: string | null
          old_asn?: string | null
          old_ip?: string | null
          server_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "iptv_ip_history_server_id_fkey"
            columns: ["server_id"]
            isOneToOne: false
            referencedRelation: "servers"
            referencedColumns: ["id"]
          },
        ]
      }
      iptv_login_attempts: {
        Row: {
          blocked_until: string | null
          created_at: string
          failures: number
          last_attempt_at: string | null
          last_failure_at: string | null
          last_reason: string | null
          server_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          blocked_until?: string | null
          created_at?: string
          failures?: number
          last_attempt_at?: string | null
          last_failure_at?: string | null
          last_reason?: string | null
          server_id: string
          updated_at?: string
        }
        Update: {
          blocked_until?: string | null
          created_at?: string
          failures?: number
          last_attempt_at?: string | null
          last_failure_at?: string | null
          last_reason?: string | null
          server_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "iptv_login_attempts_server_id_fkey"
            columns: ["server_id"]
            isOneToOne: true
            referencedRelation: "servers"
            referencedColumns: ["id"]
          },
        ]
      }
      iptv_notification_queue: {
        Row: {
          category: string | null
          created_at: string | null
          id: string
          is_first_detection: boolean | null
          is_rare: boolean | null
          kind: string
          name: string
          owner_id: string
          sent_at: string | null
          server_id: string
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          created_at?: string | null
          id?: string
          is_first_detection?: boolean | null
          is_rare?: boolean | null
          kind: string
          name: string
          owner_id: string
          sent_at?: string | null
          server_id: string
        }
        Update: {
          category?: string | null
          created_at?: string | null
          id?: string
          is_first_detection?: boolean | null
          is_rare?: boolean | null
          kind?: string
          name?: string
          owner_id?: string
          sent_at?: string | null
          server_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "iptv_notification_queue_server_id_fkey"
            columns: ["server_id"]
            isOneToOne: false
            referencedRelation: "servers"
            referencedColumns: ["id"]
          },
        ]
      }
      iptv_server_clusters: {
        Row: {
          created_at: string
          id: string
          members_count: number
          name: string
          primary_server_id: string | null
          signals: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          members_count?: number
          name: string
          primary_server_id?: string | null
          signals?: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          members_count?: number
          name?: string
          primary_server_id?: string | null
          signals?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "iptv_server_clusters_primary_server_id_fkey"
            columns: ["primary_server_id"]
            isOneToOne: false
            referencedRelation: "servers"
            referencedColumns: ["id"]
          },
        ]
      }
      iptv_stream_tests: {
        Row: {
          bitrate_kbps: number | null
          buffer_ms: number | null
          codec: string | null
          error: string | null
          id: string
          kind: Database["public"]["Enums"]["iptv_stream_kind"]
          label: string | null
          ok: boolean
          resolution: string | null
          server_id: string
          start_ms: number | null
          sync_id: string | null
          tested_at: string
          total_ms: number | null
        }
        ComputedFields: never
        Insert: {
          bitrate_kbps?: number | null
          buffer_ms?: number | null
          codec?: string | null
          error?: string | null
          id?: string
          kind: Database["public"]["Enums"]["iptv_stream_kind"]
          label?: string | null
          ok?: boolean
          resolution?: string | null
          server_id: string
          start_ms?: number | null
          sync_id?: string | null
          tested_at?: string
          total_ms?: number | null
        }
        Update: {
          bitrate_kbps?: number | null
          buffer_ms?: number | null
          codec?: string | null
          error?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["iptv_stream_kind"]
          label?: string | null
          ok?: boolean
          resolution?: string | null
          server_id?: string
          start_ms?: number | null
          sync_id?: string | null
          tested_at?: string
          total_ms?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "iptv_stream_tests_server_id_fkey"
            columns: ["server_id"]
            isOneToOne: false
            referencedRelation: "servers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "iptv_stream_tests_sync_id_fkey"
            columns: ["sync_id"]
            isOneToOne: false
            referencedRelation: "iptv_syncs"
            referencedColumns: ["id"]
          },
        ]
      }
      iptv_sync_job_items: {
        Row: {
          attempts: number
          created_at: string
          error: string | null
          finished_at: string | null
          id: string
          job_id: string
          movies: number
          series: number
          server_id: string
          started_at: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          created_at?: string
          error?: string | null
          finished_at?: string | null
          id?: string
          job_id: string
          movies?: number
          series?: number
          server_id: string
          started_at?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          attempts?: number
          created_at?: string
          error?: string | null
          finished_at?: string | null
          id?: string
          job_id?: string
          movies?: number
          series?: number
          server_id?: string
          started_at?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "iptv_sync_job_items_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "iptv_sync_jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "iptv_sync_job_items_server_id_fkey"
            columns: ["server_id"]
            isOneToOne: false
            referencedRelation: "servers"
            referencedColumns: ["id"]
          },
        ]
      }
      iptv_sync_jobs: {
        Row: {
          created_at: string
          created_by: string | null
          failed_count: number
          finished_at: string | null
          id: string
          kind: string
          last_error: string | null
          movies_found: number
          processed: number
          series_found: number
          started_at: string | null
          status: string
          success_count: number
          total_servers: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          failed_count?: number
          finished_at?: string | null
          id?: string
          kind?: string
          last_error?: string | null
          movies_found?: number
          processed?: number
          series_found?: number
          started_at?: string | null
          status?: string
          success_count?: number
          total_servers?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          failed_count?: number
          finished_at?: string | null
          id?: string
          kind?: string
          last_error?: string | null
          movies_found?: number
          processed?: number
          series_found?: number
          started_at?: string | null
          status?: string
          success_count?: number
          total_servers?: number
          updated_at?: string
        }
        Relationships: []
      }
      iptv_syncs: {
        Row: {
          api_ms: number | null
          asn: string | null
          avg_region_ms: number | null
          categories: number | null
          channels: number | null
          created_at: string
          datacenter: string | null
          diagnostics: Json | null
          error: string | null
          fastest_region: string | null
          health_score: number | null
          id: string
          ip: string | null
          json_valid: boolean | null
          latency_ms: number | null
          login_checked: boolean
          login_ok: boolean | null
          m3u_bytes: number | null
          m3u_channels: number | null
          m3u_groups: number | null
          mode: Database["public"]["Enums"]["iptv_mode"]
          movies: number | null
          playlist_ok: boolean | null
          series: number | null
          server_id: string
          slowest_region: string | null
          synced_at: string
        }
        ComputedFields: never
        Insert: {
          api_ms?: number | null
          asn?: string | null
          avg_region_ms?: number | null
          categories?: number | null
          channels?: number | null
          created_at?: string
          datacenter?: string | null
          diagnostics?: Json | null
          error?: string | null
          fastest_region?: string | null
          health_score?: number | null
          id?: string
          ip?: string | null
          json_valid?: boolean | null
          latency_ms?: number | null
          login_checked?: boolean
          login_ok?: boolean | null
          m3u_bytes?: number | null
          m3u_channels?: number | null
          m3u_groups?: number | null
          mode?: Database["public"]["Enums"]["iptv_mode"]
          movies?: number | null
          playlist_ok?: boolean | null
          series?: number | null
          server_id: string
          slowest_region?: string | null
          synced_at?: string
        }
        Update: {
          api_ms?: number | null
          asn?: string | null
          avg_region_ms?: number | null
          categories?: number | null
          channels?: number | null
          created_at?: string
          datacenter?: string | null
          diagnostics?: Json | null
          error?: string | null
          fastest_region?: string | null
          health_score?: number | null
          id?: string
          ip?: string | null
          json_valid?: boolean | null
          latency_ms?: number | null
          login_checked?: boolean
          login_ok?: boolean | null
          m3u_bytes?: number | null
          m3u_channels?: number | null
          m3u_groups?: number | null
          mode?: Database["public"]["Enums"]["iptv_mode"]
          movies?: number | null
          playlist_ok?: boolean | null
          series?: number | null
          server_id?: string
          slowest_region?: string | null
          synced_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "iptv_syncs_server_id_fkey"
            columns: ["server_id"]
            isOneToOne: false
            referencedRelation: "servers"
            referencedColumns: ["id"]
          },
        ]
      }
      kuma_heartbeats: {
        Row: {
          checked_at: string
          id: number
          kind: string
          latency_ms: number | null
          message: string | null
          ok: boolean
          server_id: string
        }
        ComputedFields: never
        Insert: {
          checked_at?: string
          id?: number
          kind: string
          latency_ms?: number | null
          message?: string | null
          ok: boolean
          server_id: string
        }
        Update: {
          checked_at?: string
          id?: number
          kind?: string
          latency_ms?: number | null
          message?: string | null
          ok?: boolean
          server_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "kuma_heartbeats_server_id_fkey"
            columns: ["server_id"]
            isOneToOne: false
            referencedRelation: "servers"
            referencedColumns: ["id"]
          },
        ]
      }
      kuma_heartbeats_daily: {
        Row: {
          avg_latency_ms: number | null
          created_at: string
          day: string
          kind: string
          ok_count: number
          server_id: string
          total: number
          uptime_pct: number | null
        }
        ComputedFields: never
        Insert: {
          avg_latency_ms?: number | null
          created_at?: string
          day: string
          kind: string
          ok_count?: number
          server_id: string
          total?: number
          uptime_pct?: number | null
        }
        Update: {
          avg_latency_ms?: number | null
          created_at?: string
          day?: string
          kind?: string
          ok_count?: number
          server_id?: string
          total?: number
          uptime_pct?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "kuma_heartbeats_daily_server_id_fkey"
            columns: ["server_id"]
            isOneToOne: false
            referencedRelation: "servers"
            referencedColumns: ["id"]
          },
        ]
      }
      kuma_heartbeats_hourly: {
        Row: {
          avg_latency_ms: number | null
          created_at: string
          hour: string
          kind: string
          max_latency_ms: number | null
          ok_count: number
          server_id: string
          total: number
        }
        ComputedFields: never
        Insert: {
          avg_latency_ms?: number | null
          created_at?: string
          hour: string
          kind: string
          max_latency_ms?: number | null
          ok_count?: number
          server_id: string
          total?: number
        }
        Update: {
          avg_latency_ms?: number | null
          created_at?: string
          hour?: string
          kind?: string
          max_latency_ms?: number | null
          ok_count?: number
          server_id?: string
          total?: number
        }
        Relationships: [
          {
            foreignKeyName: "kuma_heartbeats_hourly_server_id_fkey"
            columns: ["server_id"]
            isOneToOne: false
            referencedRelation: "servers"
            referencedColumns: ["id"]
          },
        ]
      }
      kuma_incidents: {
        Row: {
          created_at: string
          duration_s: number | null
          ended_at: string | null
          id: string
          kind: string
          reason: string | null
          server_id: string
          started_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          duration_s?: number | null
          ended_at?: string | null
          id?: string
          kind: string
          reason?: string | null
          server_id: string
          started_at?: string
        }
        Update: {
          created_at?: string
          duration_s?: number | null
          ended_at?: string | null
          id?: string
          kind?: string
          reason?: string | null
          server_id?: string
          started_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "kuma_incidents_server_id_fkey"
            columns: ["server_id"]
            isOneToOne: false
            referencedRelation: "servers"
            referencedColumns: ["id"]
          },
        ]
      }
      kuma_monitor_status: {
        Row: {
          active: boolean
          avg_latency_ms: number | null
          cert_days_remaining: number | null
          cert_expires_at: string | null
          created_at: string
          id: string
          kind: string
          last_check_at: string | null
          last_down_duration_s: number | null
          last_down_started_at: string | null
          latency_ms: number | null
          message: string | null
          monitor_id: number | null
          resolved_ip: string | null
          server_id: string
          status: string
          updated_at: string
          uptime_24h: number | null
          uptime_30d: number | null
          uptime_7d: number | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          avg_latency_ms?: number | null
          cert_days_remaining?: number | null
          cert_expires_at?: string | null
          created_at?: string
          id?: string
          kind: string
          last_check_at?: string | null
          last_down_duration_s?: number | null
          last_down_started_at?: string | null
          latency_ms?: number | null
          message?: string | null
          monitor_id?: number | null
          resolved_ip?: string | null
          server_id: string
          status?: string
          updated_at?: string
          uptime_24h?: number | null
          uptime_30d?: number | null
          uptime_7d?: number | null
        }
        Update: {
          active?: boolean
          avg_latency_ms?: number | null
          cert_days_remaining?: number | null
          cert_expires_at?: string | null
          created_at?: string
          id?: string
          kind?: string
          last_check_at?: string | null
          last_down_duration_s?: number | null
          last_down_started_at?: string | null
          latency_ms?: number | null
          message?: string | null
          monitor_id?: number | null
          resolved_ip?: string | null
          server_id?: string
          status?: string
          updated_at?: string
          uptime_24h?: number | null
          uptime_30d?: number | null
          uptime_7d?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "kuma_monitor_status_server_id_fkey"
            columns: ["server_id"]
            isOneToOne: false
            referencedRelation: "servers"
            referencedColumns: ["id"]
          },
        ]
      }
      listings: {
        Row: {
          author_id: string
          category: Database["public"]["Enums"]["listing_category"]
          created_at: string
          currency: string
          description: string
          flagged: boolean
          highlight: boolean
          id: string
          kind: Database["public"]["Enums"]["listing_kind"]
          location: string | null
          price_cents: number | null
          status: Database["public"]["Enums"]["listing_status"]
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          category: Database["public"]["Enums"]["listing_category"]
          created_at?: string
          currency?: string
          description: string
          flagged?: boolean
          highlight?: boolean
          id?: string
          kind: Database["public"]["Enums"]["listing_kind"]
          location?: string | null
          price_cents?: number | null
          status?: Database["public"]["Enums"]["listing_status"]
          title: string
          updated_at?: string
        }
        Update: {
          author_id?: string
          category?: Database["public"]["Enums"]["listing_category"]
          created_at?: string
          currency?: string
          description?: string
          flagged?: boolean
          highlight?: boolean
          id?: string
          kind?: Database["public"]["Enums"]["listing_kind"]
          location?: string | null
          price_cents?: number | null
          status?: Database["public"]["Enums"]["listing_status"]
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      mcp_activity_log: {
        Row: {
          args: Json | null
          client_id: string | null
          created_at: string
          detail: string | null
          id: string
          outcome: string
          tool: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          args?: Json | null
          client_id?: string | null
          created_at?: string
          detail?: string | null
          id?: string
          outcome: string
          tool: string
          user_id: string
        }
        Update: {
          args?: Json | null
          client_id?: string | null
          created_at?: string
          detail?: string | null
          id?: string
          outcome?: string
          tool?: string
          user_id?: string
        }
        Relationships: []
      }
      messages: {
        Row: {
          attachments: Json | null
          body: string
          contact_shared: boolean
          conversation_id: string
          created_at: string
          flagged: boolean
          id: string
          sender_id: string
        }
        ComputedFields: never
        Insert: {
          attachments?: Json | null
          body: string
          contact_shared?: boolean
          conversation_id: string
          created_at?: string
          flagged?: boolean
          id?: string
          sender_id: string
        }
        Update: {
          attachments?: Json | null
          body?: string
          contact_shared?: boolean
          conversation_id?: string
          created_at?: string
          flagged?: boolean
          id?: string
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      monitor_sweeps: {
        Row: {
          errors: number
          finished_at: string | null
          fixed: number
          id: string
          notes: string | null
          offline_found: number
          processed: number
          requeued: number
          stale_reaped: number
          started_at: string
          status: string
          total: number
          trigger: string
        }
        ComputedFields: never
        Insert: {
          errors?: number
          finished_at?: string | null
          fixed?: number
          id?: string
          notes?: string | null
          offline_found?: number
          processed?: number
          requeued?: number
          stale_reaped?: number
          started_at?: string
          status?: string
          total?: number
          trigger?: string
        }
        Update: {
          errors?: number
          finished_at?: string | null
          fixed?: number
          id?: string
          notes?: string | null
          offline_found?: number
          processed?: number
          requeued?: number
          stale_reaped?: number
          started_at?: string
          status?: string
          total?: number
          trigger?: string
        }
        Relationships: []
      }
      monitored_contents: {
        Row: {
          category_name: string | null
          consecutive_failures: number
          container_ext: string | null
          content_type: Database["public"]["Enums"]["content_kind"]
          cover_url: string | null
          created_at: string
          current_status: Database["public"]["Enums"]["content_status"]
          episode_number: number | null
          external_content_id: string
          first_seen_at: string
          http_status: number | null
          id: string
          is_favorite: boolean
          last_checked_at: string | null
          last_error: string | null
          last_online_at: string | null
          last_seen_at: string
          name: string
          parent_external_id: string | null
          priority: number
          reseller_id: string
          response_time_ms: number | null
          season_number: number | null
          server_id: string
          stream_url_encrypted: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category_name?: string | null
          consecutive_failures?: number
          container_ext?: string | null
          content_type: Database["public"]["Enums"]["content_kind"]
          cover_url?: string | null
          created_at?: string
          current_status?: Database["public"]["Enums"]["content_status"]
          episode_number?: number | null
          external_content_id: string
          first_seen_at?: string
          http_status?: number | null
          id?: string
          is_favorite?: boolean
          last_checked_at?: string | null
          last_error?: string | null
          last_online_at?: string | null
          last_seen_at?: string
          name: string
          parent_external_id?: string | null
          priority?: number
          reseller_id: string
          response_time_ms?: number | null
          season_number?: number | null
          server_id: string
          stream_url_encrypted?: string | null
          updated_at?: string
        }
        Update: {
          category_name?: string | null
          consecutive_failures?: number
          container_ext?: string | null
          content_type?: Database["public"]["Enums"]["content_kind"]
          cover_url?: string | null
          created_at?: string
          current_status?: Database["public"]["Enums"]["content_status"]
          episode_number?: number | null
          external_content_id?: string
          first_seen_at?: string
          http_status?: number | null
          id?: string
          is_favorite?: boolean
          last_checked_at?: string | null
          last_error?: string | null
          last_online_at?: string | null
          last_seen_at?: string
          name?: string
          parent_external_id?: string | null
          priority?: number
          reseller_id?: string
          response_time_ms?: number | null
          season_number?: number | null
          server_id?: string
          stream_url_encrypted?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "monitored_contents_server_id_fkey"
            columns: ["server_id"]
            isOneToOne: false
            referencedRelation: "servers"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_queue: {
        Row: {
          channel_id: string
          created_at: string | null
          event: string
          id: string
          message: string
          owner_id: string
          processed: boolean | null
          server_id: string | null
        }
        ComputedFields: never
        Insert: {
          channel_id: string
          created_at?: string | null
          event: string
          id?: string
          message: string
          owner_id: string
          processed?: boolean | null
          server_id?: string | null
        }
        Update: {
          channel_id?: string
          created_at?: string | null
          event?: string
          id?: string
          message?: string
          owner_id?: string
          processed?: boolean | null
          server_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "notification_queue_channel_id_fkey"
            columns: ["channel_id"]
            isOneToOne: false
            referencedRelation: "alert_channels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notification_queue_server_id_fkey"
            columns: ["server_id"]
            isOneToOne: false
            referencedRelation: "servers"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications_log: {
        Row: {
          channel_id: string | null
          event: string
          id: number
          incident_id: string | null
          ok: boolean
          response: string | null
          sent_at: string
          server_id: string | null
        }
        ComputedFields: never
        Insert: {
          channel_id?: string | null
          event: string
          id?: number
          incident_id?: string | null
          ok: boolean
          response?: string | null
          sent_at?: string
          server_id?: string | null
        }
        Update: {
          channel_id?: string | null
          event?: string
          id?: number
          incident_id?: string | null
          ok?: boolean
          response?: string | null
          sent_at?: string
          server_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "notifications_log_channel_id_fkey"
            columns: ["channel_id"]
            isOneToOne: false
            referencedRelation: "alert_channels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_log_incident_id_fkey"
            columns: ["incident_id"]
            isOneToOne: false
            referencedRelation: "incidents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_log_server_id_fkey"
            columns: ["server_id"]
            isOneToOne: false
            referencedRelation: "servers"
            referencedColumns: ["id"]
          },
        ]
      }
      observability_integrations: {
        Row: {
          grafana_enabled: boolean
          grafana_endpoint: string
          grafana_last_export_at: string | null
          grafana_last_export_status: string
          grafana_stack_id: string
          id: number
          posthog_enabled: boolean
          posthog_host: string
          posthog_project_key: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          grafana_enabled?: boolean
          grafana_endpoint?: string
          grafana_last_export_at?: string | null
          grafana_last_export_status?: string
          grafana_stack_id?: string
          id?: number
          posthog_enabled?: boolean
          posthog_host?: string
          posthog_project_key?: string
          updated_at?: string
        }
        Update: {
          grafana_enabled?: boolean
          grafana_endpoint?: string
          grafana_last_export_at?: string | null
          grafana_last_export_status?: string
          grafana_stack_id?: string
          id?: number
          posthog_enabled?: boolean
          posthog_host?: string
          posthog_project_key?: string
          updated_at?: string
        }
        Relationships: []
      }
      payments: {
        Row: {
          amount_cents: number
          api_plan_id: string | null
          created_at: string
          currency: string
          expires_at: string | null
          gross_amount_cents: number | null
          id: string
          method: Database["public"]["Enums"]["payment_method"]
          paid_at: string | null
          payment_type: string | null
          pix_copy_paste: string | null
          pix_qr_code: string | null
          pix_qr_code_base64: string | null
          plan: string | null
          provider: string
          provider_payment_id: string | null
          raw_payload: Json | null
          referral_discount_cents: number
          status: Database["public"]["Enums"]["payment_status"]
          store_product_id: string | null
          subscription_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          api_plan_id?: string | null
          created_at?: string
          currency?: string
          expires_at?: string | null
          gross_amount_cents?: number | null
          id?: string
          method?: Database["public"]["Enums"]["payment_method"]
          paid_at?: string | null
          payment_type?: string | null
          pix_copy_paste?: string | null
          pix_qr_code?: string | null
          pix_qr_code_base64?: string | null
          plan?: string | null
          provider?: string
          provider_payment_id?: string | null
          raw_payload?: Json | null
          referral_discount_cents?: number
          status?: Database["public"]["Enums"]["payment_status"]
          store_product_id?: string | null
          subscription_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          amount_cents?: number
          api_plan_id?: string | null
          created_at?: string
          currency?: string
          expires_at?: string | null
          gross_amount_cents?: number | null
          id?: string
          method?: Database["public"]["Enums"]["payment_method"]
          paid_at?: string | null
          payment_type?: string | null
          pix_copy_paste?: string | null
          pix_qr_code?: string | null
          pix_qr_code_base64?: string | null
          plan?: string | null
          provider?: string
          provider_payment_id?: string | null
          raw_payload?: Json | null
          referral_discount_cents?: number
          status?: Database["public"]["Enums"]["payment_status"]
          store_product_id?: string | null
          subscription_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payments_api_plan_id_fkey"
            columns: ["api_plan_id"]
            isOneToOne: false
            referencedRelation: "api_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_store_product_id_fkey"
            columns: ["store_product_id"]
            isOneToOne: false
            referencedRelation: "store_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "subscriptions"
            referencedColumns: ["id"]
          },
        ]
      }
      payout_requests: {
        Row: {
          admin_note: string | null
          amount_cents: number
          approved_at: string | null
          approved_by: string | null
          created_at: string
          id: string
          paid_at: string | null
          pix_key: string
          pix_name: string
          pix_type: string
          rejected_at: string | null
          requested_at: string
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          admin_note?: string | null
          amount_cents: number
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          id?: string
          paid_at?: string | null
          pix_key: string
          pix_name: string
          pix_type: string
          rejected_at?: string | null
          requested_at?: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          admin_note?: string | null
          amount_cents?: number
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          id?: string
          paid_at?: string | null
          pix_key?: string
          pix_name?: string
          pix_type?: string
          rejected_at?: string | null
          requested_at?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      platform_analytics_events: {
        Row: {
          created_at: string
          event_name: string
          id: number
          scope: string
          screen: string
          session_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_name: string
          id?: never
          scope: string
          screen: string
          session_id: string
        }
        Update: {
          created_at?: string
          event_name?: string
          id?: never
          scope?: string
          screen?: string
          session_id?: string
        }
        Relationships: []
      }
      platform_health_snapshots: {
        Row: {
          avg_latency_ms: number | null
          captured_at: string
          dns_unresolved: number
          incidents_open: number
          servers_degraded: number
          servers_offline: number
          servers_online: number
          servers_paused: number
          servers_total: number
          subscriptions_active: number
          telegram_failed_24h: number
          telegram_pending: number
        }
        ComputedFields: never
        Insert: {
          avg_latency_ms?: number | null
          captured_at?: string
          dns_unresolved: number
          incidents_open: number
          servers_degraded?: number
          servers_offline: number
          servers_online: number
          servers_paused: number
          servers_total: number
          subscriptions_active: number
          telegram_failed_24h: number
          telegram_pending: number
        }
        Update: {
          avg_latency_ms?: number | null
          captured_at?: string
          dns_unresolved?: number
          incidents_open?: number
          servers_degraded?: number
          servers_offline?: number
          servers_online?: number
          servers_paused?: number
          servers_total?: number
          subscriptions_active?: number
          telegram_failed_24h?: number
          telegram_pending?: number
        }
        Relationships: []
      }
      player_activities: {
        Row: {
          content_id: string
          content_type: string
          id: string
          is_favorite: boolean | null
          last_accessed_at: string | null
          metadata: Json | null
          progress: number | null
          session_id: string
        }
        ComputedFields: never
        Insert: {
          content_id: string
          content_type: string
          id?: string
          is_favorite?: boolean | null
          last_accessed_at?: string | null
          metadata?: Json | null
          progress?: number | null
          session_id: string
        }
        Update: {
          content_id?: string
          content_type?: string
          id?: string
          is_favorite?: boolean | null
          last_accessed_at?: string | null
          metadata?: Json | null
          progress?: number | null
          session_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "player_activities_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "player_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      player_favorites: {
        Row: {
          content_id: string
          content_type: string
          created_at: string | null
          id: string
          session_id: string
        }
        ComputedFields: never
        Insert: {
          content_id: string
          content_type: string
          created_at?: string | null
          id?: string
          session_id: string
        }
        Update: {
          content_id?: string
          content_type?: string
          created_at?: string | null
          id?: string
          session_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "player_favorites_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "player_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      player_history: {
        Row: {
          content_id: string
          content_type: string
          duration_seconds: number | null
          id: string
          last_position_seconds: number | null
          session_id: string
          watched_at: string | null
        }
        ComputedFields: never
        Insert: {
          content_id: string
          content_type: string
          duration_seconds?: number | null
          id?: string
          last_position_seconds?: number | null
          session_id: string
          watched_at?: string | null
        }
        Update: {
          content_id?: string
          content_type?: string
          duration_seconds?: number | null
          id?: string
          last_position_seconds?: number | null
          session_id?: string
          watched_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "player_history_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "player_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      player_sessions: {
        Row: {
          created_at: string | null
          device_info: Json | null
          expires_at: string
          id: string
          last_active_at: string | null
          last_ip: unknown
          reseller_id: string
          server_id: string
          token: string
          xtream_pass: string | null
          xtream_user: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          device_info?: Json | null
          expires_at: string
          id?: string
          last_active_at?: string | null
          last_ip?: unknown
          reseller_id: string
          server_id: string
          token: string
          xtream_pass?: string | null
          xtream_user: string
        }
        Update: {
          created_at?: string | null
          device_info?: Json | null
          expires_at?: string
          id?: string
          last_active_at?: string | null
          last_ip?: unknown
          reseller_id?: string
          server_id?: string
          token?: string
          xtream_pass?: string | null
          xtream_user?: string
        }
        Relationships: [
          {
            foreignKeyName: "player_sessions_reseller_id_fkey"
            columns: ["reseller_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_sessions_server_id_fkey"
            columns: ["server_id"]
            isOneToOne: false
            referencedRelation: "servers"
            referencedColumns: ["id"]
          },
        ]
      }
      player_settings: {
        Row: {
          brand_name: string | null
          created_at: string | null
          custom_domain: string | null
          id: string
          is_active: boolean | null
          logo_url: string | null
          primary_color: string | null
          profile_id: string
          secondary_color: string | null
          slug: string | null
          updated_at: string | null
          welcome_message: string | null
        }
        ComputedFields: never
        Insert: {
          brand_name?: string | null
          created_at?: string | null
          custom_domain?: string | null
          id?: string
          is_active?: boolean | null
          logo_url?: string | null
          primary_color?: string | null
          profile_id: string
          secondary_color?: string | null
          slug?: string | null
          updated_at?: string | null
          welcome_message?: string | null
        }
        Update: {
          brand_name?: string | null
          created_at?: string | null
          custom_domain?: string | null
          id?: string
          is_active?: boolean | null
          logo_url?: string | null
          primary_color?: string | null
          profile_id?: string
          secondary_color?: string | null
          slug?: string | null
          updated_at?: string | null
          welcome_message?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "player_settings_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          acquisition_campaign: string | null
          acquisition_content: string | null
          acquisition_placement: string | null
          acquisition_platform: string | null
          acquisition_source: string | null
          avatar_url: string | null
          created_at: string
          credits: number | null
          email: string | null
          full_name: string | null
          id: string
          is_reseller: boolean | null
          owner_account_id: string | null
          parent_id: string | null
          phone: string | null
          phone_normalized: string | null
          referral_code: string | null
          referred_by: string | null
          signup_bonus_days: number
          telegram_alert_style: string | null
          telegram_iptv_style: string | null
          trial_used: boolean
          username: string | null
          whatsapp: string | null
        }
        ComputedFields: never
        Insert: {
          acquisition_campaign?: string | null
          acquisition_content?: string | null
          acquisition_placement?: string | null
          acquisition_platform?: string | null
          acquisition_source?: string | null
          avatar_url?: string | null
          created_at?: string
          credits?: number | null
          email?: string | null
          full_name?: string | null
          id: string
          is_reseller?: boolean | null
          owner_account_id?: string | null
          parent_id?: string | null
          phone?: string | null
          phone_normalized?: string | null
          referral_code?: string | null
          referred_by?: string | null
          signup_bonus_days?: number
          telegram_alert_style?: string | null
          telegram_iptv_style?: string | null
          trial_used?: boolean
          username?: string | null
          whatsapp?: string | null
        }
        Update: {
          acquisition_campaign?: string | null
          acquisition_content?: string | null
          acquisition_placement?: string | null
          acquisition_platform?: string | null
          acquisition_source?: string | null
          avatar_url?: string | null
          created_at?: string
          credits?: number | null
          email?: string | null
          full_name?: string | null
          id?: string
          is_reseller?: boolean | null
          owner_account_id?: string | null
          parent_id?: string | null
          phone?: string | null
          phone_normalized?: string | null
          referral_code?: string | null
          referred_by?: string | null
          signup_bonus_days?: number
          telegram_alert_style?: string | null
          telegram_iptv_style?: string | null
          trial_used?: boolean
          username?: string | null
          whatsapp?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "profiles_owner_account_id_fkey"
            columns: ["owner_account_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      promo_brand_settings: {
        Row: {
          brand_name: string
          logo_url: string | null
          owner_id: string
          primary_color: string
          updated_at: string
          whatsapp: string | null
        }
        ComputedFields: never
        Insert: {
          brand_name?: string
          logo_url?: string | null
          owner_id: string
          primary_color?: string
          updated_at?: string
          whatsapp?: string | null
        }
        Update: {
          brand_name?: string
          logo_url?: string | null
          owner_id?: string
          primary_color?: string
          updated_at?: string
          whatsapp?: string | null
        }
        Relationships: []
      }
      promo_campaigns: {
        Row: {
          campaign_key: string
          created_at: string
          ends_at: string
          owner_id: string
          plan_code: string
          promo_price_cents: number
          starts_at: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          campaign_key: string
          created_at?: string
          ends_at: string
          owner_id: string
          plan_code: string
          promo_price_cents: number
          starts_at: string
          status?: string
          updated_at?: string
        }
        Update: {
          campaign_key?: string
          created_at?: string
          ends_at?: string
          owner_id?: string
          plan_code?: string
          promo_price_cents?: number
          starts_at?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "promo_campaigns_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      promo_generations: {
        Row: {
          caption: string | null
          created_at: string
          format: string
          id: string
          items: NonNullable<Json>
          media_type: string
          owner_id: string
          storage_path: string | null
          template: string
          title: string
        }
        ComputedFields: never
        Insert: {
          caption?: string | null
          created_at?: string
          format: string
          id?: string
          items?: NonNullable<Json>
          media_type: string
          owner_id: string
          storage_path?: string | null
          template: string
          title: string
        }
        Update: {
          caption?: string | null
          created_at?: string
          format?: string
          id?: string
          items?: NonNullable<Json>
          media_type?: string
          owner_id?: string
          storage_path?: string | null
          template?: string
          title?: string
        }
        Relationships: []
      }
      ratings: {
        Row: {
          comment: string | null
          conversation_id: string
          created_at: string
          id: string
          ratee_id: string
          rater_id: string
          stars: number
        }
        ComputedFields: never
        Insert: {
          comment?: string | null
          conversation_id: string
          created_at?: string
          id?: string
          ratee_id: string
          rater_id: string
          stars: number
        }
        Update: {
          comment?: string | null
          conversation_id?: string
          created_at?: string
          id?: string
          ratee_id?: string
          rater_id?: string
          stars?: number
        }
        Relationships: [
          {
            foreignKeyName: "ratings_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      reactivation_campaign_settings: {
        Row: {
          created_at: string | null
          id: string
          last_message: string | null
          last_sent_at: string | null
          total_failed: number | null
          total_sent: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          last_message?: string | null
          last_sent_at?: string | null
          total_failed?: number | null
          total_sent?: number | null
        }
        Update: {
          created_at?: string | null
          id?: string
          last_message?: string | null
          last_sent_at?: string | null
          total_failed?: number | null
          total_sent?: number | null
        }
        Relationships: []
      }
      reactivation_campaigns: {
        Row: {
          created_by: string | null
          error_log: string | null
          finished_at: string | null
          id: string
          message: string | null
          started_at: string
          status: string
          total_failed: number | null
          total_found: number | null
          total_sent: number | null
          total_skipped: number | null
        }
        ComputedFields: never
        Insert: {
          created_by?: string | null
          error_log?: string | null
          finished_at?: string | null
          id?: string
          message?: string | null
          started_at?: string
          status?: string
          total_failed?: number | null
          total_found?: number | null
          total_sent?: number | null
          total_skipped?: number | null
        }
        Update: {
          created_by?: string | null
          error_log?: string | null
          finished_at?: string | null
          id?: string
          message?: string | null
          started_at?: string
          status?: string
          total_failed?: number | null
          total_found?: number | null
          total_sent?: number | null
          total_skipped?: number | null
        }
        Relationships: []
      }
      reactivation_logs: {
        Row: {
          campaign_id: string | null
          created_at: string | null
          error_message: string | null
          id: string
          message_version: string | null
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          campaign_id?: string | null
          created_at?: string | null
          error_message?: string | null
          id?: string
          message_version?: string | null
          status: string
          user_id: string
        }
        Update: {
          campaign_id?: string | null
          created_at?: string | null
          error_message?: string | null
          id?: string
          message_version?: string | null
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reactivation_logs_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "reactivation_campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      referral_commissions: {
        Row: {
          amount_cents: number
          created_at: string
          id: string
          paid_amount_cents: number
          rate_bps: number
          referred_id: string
          referrer_id: string
          reversed_at: string | null
          source_payment_id: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          created_at?: string
          id?: string
          paid_amount_cents: number
          rate_bps?: number
          referred_id: string
          referrer_id: string
          reversed_at?: string | null
          source_payment_id: string
        }
        Update: {
          amount_cents?: number
          created_at?: string
          id?: string
          paid_amount_cents?: number
          rate_bps?: number
          referred_id?: string
          referrer_id?: string
          reversed_at?: string | null
          source_payment_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "referral_commissions_source_payment_id_fkey"
            columns: ["source_payment_id"]
            isOneToOne: true
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
        ]
      }
      referral_credit_redemptions: {
        Row: {
          amount_cents: number
          created_at: string
          owner_id: string
          payment_id: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          created_at?: string
          owner_id: string
          payment_id: string
        }
        Update: {
          amount_cents?: number
          created_at?: string
          owner_id?: string
          payment_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "referral_credit_redemptions_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: true
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
        ]
      }
      referrals: {
        Row: {
          approved_at: string | null
          code_used: string
          converted_at: string | null
          created_at: string
          id: string
          paid_at: string | null
          payout_request_id: string | null
          referred_id: string
          referrer_id: string
          requested_at: string | null
          reward_cents: number
          reward_granted_at: string | null
          status: string
          subscribed_at: string | null
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          code_used: string
          converted_at?: string | null
          created_at?: string
          id?: string
          paid_at?: string | null
          payout_request_id?: string | null
          referred_id: string
          referrer_id: string
          requested_at?: string | null
          reward_cents?: number
          reward_granted_at?: string | null
          status?: string
          subscribed_at?: string | null
        }
        Update: {
          approved_at?: string | null
          code_used?: string
          converted_at?: string | null
          created_at?: string
          id?: string
          paid_at?: string | null
          payout_request_id?: string | null
          referred_id?: string
          referrer_id?: string
          requested_at?: string | null
          reward_cents?: number
          reward_granted_at?: string | null
          status?: string
          subscribed_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "referrals_payout_request_fk"
            columns: ["payout_request_id"]
            isOneToOne: false
            referencedRelation: "payout_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      region_agents: {
        Row: {
          created_at: string
          enabled: boolean
          id: string
          last_report_count: number
          last_seen_at: string | null
          name: string
          region_code: string
          secret_hash: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          enabled?: boolean
          id?: string
          last_report_count?: number
          last_seen_at?: string | null
          name: string
          region_code: string
          secret_hash: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          enabled?: boolean
          id?: string
          last_report_count?: number
          last_seen_at?: string | null
          name?: string
          region_code?: string
          secret_hash?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "region_agents_region_code_fkey"
            columns: ["region_code"]
            isOneToOne: false
            referencedRelation: "check_regions"
            referencedColumns: ["code"]
          },
        ]
      }
      region_checks: {
        Row: {
          checked_at: string
          details: NonNullable<Json>
          error: string | null
          http_status: number | null
          id: string
          latency_ms: number | null
          region_code: string
          server_id: string
          source: string
          status: string
        }
        ComputedFields: never
        Insert: {
          checked_at?: string
          details?: NonNullable<Json>
          error?: string | null
          http_status?: number | null
          id?: string
          latency_ms?: number | null
          region_code: string
          server_id: string
          source?: string
          status: string
        }
        Update: {
          checked_at?: string
          details?: NonNullable<Json>
          error?: string | null
          http_status?: number | null
          id?: string
          latency_ms?: number | null
          region_code?: string
          server_id?: string
          source?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "region_checks_region_code_fkey"
            columns: ["region_code"]
            isOneToOne: false
            referencedRelation: "check_regions"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "region_checks_server_id_fkey"
            columns: ["server_id"]
            isOneToOne: false
            referencedRelation: "servers"
            referencedColumns: ["id"]
          },
        ]
      }
      region_checks_daily: {
        Row: {
          avg_latency_ms: number | null
          created_at: string
          day: string
          downs: number
          downtime_minutes: number
          max_latency_ms: number | null
          region_code: string
          server_id: string
          total: number
          ups: number
          uptime_pct: number | null
        }
        ComputedFields: never
        Insert: {
          avg_latency_ms?: number | null
          created_at?: string
          day: string
          downs?: number
          downtime_minutes?: number
          max_latency_ms?: number | null
          region_code: string
          server_id: string
          total?: number
          ups?: number
          uptime_pct?: number | null
        }
        Update: {
          avg_latency_ms?: number | null
          created_at?: string
          day?: string
          downs?: number
          downtime_minutes?: number
          max_latency_ms?: number | null
          region_code?: string
          server_id?: string
          total?: number
          ups?: number
          uptime_pct?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "region_checks_daily_server_id_fkey"
            columns: ["server_id"]
            isOneToOne: false
            referencedRelation: "servers"
            referencedColumns: ["id"]
          },
        ]
      }
      region_checks_hourly: {
        Row: {
          avg_latency_ms: number | null
          created_at: string
          downs: number
          hour: string
          max_latency_ms: number | null
          region_code: string
          server_id: string
          total: number
          ups: number
        }
        ComputedFields: never
        Insert: {
          avg_latency_ms?: number | null
          created_at?: string
          downs?: number
          hour: string
          max_latency_ms?: number | null
          region_code: string
          server_id: string
          total?: number
          ups?: number
        }
        Update: {
          avg_latency_ms?: number | null
          created_at?: string
          downs?: number
          hour?: string
          max_latency_ms?: number | null
          region_code?: string
          server_id?: string
          total?: number
          ups?: number
        }
        Relationships: [
          {
            foreignKeyName: "region_checks_hourly_server_id_fkey"
            columns: ["server_id"]
            isOneToOne: false
            referencedRelation: "servers"
            referencedColumns: ["id"]
          },
        ]
      }
      reseller_app_config: {
        Row: {
          app_name: string | null
          id: string
          logo_url: string | null
          primary_color: string | null
          reseller_id: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          app_name?: string | null
          id?: string
          logo_url?: string | null
          primary_color?: string | null
          reseller_id: string
          updated_at?: string | null
        }
        Update: {
          app_name?: string | null
          id?: string
          logo_url?: string | null
          primary_color?: string | null
          reseller_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "reseller_app_config_reseller_id_fkey"
            columns: ["reseller_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      reseller_catalog_stats: {
        Row: {
          last_sync_at: string | null
          server_id: string
          total_contents: number | null
          updates_last_7d: number | null
        }
        ComputedFields: never
        Insert: {
          last_sync_at?: string | null
          server_id: string
          total_contents?: number | null
          updates_last_7d?: number | null
        }
        Update: {
          last_sync_at?: string | null
          server_id?: string
          total_contents?: number | null
          updates_last_7d?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "reseller_catalog_stats_server_id_fkey"
            columns: ["server_id"]
            isOneToOne: true
            referencedRelation: "servers"
            referencedColumns: ["id"]
          },
        ]
      }
      reseller_credit_history: {
        Row: {
          amount: number
          created_at: string
          description: string | null
          id: string
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          description?: string | null
          id?: string
          type: string
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          description?: string | null
          id?: string
          type?: string
          user_id?: string
        }
        Relationships: []
      }
      reseller_help_servers: {
        Row: {
          owner_id: string
          server_id: string
        }
        ComputedFields: never
        Insert: {
          owner_id: string
          server_id: string
        }
        Update: {
          owner_id?: string
          server_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reseller_help_servers_server_id_fkey"
            columns: ["server_id"]
            isOneToOne: false
            referencedRelation: "servers"
            referencedColumns: ["id"]
          },
        ]
      }
      reseller_help_settings: {
        Row: {
          created_at: string
          display_name: string
          enabled: boolean
          logo_url: string | null
          owner_id: string
          slug: string
          tagline: string
          updated_at: string
          whatsapp: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_name: string
          enabled?: boolean
          logo_url?: string | null
          owner_id: string
          slug: string
          tagline?: string
          updated_at?: string
          whatsapp?: string | null
        }
        Update: {
          created_at?: string
          display_name?: string
          enabled?: boolean
          logo_url?: string | null
          owner_id?: string
          slug?: string
          tagline?: string
          updated_at?: string
          whatsapp?: string | null
        }
        Relationships: []
      }
      reseller_licenses: {
        Row: {
          created_at: string | null
          expires_at: string | null
          id: string
          metadata: Json | null
          reseller_id: string
          status: Database["public"]["Enums"]["android_play_status"] | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          expires_at?: string | null
          id?: string
          metadata?: Json | null
          reseller_id: string
          status?: Database["public"]["Enums"]["android_play_status"] | null
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          expires_at?: string | null
          id?: string
          metadata?: Json | null
          reseller_id?: string
          status?: Database["public"]["Enums"]["android_play_status"] | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "reseller_licenses_reseller_id_fkey"
            columns: ["reseller_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      reseller_pages: {
        Row: {
          accent_color: string
          created_at: string
          display_name: string
          id: string
          intro: string | null
          logo_url: string | null
          owner_id: string
          primary_color: string
          published: boolean
          show_dns: boolean
          show_novidades: boolean
          show_servers: boolean
          slug: string
          tagline: string
          telegram: string | null
          updated_at: string
          whatsapp: string | null
        }
        ComputedFields: never
        Insert: {
          accent_color?: string
          created_at?: string
          display_name: string
          id?: string
          intro?: string | null
          logo_url?: string | null
          owner_id: string
          primary_color?: string
          published?: boolean
          show_dns?: boolean
          show_novidades?: boolean
          show_servers?: boolean
          slug: string
          tagline?: string
          telegram?: string | null
          updated_at?: string
          whatsapp?: string | null
        }
        Update: {
          accent_color?: string
          created_at?: string
          display_name?: string
          id?: string
          intro?: string | null
          logo_url?: string | null
          owner_id?: string
          primary_color?: string
          published?: boolean
          show_dns?: boolean
          show_novidades?: boolean
          show_servers?: boolean
          slug?: string
          tagline?: string
          telegram?: string | null
          updated_at?: string
          whatsapp?: string | null
        }
        Relationships: []
      }
      reseller_plans: {
        Row: {
          created_at: string | null
          credits_amount: number | null
          duration_days: number
          id: string
          kind: string
          name: string
          price_cents: number
          reseller_id: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          credits_amount?: number | null
          duration_days: number
          id?: string
          kind?: string
          name: string
          price_cents: number
          reseller_id: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          credits_amount?: number | null
          duration_days?: number
          id?: string
          kind?: string
          name?: string
          price_cents?: number
          reseller_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "reseller_plans_reseller_id_fkey"
            columns: ["reseller_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      reseller_settings: {
        Row: {
          annual_price_cents: number | null
          created_at: string
          id: string
          monthly_price_cents: number | null
          pix_key: string | null
          pix_name: string | null
          quarterly_price_cents: number | null
          reseller_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          annual_price_cents?: number | null
          created_at?: string
          id?: string
          monthly_price_cents?: number | null
          pix_key?: string | null
          pix_name?: string | null
          quarterly_price_cents?: number | null
          reseller_id: string
          updated_at?: string
        }
        Update: {
          annual_price_cents?: number | null
          created_at?: string
          id?: string
          monthly_price_cents?: number | null
          pix_key?: string | null
          pix_name?: string | null
          quarterly_price_cents?: number | null
          reseller_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "reseller_settings_reseller_id_fkey"
            columns: ["reseller_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      reseller_status_pages: {
        Row: {
          created_at: string
          description: string
          display_name: string
          is_public: boolean
          owner_id: string
          slug: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string
          display_name: string
          is_public?: boolean
          owner_id: string
          slug: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string
          display_name?: string
          is_public?: boolean
          owner_id?: string
          slug?: string
          updated_at?: string
        }
        Relationships: []
      }
      reseller_tree: {
        Row: {
          created_at: string
          id: string
          owner_id: string
          parent_reseller_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          owner_id: string
          parent_reseller_id?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          owner_id?: string
          parent_reseller_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reseller_tree_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reseller_tree_parent_reseller_id_fkey"
            columns: ["parent_reseller_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reseller_tree_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      reseller_wallet: {
        Row: {
          credits: number
          id: string
          reseller_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          credits?: number
          id?: string
          reseller_id: string
          updated_at?: string
        }
        Update: {
          credits?: number
          id?: string
          reseller_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "reseller_wallet_reseller_id_fkey"
            columns: ["reseller_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      security_audit_log: {
        Row: {
          action: string
          actor_id: string | null
          actor_label: string | null
          created_at: string
          id: string
          ip_hash: string | null
          metadata: NonNullable<Json>
          severity: string
          target: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          actor_label?: string | null
          created_at?: string
          id?: string
          ip_hash?: string | null
          metadata?: NonNullable<Json>
          severity?: string
          target?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          actor_label?: string | null
          created_at?: string
          id?: string
          ip_hash?: string | null
          metadata?: NonNullable<Json>
          severity?: string
          target?: string | null
        }
        Relationships: []
      }
      server_analysis: {
        Row: {
          analyzed_at: string
          asn: string | null
          cdn_provider: string | null
          cert_history: Json | null
          city: string | null
          country: string | null
          ipv4: string[] | null
          ipv6: string[] | null
          is_cloudflare: boolean | null
          nameservers: string[] | null
          org: string | null
          raw: Json | null
          response_ms: number | null
          server_id: string
          ssl_algorithm: string | null
          ssl_expires_at: string | null
          ssl_issuer: string | null
          ttl_seconds: number | null
        }
        ComputedFields: never
        Insert: {
          analyzed_at?: string
          asn?: string | null
          cdn_provider?: string | null
          cert_history?: Json | null
          city?: string | null
          country?: string | null
          ipv4?: string[] | null
          ipv6?: string[] | null
          is_cloudflare?: boolean | null
          nameservers?: string[] | null
          org?: string | null
          raw?: Json | null
          response_ms?: number | null
          server_id: string
          ssl_algorithm?: string | null
          ssl_expires_at?: string | null
          ssl_issuer?: string | null
          ttl_seconds?: number | null
        }
        Update: {
          analyzed_at?: string
          asn?: string | null
          cdn_provider?: string | null
          cert_history?: Json | null
          city?: string | null
          country?: string | null
          ipv4?: string[] | null
          ipv6?: string[] | null
          is_cloudflare?: boolean | null
          nameservers?: string[] | null
          org?: string | null
          raw?: Json | null
          response_ms?: number | null
          server_id?: string
          ssl_algorithm?: string | null
          ssl_expires_at?: string | null
          ssl_issuer?: string | null
          ttl_seconds?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "server_analysis_server_id_fkey"
            columns: ["server_id"]
            isOneToOne: true
            referencedRelation: "servers"
            referencedColumns: ["id"]
          },
        ]
      }
      server_perf_runs: {
        Row: {
          api_ms: number | null
          error: string | null
          id: string
          measured_at: string
          ok: boolean
          open_max_ms: number | null
          open_min_ms: number | null
          open_ms: number | null
          samples: number
          server_id: string
          source: string
          state: string
          total_ms: number | null
        }
        ComputedFields: never
        Insert: {
          api_ms?: number | null
          error?: string | null
          id?: string
          measured_at?: string
          ok?: boolean
          open_max_ms?: number | null
          open_min_ms?: number | null
          open_ms?: number | null
          samples?: number
          server_id: string
          source?: string
          state?: string
          total_ms?: number | null
        }
        Update: {
          api_ms?: number | null
          error?: string | null
          id?: string
          measured_at?: string
          ok?: boolean
          open_max_ms?: number | null
          open_min_ms?: number | null
          open_ms?: number | null
          samples?: number
          server_id?: string
          source?: string
          state?: string
          total_ms?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "server_perf_runs_server_id_fkey"
            columns: ["server_id"]
            isOneToOne: false
            referencedRelation: "servers"
            referencedColumns: ["id"]
          },
        ]
      }
      servers: {
        Row: {
          auto_excluded_at: string | null
          catalog_hash: string | null
          catalog_sync_ms: number | null
          catalog_synced_at: string | null
          category: string | null
          check_priority: number
          consecutive_failures: number
          created_at: string
          current_status: Database["public"]["Enums"]["server_status"]
          description: string | null
          dns_enabled: boolean
          dns_failure_count: number
          dns_health_score: number | null
          dns_interval_minutes: number
          dns_last_failure_at: string | null
          dns_last_success_at: string | null
          dns_recovery_last_probe_at: string | null
          dns_recovery_success_streak: number
          dns_regions: Json | null
          dns_state_changed_at: string | null
          dns_status: string
          failure_threshold: number
          health_score: number | null
          host: string
          host_changed_at: string | null
          id: string
          interval_seconds: number
          iptv_detected: Database["public"]["Enums"]["iptv_kind"]
          iptv_interval_minutes: number
          iptv_mode: Database["public"]["Enums"]["iptv_mode"]
          iptv_password: string | null
          iptv_sample_size: number
          iptv_stream_tests: boolean
          iptv_username: string | null
          is_public: boolean
          kuma_api_id: number | null
          kuma_dns_id: number | null
          kuma_enabled: boolean
          kuma_error: string | null
          kuma_http_id: number | null
          kuma_ping_id: number | null
          kuma_ssl_id: number | null
          kuma_synced_at: string | null
          kuma_tcp_id: number | null
          kuma_tcp_port: number
          last_checked_at: string | null
          last_dns_check_at: string | null
          last_error: string | null
          last_failure_at: string | null
          last_http_status: number | null
          last_iptv_sync_at: string | null
          last_latency_ms: number | null
          last_state_change_at: string | null
          last_success_at: string | null
          monitoring_paused: boolean
          name: string
          next_check_at: string | null
          owner_id: string
          paused_at: string | null
          paused_reason: string | null
          public_display_name: string | null
          public_dns_label: string | null
          public_slug: string | null
          server_group: string | null
          show_on_reseller_page: boolean
          ssl_days_remaining: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auto_excluded_at?: string | null
          catalog_hash?: string | null
          catalog_sync_ms?: number | null
          catalog_synced_at?: string | null
          category?: string | null
          check_priority?: number
          consecutive_failures?: number
          created_at?: string
          current_status?: Database["public"]["Enums"]["server_status"]
          description?: string | null
          dns_enabled?: boolean
          dns_failure_count?: number
          dns_health_score?: number | null
          dns_interval_minutes?: number
          dns_last_failure_at?: string | null
          dns_last_success_at?: string | null
          dns_recovery_last_probe_at?: string | null
          dns_recovery_success_streak?: number
          dns_regions?: Json | null
          dns_state_changed_at?: string | null
          dns_status?: string
          failure_threshold?: number
          health_score?: number | null
          host: string
          host_changed_at?: string | null
          id?: string
          interval_seconds?: number
          iptv_detected?: Database["public"]["Enums"]["iptv_kind"]
          iptv_interval_minutes?: number
          iptv_mode?: Database["public"]["Enums"]["iptv_mode"]
          iptv_password?: string | null
          iptv_sample_size?: number
          iptv_stream_tests?: boolean
          iptv_username?: string | null
          is_public?: boolean
          kuma_api_id?: number | null
          kuma_dns_id?: number | null
          kuma_enabled?: boolean
          kuma_error?: string | null
          kuma_http_id?: number | null
          kuma_ping_id?: number | null
          kuma_ssl_id?: number | null
          kuma_synced_at?: string | null
          kuma_tcp_id?: number | null
          kuma_tcp_port?: number
          last_checked_at?: string | null
          last_dns_check_at?: string | null
          last_error?: string | null
          last_failure_at?: string | null
          last_http_status?: number | null
          last_iptv_sync_at?: string | null
          last_latency_ms?: number | null
          last_state_change_at?: string | null
          last_success_at?: string | null
          monitoring_paused?: boolean
          name: string
          next_check_at?: string | null
          owner_id: string
          paused_at?: string | null
          paused_reason?: string | null
          public_display_name?: string | null
          public_dns_label?: string | null
          public_slug?: string | null
          server_group?: string | null
          show_on_reseller_page?: boolean
          ssl_days_remaining?: number | null
          updated_at?: string
        }
        Update: {
          auto_excluded_at?: string | null
          catalog_hash?: string | null
          catalog_sync_ms?: number | null
          catalog_synced_at?: string | null
          category?: string | null
          check_priority?: number
          consecutive_failures?: number
          created_at?: string
          current_status?: Database["public"]["Enums"]["server_status"]
          description?: string | null
          dns_enabled?: boolean
          dns_failure_count?: number
          dns_health_score?: number | null
          dns_interval_minutes?: number
          dns_last_failure_at?: string | null
          dns_last_success_at?: string | null
          dns_recovery_last_probe_at?: string | null
          dns_recovery_success_streak?: number
          dns_regions?: Json | null
          dns_state_changed_at?: string | null
          dns_status?: string
          failure_threshold?: number
          health_score?: number | null
          host?: string
          host_changed_at?: string | null
          id?: string
          interval_seconds?: number
          iptv_detected?: Database["public"]["Enums"]["iptv_kind"]
          iptv_interval_minutes?: number
          iptv_mode?: Database["public"]["Enums"]["iptv_mode"]
          iptv_password?: string | null
          iptv_sample_size?: number
          iptv_stream_tests?: boolean
          iptv_username?: string | null
          is_public?: boolean
          kuma_api_id?: number | null
          kuma_dns_id?: number | null
          kuma_enabled?: boolean
          kuma_error?: string | null
          kuma_http_id?: number | null
          kuma_ping_id?: number | null
          kuma_ssl_id?: number | null
          kuma_synced_at?: string | null
          kuma_tcp_id?: number | null
          kuma_tcp_port?: number
          last_checked_at?: string | null
          last_dns_check_at?: string | null
          last_error?: string | null
          last_failure_at?: string | null
          last_http_status?: number | null
          last_iptv_sync_at?: string | null
          last_latency_ms?: number | null
          last_state_change_at?: string | null
          last_success_at?: string | null
          monitoring_paused?: boolean
          name?: string
          next_check_at?: string | null
          owner_id?: string
          paused_at?: string | null
          paused_reason?: string | null
          public_display_name?: string | null
          public_dns_label?: string | null
          public_slug?: string | null
          server_group?: string | null
          show_on_reseller_page?: boolean
          ssl_days_remaining?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      signup_attempts: {
        Row: {
          category: string | null
          created_at: string
          email_norm: string | null
          fingerprint: string | null
          full_name: string | null
          id: string
          identity_hash: string | null
          ip_hash: string | null
          ip_masked: string | null
          phone_norm: string | null
          reason: string | null
          risk_score: number
          status: string
          technical_detail: string | null
          user_agent: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          created_at?: string
          email_norm?: string | null
          fingerprint?: string | null
          full_name?: string | null
          id?: string
          identity_hash?: string | null
          ip_hash?: string | null
          ip_masked?: string | null
          phone_norm?: string | null
          reason?: string | null
          risk_score?: number
          status: string
          technical_detail?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          category?: string | null
          created_at?: string
          email_norm?: string | null
          fingerprint?: string | null
          full_name?: string | null
          id?: string
          identity_hash?: string | null
          ip_hash?: string | null
          ip_masked?: string | null
          phone_norm?: string | null
          reason?: string | null
          risk_score?: number
          status?: string
          technical_detail?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      signup_blocks: {
        Row: {
          attempts: number
          blocked_until: string
          created_at: string
          key: string
          reason: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          blocked_until: string
          created_at?: string
          key: string
          reason: string
          updated_at?: string
        }
        Update: {
          attempts?: number
          blocked_until?: string
          created_at?: string
          key?: string
          reason?: string
          updated_at?: string
        }
        Relationships: []
      }
      signup_payment_email_log: {
        Row: {
          created_at: string
          email: string
          error_code: string | null
          message_id: string | null
          sent_at: string | null
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          error_code?: string | null
          message_id?: string | null
          sent_at?: string | null
          status: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          email?: string
          error_code?: string | null
          message_id?: string | null
          sent_at?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "signup_payment_email_log_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      store_products: {
        Row: {
          created_at: string | null
          description: string | null
          id: string
          image_url: string | null
          is_active: boolean | null
          name: string
          price: number
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          description?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean | null
          name: string
          price: number
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          description?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean | null
          name?: string
          price?: number
          updated_at?: string | null
        }
        Relationships: []
      }
      store_settings: {
        Row: {
          key: string
          updated_at: string | null
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string | null
          value: NonNullable<Json>
        }
        Update: {
          key?: string
          updated_at?: string | null
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      subscription_expiry_email_log: {
        Row: {
          created_at: string
          email: string
          error_code: string | null
          message_id: string | null
          sent_at: string | null
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          error_code?: string | null
          message_id?: string | null
          sent_at?: string | null
          status: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          email?: string
          error_code?: string | null
          message_id?: string | null
          sent_at?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscription_expiry_email_log_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      subscriptions: {
        Row: {
          cancelled_at: string | null
          created_at: string
          expires_at: string
          id: string
          plan: Database["public"]["Enums"]["plan_type"]
          started_at: string
          status: Database["public"]["Enums"]["subscription_status"]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cancelled_at?: string | null
          created_at?: string
          expires_at: string
          id?: string
          plan?: Database["public"]["Enums"]["plan_type"]
          started_at?: string
          status?: Database["public"]["Enums"]["subscription_status"]
          updated_at?: string
          user_id: string
        }
        Update: {
          cancelled_at?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          plan?: Database["public"]["Enums"]["plan_type"]
          started_at?: string
          status?: Database["public"]["Enums"]["subscription_status"]
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      telegram_billing_preferences: {
        Row: {
          enabled: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          enabled?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          enabled?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      telegram_catalog_search_sessions: {
        Row: {
          chat_id: string
          created_at: string
          expires_at: string
          id: string
          owner_id: string
          title: string | null
        }
        ComputedFields: never
        Insert: {
          chat_id: string
          created_at?: string
          expires_at?: string
          id?: string
          owner_id: string
          title?: string | null
        }
        Update: {
          chat_id?: string
          created_at?: string
          expires_at?: string
          id?: string
          owner_id?: string
          title?: string | null
        }
        Relationships: []
      }
      telegram_digests: {
        Row: {
          had_news: boolean
          id: string
          kind: string
          period_end: string
          period_start: string
          sent_at: string
          summary: NonNullable<Json>
          user_id: string
        }
        ComputedFields: never
        Insert: {
          had_news?: boolean
          id?: string
          kind: string
          period_end?: string
          period_start: string
          sent_at?: string
          summary?: NonNullable<Json>
          user_id: string
        }
        Update: {
          had_news?: boolean
          id?: string
          kind?: string
          period_end?: string
          period_start?: string
          sent_at?: string
          summary?: NonNullable<Json>
          user_id?: string
        }
        Relationships: []
      }
      telegram_outbox: {
        Row: {
          alert_event: string | null
          attempts: number
          channel_id: string | null
          created_at: string
          delivered_at: string | null
          id: string
          idempotency_key: string
          incident_id: string | null
          last_error: string | null
          max_attempts: number
          next_attempt_at: string
          server_id: string | null
          source: string
          status: string
          target: string
          text: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          alert_event?: string | null
          attempts?: number
          channel_id?: string | null
          created_at?: string
          delivered_at?: string | null
          id?: string
          idempotency_key: string
          incident_id?: string | null
          last_error?: string | null
          max_attempts?: number
          next_attempt_at?: string
          server_id?: string | null
          source?: string
          status?: string
          target: string
          text: string
          updated_at?: string
        }
        Update: {
          alert_event?: string | null
          attempts?: number
          channel_id?: string | null
          created_at?: string
          delivered_at?: string | null
          id?: string
          idempotency_key?: string
          incident_id?: string | null
          last_error?: string | null
          max_attempts?: number
          next_attempt_at?: string
          server_id?: string | null
          source?: string
          status?: string
          target?: string
          text?: string
          updated_at?: string
        }
        Relationships: []
      }
      tmdb_cache: {
        Row: {
          cache_key: string
          created_at: string
          expires_at: string
          payload: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          cache_key: string
          created_at?: string
          expires_at: string
          payload: NonNullable<Json>
        }
        Update: {
          cache_key?: string
          created_at?: string
          expires_at?: string
          payload?: NonNullable<Json>
        }
        Relationships: []
      }
      tmdb_content_history: {
        Row: {
          discovery_server_id: string | null
          first_detected_at: string | null
          id: string
          last_detected_at: string | null
          media_type: string
          servers_found_count: number | null
          title_key: string
          tmdb_id: number | null
        }
        ComputedFields: never
        Insert: {
          discovery_server_id?: string | null
          first_detected_at?: string | null
          id?: string
          last_detected_at?: string | null
          media_type: string
          servers_found_count?: number | null
          title_key: string
          tmdb_id?: number | null
        }
        Update: {
          discovery_server_id?: string | null
          first_detected_at?: string | null
          id?: string
          last_detected_at?: string | null
          media_type?: string
          servers_found_count?: number | null
          title_key?: string
          tmdb_id?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "tmdb_content_history_discovery_server_id_fkey"
            columns: ["discovery_server_id"]
            isOneToOne: false
            referencedRelation: "servers"
            referencedColumns: ["id"]
          },
        ]
      }
      tmdb_follows: {
        Row: {
          created_at: string
          id: string
          media_type: string
          poster_path: string | null
          release_date: string | null
          title: string
          title_key: string
          tmdb_id: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          media_type: string
          poster_path?: string | null
          release_date?: string | null
          title: string
          title_key: string
          tmdb_id: number
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          media_type?: string
          poster_path?: string | null
          release_date?: string | null
          title?: string
          title_key?: string
          tmdb_id?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_achievements: {
        Row: {
          achievement_code: string
          id: string
          server_id: string | null
          unlocked_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          achievement_code: string
          id?: string
          server_id?: string | null
          unlocked_at?: string
          user_id: string
        }
        Update: {
          achievement_code?: string
          id?: string
          server_id?: string | null
          unlocked_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_achievements_achievement_code_fkey"
            columns: ["achievement_code"]
            isOneToOne: false
            referencedRelation: "achievements"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "user_achievements_server_id_fkey"
            columns: ["server_id"]
            isOneToOne: false
            referencedRelation: "servers"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      visual_audit_checks: {
        Row: {
          checked_at: string | null
          created_at: string
          diagnostic: string | null
          duration_ms: number | null
          http_status: number | null
          id: string
          label: string
          owner_id: string
          probe_mode: string
          screenshot_storage_path: string | null
          status: string
          target_url: string
        }
        ComputedFields: never
        Insert: {
          checked_at?: string | null
          created_at?: string
          diagnostic?: string | null
          duration_ms?: number | null
          http_status?: number | null
          id?: string
          label: string
          owner_id: string
          probe_mode?: string
          screenshot_storage_path?: string | null
          status?: string
          target_url: string
        }
        Update: {
          checked_at?: string | null
          created_at?: string
          diagnostic?: string | null
          duration_ms?: number | null
          http_status?: number | null
          id?: string
          label?: string
          owner_id?: string
          probe_mode?: string
          screenshot_storage_path?: string | null
          status?: string
          target_url?: string
        }
        Relationships: []
      }
      vitrine_ai_daily_quota: {
        Row: {
          created_at: string
          owner_id: string
          quota_day: string
          updated_at: string
          used_count: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          owner_id: string
          quota_day: string
          updated_at?: string
          used_count?: number
        }
        Update: {
          created_at?: string
          owner_id?: string
          quota_day?: string
          updated_at?: string
          used_count?: number
        }
        Relationships: []
      }
      vitrine_video_render_audit: {
        Row: {
          actor_id: string
          audio_requested: boolean
          brand_owner_id: string
          bytes_out: number | null
          created_at: string
          error_code: string | null
          id: string
          media_type: string
          output_format: string
          request_id: string
          seconds: number
          status: string
          tmdb_id: number
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          audio_requested?: boolean
          brand_owner_id: string
          bytes_out?: number | null
          created_at?: string
          error_code?: string | null
          id?: string
          media_type: string
          output_format: string
          request_id?: string
          seconds: number
          status: string
          tmdb_id: number
        }
        Update: {
          actor_id?: string
          audio_requested?: boolean
          brand_owner_id?: string
          bytes_out?: number | null
          created_at?: string
          error_code?: string | null
          id?: string
          media_type?: string
          output_format?: string
          request_id?: string
          seconds?: number
          status?: string
          tmdb_id?: number
        }
        Relationships: []
      }
      vitrine_video_templates: {
        Row: {
          active: boolean
          created_at: string
          created_by: string
          description: string
          duration_seconds: number
          height: number
          id: string
          size_bytes: number
          sort_order: number
          storage_path: string
          title: string
          width: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          created_by: string
          description?: string
          duration_seconds: number
          height: number
          id?: string
          size_bytes: number
          sort_order?: number
          storage_path: string
          title: string
          width: number
        }
        Update: {
          active?: boolean
          created_at?: string
          created_by?: string
          description?: string
          duration_seconds?: number
          height?: number
          id?: string
          size_bytes?: number
          sort_order?: number
          storage_path?: string
          title?: string
          width?: number
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      acquire_diagnostic_lock: {
        Args: { p_lock_key: string }
        Returns: boolean
      }
      acquire_diagnostic_slot_v2: {
        Args: {
          p_is_admin: boolean
          p_max_server_concurrent?: number
          p_server_id: string
          p_user_id: string
        }
        Returns: Json
      }
      activate_free_trial: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_add_credits: {
        Args: { _amount: number; _description?: string; _user_id: string }
        Returns: undefined
      }
      admin_approve_payout: { Args: { _id: string }; Returns: undefined }
      admin_grant_subscription: {
        Args: {
          _days: number
          _plan: Database["public"]["Enums"]["plan_type"]
          _user_id: string
        }
        Returns: Json
      }
      admin_list_payout_requests: {
        Args: Record<PropertyKey, never>
        Returns: {
          admin_note: string
          amount_cents: number
          approved_at: string
          id: string
          paid_at: string
          pix_key: string
          pix_name: string
          pix_type: string
          referral_count: number
          rejected_at: string
          requested_at: string
          status: string
          user_email: string
          user_id: string
          user_name: string
          user_phone: string
        }[]
      }
      admin_mark_payout_paid: { Args: { _id: string }; Returns: undefined }
      admin_reject_payout: {
        Args: { _id: string; _note?: string }
        Returns: undefined
      }
      admin_signup_security_report: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      admin_unblock_signup: { Args: { _key: string }; Returns: boolean }
      api_consume_rate_limit: {
        Args: {
          p_bucket: string
          p_key_hash: string
          p_limit: number
          p_window_start: string
        }
        Returns: {
          allowed: boolean
          hits: number
        }[]
      }
      api_get_or_create_resource_id: {
        Args: {
          p_account_id: string
          p_internal_id: string
          p_public_id: string
          p_resource_type: string
        }
        Returns: string
      }
      api_monthly_usage: {
        Args: { p_account_id: string; p_environment: string }
        Returns: number
      }
      api_record_usage: {
        Args: {
          p_account_id: string
          p_duration_ms: number
          p_endpoint: string
          p_environment: string
          p_key_id: string
          p_status_code: number
          p_usage_date: string
        }
        Returns: undefined
      }
      app_partner_pgnet_tick: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      check_circuit_breaker: { Args: { p_server_id: string }; Returns: string }
      claim_telegram_outbox: {
        Args: { _limit?: number }
        Returns: {
          alert_event: string | null
          attempts: number
          channel_id: string | null
          created_at: string
          delivered_at: string | null
          id: string
          idempotency_key: string
          incident_id: string | null
          last_error: string | null
          max_attempts: number
          next_attempt_at: string
          server_id: string | null
          source: string
          status: string
          target: string
          text: string
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "telegram_outbox"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      claim_vitrine_ai_art: { Args: Record<PropertyKey, never>; Returns: Json }
      cleanup_diagnostic_slots: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      content_health_overview: { Args: { _server_id?: string }; Returns: Json }
      conversation_participants_match: {
        Args: {
          _buyer_id: string
          _id: string
          _listing_id: string
          _seller_id: string
        }
        Returns: boolean
      }
      conversation_seller_is_listing_author: {
        Args: { _listing_id: string; _seller_id: string }
        Returns: boolean
      }
      delete_server: { Args: { _id: string }; Returns: boolean }
      evaluate_achievements: { Args: { _user_id: string }; Returns: number }
      finalize_approved_payment: {
        Args: {
          _paid_at?: string
          _payment_id: string
          _provider_payment_id: string
          _raw_payload: Json
        }
        Returns: {
          applied: boolean
          expires_at: string
          plan: Database["public"]["Enums"]["plan_type"]
          user_id: string
        }[]
      }
      finalize_referral_credit_payment: {
        Args: { _payment_id: string }
        Returns: {
          applied: boolean
          expires_at: string
        }[]
      }
      generate_referral_code: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      get_admin_paused_owners: {
        Args: Record<PropertyKey, never>
        Returns: {
          account_type: string
          credits: number
          email: string
          expires_at: string
          full_name: string
          last_paused_at: string
          owner_id: string
          paused_reason: string
          paused_servers: number
          subscription_status: string
          total_servers: number
        }[]
      }
      get_admin_resellers: {
        Args: Record<PropertyKey, never>
        Returns: {
          client_count: number
          created_at: string
          credits: number
          email: string
          full_name: string
          id: string
          last_activity_at: string
          phone: string
          sub_reseller_count: number
        }[]
      }
      get_admin_resellers_v2: {
        Args: Record<PropertyKey, never>
        Returns: {
          client_count: number
          created_at: string
          credits: number
          email: string
          full_name: string
          id: string
          last_activity_at: string
          owner_id: string
          parent_id: string
          sub_reseller_count: number
        }[]
      }
      get_admin_stats: { Args: Record<PropertyKey, never>; Returns: Json }
      get_admin_telegram_delivery_health: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_admin_users: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          days_remaining: number
          email: string
          expires_at: string
          full_name: string
          id: string
          is_admin: boolean
          last_payment_at: string
          phone: string
          plan: Database["public"]["Enums"]["plan_type"]
          status: Database["public"]["Enums"]["subscription_status"]
          total_paid_cents: number
        }[]
      }
      get_admin_users_v2: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          credits: number
          days_remaining: number
          email: string
          expires_at: string
          full_name: string
          id: string
          is_admin: boolean
          is_reseller: boolean
          last_payment_at: string
          owner_id: string
          parent_id: string
          phone: string
          plan: Database["public"]["Enums"]["plan_type"]
          status: Database["public"]["Enums"]["subscription_status"]
          total_paid_cents: number
        }[]
      }
      get_catalog_update_ranking: {
        Args: { _limit?: number }
        Returns: {
          name: string
          total: number
          updates: number
        }[]
      }
      get_correlation_overview: { Args: { _server_id: string }; Returns: Json }
      get_iptv_radar_stats: { Args: Record<PropertyKey, never>; Returns: Json }
      get_iptv_ranking: {
        Args: { _limit?: number }
        Returns: {
          api_ms: number
          categories: number
          channels: number
          health_score: number
          is_mine: boolean
          latency_ms: number
          movies: number
          name: string
          series: number
          server_id: string
          synced_at: string
        }[]
      }
      get_iptv_server_rank: { Args: { _server_id: string }; Returns: Json }
      get_my_parent_id: { Args: Record<PropertyKey, never>; Returns: string }
      get_owner_account_id: { Args: { _user_id: string }; Returns: string }
      get_parent_reseller_pricing: {
        Args: { _reseller_id: string }
        Returns: {
          annual_price_cents: number
          monthly_price_cents: number
          quarterly_price_cents: number
          reseller_id: string
        }[]
      }
      get_performance_ranking: {
        Args: { _limit?: number }
        Returns: {
          api_ms: number
          health_score: number
          host: string
          last_measured_at: string
          measurements: number
          name: string
          open_avg_ms: number
          open_best_ms: number
          open_ms: number
          open_ms_24h: number
          open_worst_ms: number
          server_id: string
          stability_pct: number
          status: string
        }[]
      }
      get_public_checks: {
        Args: { _limit?: number; _slug: string }
        Returns: {
          checked_at: string
          latency_ms: number
          status: Database["public"]["Enums"]["server_status"]
        }[]
      }
      get_public_dns_list: {
        Args: Record<PropertyKey, never>
        Returns: {
          current_status: Database["public"]["Enums"]["server_status"]
          last_checked_at: string
          name: string
        }[]
      }
      get_public_help_resolutions: {
        Args: { _error_kind: string; _server_id: string; _slug: string }
        Returns: Json
      }
      get_public_region_checks: {
        Args: { _limit?: number; _minutes?: number; _slug: string }
        Returns: {
          checked_at: string
          latency_ms: number
          region_code: string
          status: string
        }[]
      }
      get_public_reseller_help: { Args: { _slug: string }; Returns: Json }
      get_public_reseller_status: { Args: { _slug: string }; Returns: Json }
      get_public_status: {
        Args: { _slug: string }
        Returns: {
          current_status: Database["public"]["Enums"]["server_status"]
          description: string
          id: string
          last_checked_at: string
          last_latency_ms: number
          name: string
          ssl_days_remaining: number
        }[]
      }
      get_public_status_v2: {
        Args: { _slug: string }
        Returns: {
          current_status: Database["public"]["Enums"]["server_status"]
          description: string
          dns_enabled: boolean
          dns_status: string
          id: string
          last_checked_at: string
          last_dns_check_at: string
          last_latency_ms: number
          monitoring_paused: boolean
          name: string
          ssl_days_remaining: number
        }[]
      }
      get_referral_summary: { Args: { _user_id: string }; Returns: Json }
      get_region_matrix: {
        Args: { _server_id: string; _window_minutes?: number }
        Returns: {
          checked_at: string
          city: string
          country: string
          details: Json
          error: string
          flag: string
          http_status: number
          latency_ms: number
          region_code: string
          region_name: string
          source: string
          status: string
        }[]
      }
      get_region_series: {
        Args: { _limit?: number; _minutes?: number; _server_id: string }
        Returns: {
          checked_at: string
          details: Json
          error: string
          http_status: number
          latency_ms: number
          region_code: string
          source: string
          status: string
        }[]
      }
      get_region_stats: {
        Args: { _minutes?: number; _server_id: string }
        Returns: {
          avg_ms: number
          downs: number
          max_ms: number
          min_ms: number
          p95_ms: number
          region_code: string
          total: number
          ups: number
        }[]
      }
      get_region_verdict: {
        Args: { _server_id: string; _window_minutes?: number }
        Returns: Json
      }
      get_reseller_contact: {
        Args: { _email?: string; _reseller_id?: string }
        Returns: {
          full_name: string
          phone: string
          whatsapp: string
        }[]
      }
      get_reseller_page: { Args: { _slug: string }; Returns: Json }
      get_searchable_catalog_servers: {
        Args: { _owner_id: string }
        Returns: {
          catalog_synced_at: string
          id: string
          name: string
        }[]
      }
      get_sentinel_edge_summary: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_server_concurrency_limit: {
        Args: { p_base_limit: number; p_server_id: string }
        Returns: number
      }
      get_server_history_report: {
        Args: { _days?: number; _server_id: string }
        Returns: Json
      }
      get_server_perf_history: {
        Args: { _limit?: number; _server_id: string }
        Returns: {
          api_ms: number
          error: string
          measured_at: string
          ok: boolean
          open_ms: number
          state: string
        }[]
      }
      get_stability_ranking: {
        Args: { _limit?: number }
        Returns: {
          avg_latency_ms: number
          down_count: number
          instability_score: number
          max_latency_ms: number
          name: string
          total_checks: number
        }[]
      }
      get_storage_report: {
        Args: Record<PropertyKey, never>
        Returns: {
          deletes: number
          index_pretty: string
          inserts: number
          rows: number
          table_name: string
          total_bytes: number
          total_pretty: string
          updates: number
        }[]
      }
      get_workers_health: {
        Args: Record<PropertyKey, never>
        Returns: {
          checks_60s: number
          last_report_at: string
          region_code: string
        }[]
      }
      grant_referral_trial_once: {
        Args: { _user_id: string }
        Returns: undefined
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      hub_get_ranking: {
        Args: { _limit?: number; _period_days?: number }
        Returns: {
          business_count: number
          handle: string
          premium: boolean
          rating_avg: number
          rating_count: number
          score: number
          user_id: string
          verified: boolean
        }[]
      }
      hub_profiles_moderation_unchanged: {
        Args: {
          _banned: boolean
          _id: string
          _verification_status: Database["public"]["Enums"]["hub_verification_status"]
          _verified_at: string
        }
        Returns: boolean
      }
      hub_recompute_rating: { Args: { _user: string }; Returns: undefined }
      hub_start_conversation: { Args: { _listing_id: string }; Returns: string }
      iptv_cluster_diagnostics: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      iptv_find_title: {
        Args: { _kind?: string; _limit?: number; _query: string }
        Returns: {
          first_seen_at: string
          first_server: string
          kind: string
          mine_has: boolean
          server_count: number
          servers: Json
          title: string
          title_key: string
        }[]
      }
      iptv_first_detected: {
        Args: { _days?: number; _kind?: string; _limit?: number }
        Returns: {
          kind: string
          servers: Json
          title: string
          title_key: string
        }[]
      }
      iptv_novelties: { Args: { _hours?: number }; Returns: Json }
      iptv_recent_titles: {
        Args: {
          _kind?: string
          _limit?: number
          _offset?: number
          _order?: string
        }
        Returns: {
          first_seen_at: string
          first_server: string
          kind: string
          mine_has: boolean
          server_count: number
          title: string
          title_key: string
        }[]
      }
      iptv_server_comparison: {
        Args: { _limit?: number }
        Returns: {
          channels: number
          growth_7d: number
          health_score: number
          is_mine: boolean
          latency_ms: number
          movies: number
          name: string
          removed_7d: number
          series: number
          server_id: string
          synced_at: string
        }[]
      }
      iptv_title_servers: {
        Args: { _title_key: string }
        Returns: {
          is_mine: boolean
          seen_at: string
          server_name: string
        }[]
      }
      iptv_update_ranking: {
        Args: { _days?: number; _limit?: number }
        Returns: {
          added_channels: number
          added_movies: number
          added_series: number
          added_total: number
          is_mine: boolean
          name: string
          server_id: string
        }[]
      }
      is_valid_referral_code: { Args: { _code: string }; Returns: boolean }
      listings_moderation_unchanged: {
        Args: { _flagged: boolean; _highlight: boolean; _id: string }
        Returns: boolean
      }
      mask_server_id: { Args: { _id: string; _owner: string }; Returns: string }
      mask_server_name: {
        Args: { _id: string; _name: string; _owner: string }
        Returns: string
      }
      process_credit_purchase: {
        Args: { p_credits: number; p_payment_id: string; p_user_id: string }
        Returns: undefined
      }
      profile_referral_fields_unchanged: {
        Args: { _id: string; _referral_code: string; _referred_by: string }
        Returns: boolean
      }
      profiles_privileged_unchanged: {
        Args: {
          _credits: number
          _id: string
          _is_reseller: boolean
          _owner_account_id: string
          _parent_id: string
          _signup_bonus_days: number
          _trial_used: boolean
        }
        Returns: boolean
      }
      prune_redundant_catalog_matches: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      purge_content_checks: { Args: { _days?: number }; Returns: number }
      purge_old_metrics: { Args: { _dry_run?: boolean }; Returns: Json }
      radar_current_user_entitled: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      radar_title_availability: {
        Args: { _media: string; _title_keys: string[] }
        Returns: {
          aliases: number
          found_at: string
          is_mine: boolean
          last_sync_at: string
          name: string
          quality: string
          server_id: string
          status: string
        }[]
      }
      radar_title_count: {
        Args: { _media: string; _title_keys: string[] }
        Returns: number
      }
      rebuild_iptv_clusters: {
        Args: {
          _min_items?: number
          _min_overlap?: number
          _weak_overlap?: number
        }
        Returns: Json
      }
      rebuild_iptv_clusters_service: {
        Args: {
          _min_items?: number
          _min_overlap?: number
          _weak_overlap?: number
        }
        Returns: Json
      }
      recalc_iptv_availability: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      record_diagnostic_failure: {
        Args: { p_server_id: string }
        Returns: undefined
      }
      record_diagnostic_success: {
        Args: { p_server_id: string }
        Returns: undefined
      }
      referral_wallet_balance: {
        Args: { _owner: string }
        Returns: {
          available_cents: number
          earned_cents: number
          reserved_cents: number
          used_cents: number
        }[]
      }
      region_consensus: {
        Args: { _server_id: string; _window_minutes?: number }
        Returns: Json
      }
      release_cron_lock: { Args: { _name: string }; Returns: undefined }
      release_diagnostic_lock: {
        Args: { p_lock_key: string }
        Returns: undefined
      }
      release_diagnostic_slot: {
        Args: { p_server_id: string; p_user_id: string }
        Returns: undefined
      }
      request_app_partner_payout: {
        Args: { _amount_cents: number; _partner_id: string; _pix_key: string }
        Returns: string
      }
      request_payout: {
        Args: { _pix_key: string; _pix_name: string; _pix_type: string }
        Returns: string
      }
      reserve_doctor_ai_request: { Args: { _owner: string }; Returns: Json }
      reserve_referral_discount: {
        Args: { _payment_id: string }
        Returns: {
          amount_to_pay_cents: number
          discount_cents: number
        }[]
      }
      rollup_metrics: { Args: { _hours?: number }; Returns: Json }
      rollup_regional: { Args: { _hours?: number }; Returns: Json }
      run_radar_batch_sync: { Args: Record<PropertyKey, never>; Returns: Json }
      stream_monitor_account_active: {
        Args: { _account_id: string }
        Returns: boolean
      }
      streammonitor_capture_health_snapshot: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      streammonitor_globalping_token_server_only: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      streammonitor_grafana_token_service: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      streammonitor_health_series: { Args: { p_days?: number }; Returns: Json }
      streammonitor_observability_report: {
        Args: { p_days?: number }
        Returns: Json
      }
      streammonitor_prune_observability: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      streammonitor_record_analytics_event: {
        Args: {
          p_event: string
          p_scope: string
          p_screen: string
          p_session: string
        }
        Returns: boolean
      }
      streammonitor_reserve_globalping_run: {
        Args: { p_server_id: string; p_target: string; p_user_id: string }
        Returns: {
          is_new: boolean
          run_id: string
        }[]
      }
      streammonitor_store_grafana_token_service: {
        Args: { p_token: string }
        Returns: boolean
      }
      streammonitor_telegram_activation_bridge_secret: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      subscription_is_active: { Args: { _user_id: string }; Returns: boolean }
      sync_api_subscription_entitlement: {
        Args: { _account_id: string }
        Returns: undefined
      }
      transfer_credits: {
        Args: { _amount: number; _recipient_id: string; _sender_id: string }
        Returns: undefined
      }
      transfer_credits_v2: {
        Args: { _amount: number; _recipient_id: string; _sender_id: string }
        Returns: undefined
      }
      try_acquire_cron_lock: {
        Args: { _holder?: string; _name: string; _ttl_seconds: number }
        Returns: boolean
      }
      update_catalog_stats: {
        Args: { _added_count: number; _server_id: string; _total: number }
        Returns: undefined
      }
      validate_android_play_access: {
        Args: { _reseller_id: string }
        Returns: {
          expires_at: string
          is_active: boolean
          status: string
        }[]
      }
    }
    Enums: {
      alert_kind: "email" | "discord" | "telegram" | "webhook"
      android_play_status: "pending" | "active" | "suspended" | "expired"
      app_role: "admin" | "user" | "reseller" | "sub_reseller" | "customer"
      content_kind: "live" | "movie" | "series" | "episode"
      content_status:
        | "unknown"
        | "online"
        | "slow"
        | "unstable"
        | "offline"
        | "blocked"
        | "removed"
        | "suspect"
      hub_report_reason:
        | "spam"
        | "scam"
        | "contact_leak"
        | "offensive"
        | "other"
      hub_report_target: "listing" | "user" | "message"
      hub_verification_status: "none" | "pending" | "approved" | "rejected"
      iptv_kind: "none" | "xtream" | "m3u" | "both"
      iptv_mode: "basic" | "smart" | "full"
      iptv_stream_kind: "live" | "vod" | "series"
      listing_category:
        | "credits"
        | "panel"
        | "dedicated"
        | "vps"
        | "hosting"
        | "cdn"
        | "proxy"
        | "domain"
        | "cloudflare"
        | "service_setup"
        | "service_install"
        | "service_migration"
        | "service_dns"
        | "service_dev"
        | "service_bot"
        | "service_site"
        | "service_landing"
        | "service_app"
        | "partnership"
        | "help"
        | "other"
      listing_kind: "offer" | "demand"
      listing_status: "active" | "paused" | "closed" | "removed"
      payment_method: "pix" | "credit_card" | "boleto"
      payment_status:
        | "pending"
        | "approved"
        | "rejected"
        | "cancelled"
        | "refunded"
      plan_type:
        | "trial"
        | "monthly"
        | "yearly"
        | "credits_10"
        | "credits_30"
        | "credits_50"
        | "credits_40"
        | "reseller"
        | "basic"
        | "quarterly"
        | "semiannual"
      server_status: "up" | "degraded" | "down" | "unknown"
      subscription_status: "trial" | "active" | "expired" | "cancelled"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      alert_kind: ["email", "discord", "telegram", "webhook"],
      android_play_status: ["pending", "active", "suspended", "expired"],
      app_role: ["admin", "user", "reseller", "sub_reseller", "customer"],
      content_kind: ["live", "movie", "series", "episode"],
      content_status: [
        "unknown",
        "online",
        "slow",
        "unstable",
        "offline",
        "blocked",
        "removed",
        "suspect",
      ],
      hub_report_reason: ["spam", "scam", "contact_leak", "offensive", "other"],
      hub_report_target: ["listing", "user", "message"],
      hub_verification_status: ["none", "pending", "approved", "rejected"],
      iptv_kind: ["none", "xtream", "m3u", "both"],
      iptv_mode: ["basic", "smart", "full"],
      iptv_stream_kind: ["live", "vod", "series"],
      listing_category: [
        "credits",
        "panel",
        "dedicated",
        "vps",
        "hosting",
        "cdn",
        "proxy",
        "domain",
        "cloudflare",
        "service_setup",
        "service_install",
        "service_migration",
        "service_dns",
        "service_dev",
        "service_bot",
        "service_site",
        "service_landing",
        "service_app",
        "partnership",
        "help",
        "other",
      ],
      listing_kind: ["offer", "demand"],
      listing_status: ["active", "paused", "closed", "removed"],
      payment_method: ["pix", "credit_card", "boleto"],
      payment_status: [
        "pending",
        "approved",
        "rejected",
        "cancelled",
        "refunded",
      ],
      plan_type: [
        "trial",
        "monthly",
        "yearly",
        "credits_10",
        "credits_30",
        "credits_50",
        "credits_40",
        "reseller",
        "basic",
        "quarterly",
        "semiannual",
      ],
      server_status: ["up", "degraded", "down", "unknown"],
      subscription_status: ["trial", "active", "expired", "cancelled"],
    },
  },
} as const
