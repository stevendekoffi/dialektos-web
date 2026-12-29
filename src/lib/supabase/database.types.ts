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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      action_reports: {
        Row: {
          action_date: string
          call_subtype: Database["public"]["Enums"]["call_subtype"] | null
          cefr_level: Database["public"]["Enums"]["cefr_level"] | null
          created_at: string
          created_by: string | null
          dictation_score: number | null
          fluency_score: number | null
          grammar_score: number | null
          id: string
          learner_id: string | null
          lexical_score: number | null
          max_score: number | null
          participant_label: string
          pronunciation_score: number | null
          reading_pronunciation_score: number | null
          task_type: Database["public"]["Enums"]["action_task_type"]
          teacher_id: string | null
          teacher_name_snapshot: string
          topic_comment: string
          total_score: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          action_date?: string
          call_subtype?: Database["public"]["Enums"]["call_subtype"] | null
          cefr_level?: Database["public"]["Enums"]["cefr_level"] | null
          created_at?: string
          created_by?: string | null
          dictation_score?: number | null
          fluency_score?: number | null
          grammar_score?: number | null
          id?: string
          learner_id?: string | null
          lexical_score?: number | null
          max_score?: number | null
          participant_label: string
          pronunciation_score?: number | null
          reading_pronunciation_score?: number | null
          task_type: Database["public"]["Enums"]["action_task_type"]
          teacher_id?: string | null
          teacher_name_snapshot?: string
          topic_comment?: string
          total_score?: number | null
          updated_at?: string
        }
        Update: {
          action_date?: string
          call_subtype?: Database["public"]["Enums"]["call_subtype"] | null
          cefr_level?: Database["public"]["Enums"]["cefr_level"] | null
          created_at?: string
          created_by?: string | null
          dictation_score?: number | null
          fluency_score?: number | null
          grammar_score?: number | null
          id?: string
          learner_id?: string | null
          lexical_score?: number | null
          max_score?: number | null
          participant_label?: string
          pronunciation_score?: number | null
          reading_pronunciation_score?: number | null
          task_type?: Database["public"]["Enums"]["action_task_type"]
          teacher_id?: string | null
          teacher_name_snapshot?: string
          topic_comment?: string
          total_score?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "action_reports_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "action_reports_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "action_reports_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "action_reports_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers"
            referencedColumns: ["id"]
          },
        ]
      }
      class_schedules: {
        Row: {
          class_id: string
          created_at: string
          day_of_week: number
          id: string
          session_time: string
          teacher_id: string | null
          time_period: string | null
        }
        ComputedFields: never
        Insert: {
          class_id: string
          created_at?: string
          day_of_week: number
          id?: string
          session_time?: string
          teacher_id?: string | null
          time_period?: string | null
        }
        Update: {
          class_id?: string
          created_at?: string
          day_of_week?: number
          id?: string
          session_time?: string
          teacher_id?: string | null
          time_period?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "class_schedules_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "class_schedules_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers"
            referencedColumns: ["id"]
          },
        ]
      }
      classes: {
        Row: {
          cefr_level: Database["public"]["Enums"]["cefr_level"] | null
          created_at: string
          id: string
          individual_learner_id: string | null
          is_active: boolean
          is_individual: boolean
          name: string
          session_time: string
          sessions_per_week: number
          time_period: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cefr_level?: Database["public"]["Enums"]["cefr_level"] | null
          created_at?: string
          id?: string
          individual_learner_id?: string | null
          is_active?: boolean
          is_individual?: boolean
          name: string
          session_time?: string
          sessions_per_week?: number
          time_period?: string | null
          updated_at?: string
        }
        Update: {
          cefr_level?: Database["public"]["Enums"]["cefr_level"] | null
          created_at?: string
          id?: string
          individual_learner_id?: string | null
          is_active?: boolean
          is_individual?: boolean
          name?: string
          session_time?: string
          sessions_per_week?: number
          time_period?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "classes_individual_learner_id_fkey"
            columns: ["individual_learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "classes_individual_learner_id_fkey"
            columns: ["individual_learner_id"]
            isOneToOne: false
            referencedRelation: "learners_overview"
            referencedColumns: ["id"]
          },
        ]
      }
      finance_operations_entries: {
        Row: {
          amount_fcfa: number
          base_payout_fcfa: number | null
          category: string
          counterparty: string
          created_at: string
          created_by: string | null
          created_by_name: string
          entry_date: string
          flow: string
          id: string
          note: string
          payment_method: string
          payout_period: string
          payout_status: string
          teacher_id: string | null
          transaction_fees_fcfa: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_fcfa: number
          base_payout_fcfa?: number | null
          category: string
          counterparty?: string
          created_at?: string
          created_by?: string | null
          created_by_name?: string
          entry_date?: string
          flow: string
          id?: string
          note?: string
          payment_method?: string
          payout_period?: string
          payout_status?: string
          teacher_id?: string | null
          transaction_fees_fcfa?: number
          updated_at?: string
        }
        Update: {
          amount_fcfa?: number
          base_payout_fcfa?: number | null
          category?: string
          counterparty?: string
          created_at?: string
          created_by?: string | null
          created_by_name?: string
          entry_date?: string
          flow?: string
          id?: string
          note?: string
          payment_method?: string
          payout_period?: string
          payout_status?: string
          teacher_id?: string | null
          transaction_fees_fcfa?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "finance_operations_entries_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "finance_operations_entries_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers"
            referencedColumns: ["id"]
          },
        ]
      }
      learner_checkins: {
        Row: {
          actor_name: string
          checked_in_date: string
          created_at: string
          due_date: string
          id: string
          learner_id: string
          milestone_day: number
          note: string
          subscription_id: string
        }
        ComputedFields: never
        Insert: {
          actor_name?: string
          checked_in_date?: string
          created_at?: string
          due_date: string
          id?: string
          learner_id: string
          milestone_day: number
          note?: string
          subscription_id: string
        }
        Update: {
          actor_name?: string
          checked_in_date?: string
          created_at?: string
          due_date?: string
          id?: string
          learner_id?: string
          milestone_day?: number
          note?: string
          subscription_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "learner_checkins_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learner_checkins_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learner_checkins_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "subscriptions"
            referencedColumns: ["id"]
          },
        ]
      }
      learner_events: {
        Row: {
          actor_id: string | null
          actor_name: string
          created_at: string
          from_value: string | null
          id: string
          learner_id: string
          to_value: string | null
          type: Database["public"]["Enums"]["learner_event_type"]
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          actor_name?: string
          created_at?: string
          from_value?: string | null
          id?: string
          learner_id: string
          to_value?: string | null
          type: Database["public"]["Enums"]["learner_event_type"]
        }
        Update: {
          actor_id?: string | null
          actor_name?: string
          created_at?: string
          from_value?: string | null
          id?: string
          learner_id?: string
          to_value?: string | null
          type?: Database["public"]["Enums"]["learner_event_type"]
        }
        Relationships: [
          {
            foreignKeyName: "learner_events_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learner_events_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learner_events_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners_overview"
            referencedColumns: ["id"]
          },
        ]
      }
      learner_schedules: {
        Row: {
          cycle_billing_days: number
          cycle_pause_days: number
          cycle_start_date: string | null
          cycle_subscription_id: string | null
          learner_id: string
          pending_completion_due_date: string | null
          pending_completion_fcfa: number
          plan_id: string
          renewal_date: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cycle_billing_days?: number
          cycle_pause_days?: number
          cycle_start_date?: string | null
          cycle_subscription_id?: string | null
          learner_id: string
          pending_completion_due_date?: string | null
          pending_completion_fcfa?: number
          plan_id: string
          renewal_date: string
          updated_at?: string
        }
        Update: {
          cycle_billing_days?: number
          cycle_pause_days?: number
          cycle_start_date?: string | null
          cycle_subscription_id?: string | null
          learner_id?: string
          pending_completion_due_date?: string | null
          pending_completion_fcfa?: number
          plan_id?: string
          renewal_date?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "learner_schedules_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: true
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learner_schedules_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: true
            referencedRelation: "learners_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learner_schedules_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "learners_overview"
            referencedColumns: ["plan_id"]
          },
          {
            foreignKeyName: "learner_schedules_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["id"]
          },
        ]
      }
      learners: {
        Row: {
          churned_at: string | null
          class_id: string | null
          company_name: string | null
          country_code: string
          created_at: string
          created_by: string | null
          email: string
          english_level: Database["public"]["Enums"]["cefr_level"]
          enrolled_at: string
          frozen_days_left: number | null
          frozen_second_payment_days_left: number | null
          full_name: string
          id: string
          notes: string
          pause_days: number | null
          pause_until: string | null
          paused_at: string | null
          phone_country_code: string
          phone_number: string
          profile_id: string | null
          status: Database["public"]["Enums"]["learner_status"]
          teacher_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          churned_at?: string | null
          class_id?: string | null
          company_name?: string | null
          country_code: string
          created_at?: string
          created_by?: string | null
          email: string
          english_level: Database["public"]["Enums"]["cefr_level"]
          enrolled_at?: string
          frozen_days_left?: number | null
          frozen_second_payment_days_left?: number | null
          full_name: string
          id?: string
          notes?: string
          pause_days?: number | null
          pause_until?: string | null
          paused_at?: string | null
          phone_country_code?: string
          phone_number?: string
          profile_id?: string | null
          status?: Database["public"]["Enums"]["learner_status"]
          teacher_id?: string | null
          updated_at?: string
        }
        Update: {
          churned_at?: string | null
          class_id?: string | null
          company_name?: string | null
          country_code?: string
          created_at?: string
          created_by?: string | null
          email?: string
          english_level?: Database["public"]["Enums"]["cefr_level"]
          enrolled_at?: string
          frozen_days_left?: number | null
          frozen_second_payment_days_left?: number | null
          full_name?: string
          id?: string
          notes?: string
          pause_days?: number | null
          pause_until?: string | null
          paused_at?: string | null
          phone_country_code?: string
          phone_number?: string
          profile_id?: string | null
          status?: Database["public"]["Enums"]["learner_status"]
          teacher_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "learners_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learners_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learners_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learners_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers"
            referencedColumns: ["id"]
          },
        ]
      }
      live_session_attendance_entries: {
        Row: {
          created_at: string
          id: string
          learner_id: string
          learner_name_snapshot: string
          session_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          learner_id: string
          learner_name_snapshot?: string
          session_id: string
          status: string
        }
        Update: {
          created_at?: string
          id?: string
          learner_id?: string
          learner_name_snapshot?: string
          session_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "live_session_attendance_entries_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "live_session_attendance_entries_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "live_session_attendance_entries_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "live_session_attendances"
            referencedColumns: ["id"]
          },
        ]
      }
      live_session_attendances: {
        Row: {
          cefr_level: Database["public"]["Enums"]["cefr_level"]
          class_id: string | null
          class_label: string
          created_at: string
          created_by: string | null
          id: string
          session_date: string
          teacher_id: string | null
          teacher_name_snapshot: string
          topic: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cefr_level: Database["public"]["Enums"]["cefr_level"]
          class_id?: string | null
          class_label?: string
          created_at?: string
          created_by?: string | null
          id?: string
          session_date: string
          teacher_id?: string | null
          teacher_name_snapshot?: string
          topic?: string
          updated_at?: string
        }
        Update: {
          cefr_level?: Database["public"]["Enums"]["cefr_level"]
          class_id?: string | null
          class_label?: string
          created_at?: string
          created_by?: string | null
          id?: string
          session_date?: string
          teacher_id?: string | null
          teacher_name_snapshot?: string
          topic?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "live_session_attendances_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "live_session_attendances_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "live_session_attendances_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers"
            referencedColumns: ["id"]
          },
        ]
      }
      plans: {
        Row: {
          billing_period_days: number
          calls_per_month: number
          created_at: string
          currency: string
          description: string
          id: string
          is_active: boolean
          name: string
          price_fcfa: number
          slug: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          billing_period_days?: number
          calls_per_month?: number
          created_at?: string
          currency?: string
          description?: string
          id?: string
          is_active?: boolean
          name: string
          price_fcfa: number
          slug: string
          updated_at?: string
        }
        Update: {
          billing_period_days?: number
          calls_per_month?: number
          created_at?: string
          currency?: string
          description?: string
          id?: string
          is_active?: boolean
          name?: string
          price_fcfa?: number
          slug?: string
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          email: string
          full_name: string
          id: string
          job_title: string
          permissions: string[] | null
          role: Database["public"]["Enums"]["user_role"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          email: string
          full_name?: string
          id: string
          job_title?: string
          permissions?: string[] | null
          role?: Database["public"]["Enums"]["user_role"]
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          email?: string
          full_name?: string
          id?: string
          job_title?: string
          permissions?: string[] | null
          role?: Database["public"]["Enums"]["user_role"]
          updated_at?: string
        }
        Relationships: []
      }
      subscriptions: {
        Row: {
          amount_fcfa: number
          billing_days: number
          cefr_level: Database["public"]["Enums"]["cefr_level"] | null
          created_at: string
          cycle_pause_days: number
          discount_fcfa: number
          discount_type: string
          discount_value: number
          id: string
          is_current: boolean
          is_settled: boolean
          kind: Database["public"]["Enums"]["subscription_kind"]
          learner_id: string
          note: string
          paid_amount_fcfa: number
          payment_mode: Database["public"]["Enums"]["payment_mode"]
          plan_id: string
          remaining_amount_fcfa: number
          renewal_date: string
          second_payment_due_date: string | null
          start_date: string
          status: Database["public"]["Enums"]["subscription_status"]
        }
        ComputedFields: never
        Insert: {
          amount_fcfa: number
          billing_days: number
          cefr_level?: Database["public"]["Enums"]["cefr_level"] | null
          created_at?: string
          cycle_pause_days?: number
          discount_fcfa?: number
          discount_type?: string
          discount_value?: number
          id?: string
          is_current?: boolean
          is_settled?: boolean
          kind: Database["public"]["Enums"]["subscription_kind"]
          learner_id: string
          note?: string
          paid_amount_fcfa: number
          payment_mode?: Database["public"]["Enums"]["payment_mode"]
          plan_id: string
          remaining_amount_fcfa?: number
          renewal_date: string
          second_payment_due_date?: string | null
          start_date: string
          status?: Database["public"]["Enums"]["subscription_status"]
        }
        Update: {
          amount_fcfa?: number
          billing_days?: number
          cefr_level?: Database["public"]["Enums"]["cefr_level"] | null
          created_at?: string
          cycle_pause_days?: number
          discount_fcfa?: number
          discount_type?: string
          discount_value?: number
          id?: string
          is_current?: boolean
          is_settled?: boolean
          kind?: Database["public"]["Enums"]["subscription_kind"]
          learner_id?: string
          note?: string
          paid_amount_fcfa?: number
          payment_mode?: Database["public"]["Enums"]["payment_mode"]
          plan_id?: string
          remaining_amount_fcfa?: number
          renewal_date?: string
          second_payment_due_date?: string | null
          start_date?: string
          status?: Database["public"]["Enums"]["subscription_status"]
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscriptions_learner_id_fkey"
            columns: ["learner_id"]
            isOneToOne: false
            referencedRelation: "learners_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscriptions_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "learners_overview"
            referencedColumns: ["plan_id"]
          },
          {
            foreignKeyName: "subscriptions_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["id"]
          },
        ]
      }
      teacher_action_rates: {
        Row: {
          id: string
          rate_fcfa: number
          task_type: string
          teacher_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          rate_fcfa?: number
          task_type: string
          teacher_id: string
          updated_at?: string
        }
        Update: {
          id?: string
          rate_fcfa?: number
          task_type?: string
          teacher_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "teacher_action_rates_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers"
            referencedColumns: ["id"]
          },
        ]
      }
      teacher_payment_methods: {
        Row: {
          created_at: string
          id: string
          method: Database["public"]["Enums"]["payment_method_type"]
          phone_number: string
          teacher_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          method: Database["public"]["Enums"]["payment_method_type"]
          phone_number: string
          teacher_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          method?: Database["public"]["Enums"]["payment_method_type"]
          phone_number?: string
          teacher_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "teacher_payment_methods_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers"
            referencedColumns: ["id"]
          },
        ]
      }
      teachers: {
        Row: {
          classes_taught: Database["public"]["Enums"]["cefr_level"][]
          country_code: string
          created_at: string
          email: string
          full_name: string
          id: string
          phone_country_code: string
          phone_number: string
          profile_id: string | null
          specialties: string[]
          status: Database["public"]["Enums"]["teacher_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          classes_taught?: Database["public"]["Enums"]["cefr_level"][]
          country_code: string
          created_at?: string
          email: string
          full_name: string
          id?: string
          phone_country_code: string
          phone_number: string
          profile_id?: string | null
          specialties?: string[]
          status?: Database["public"]["Enums"]["teacher_status"]
          updated_at?: string
        }
        Update: {
          classes_taught?: Database["public"]["Enums"]["cefr_level"][]
          country_code?: string
          created_at?: string
          email?: string
          full_name?: string
          id?: string
          phone_country_code?: string
          phone_number?: string
          profile_id?: string | null
          specialties?: string[]
          status?: Database["public"]["Enums"]["teacher_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "teachers_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      learners_overview: {
        Row: {
          churned_at: string | null
          class_id: string | null
          class_name: string | null
          company_name: string | null
          country_code: string | null
          created_at: string | null
          days_left: number | null
          email: string | null
          english_level: Database["public"]["Enums"]["cefr_level"] | null
          enrolled_at: string | null
          frozen_days_left: number | null
          frozen_second_payment_days_left: number | null
          full_name: string | null
          id: string | null
          next_payment_date: string | null
          next_payment_type: string | null
          notes: string | null
          pause_days: number | null
          pause_days_left: number | null
          pause_until: string | null
          paused_at: string | null
          pending_completion_due_date: string | null
          pending_completion_fcfa: number | null
          phone_country_code: string | null
          phone_number: string | null
          plan_id: string | null
          plan_name: string | null
          plan_slug: string | null
          profile_id: string | null
          renewal_date: string | null
          status: Database["public"]["Enums"]["learner_status"] | null
          teacher_id: string | null
          teacher_name: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "learners_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learners_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learners_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      churn_learner: {
        Args: {
          p_actor_name?: string
          p_churn_date?: string
          p_learner_id: string
          p_note?: string
        }
        Returns: undefined
      }
      enroll_learner: {
        Args: {
          p_actor_name?: string
          p_churned_at?: string
          p_company_name?: string
          p_country_code: string
          p_discount_type?: string
          p_discount_value?: number
          p_email: string
          p_english_level: Database["public"]["Enums"]["cefr_level"]
          p_enrolled_at?: string
          p_full_name: string
          p_notes?: string
          p_paid_amount_fcfa?: number
          p_pause_days?: number
          p_pause_until?: string
          p_paused_at?: string
          p_payment_mode?: Database["public"]["Enums"]["payment_mode"]
          p_phone_country_code?: string
          p_phone_number?: string
          p_plan_id: string
          p_renewal_date?: string
          p_second_payment_due_date?: string
          p_status?: Database["public"]["Enums"]["learner_status"]
          p_teacher_id?: string
        }
        Returns: string
      }
      pause_learner: {
        Args: {
          p_actor_name?: string
          p_learner_id: string
          p_note?: string
          p_pause_days?: number
          p_pause_until?: string
          p_paused_at?: string
        }
        Returns: undefined
      }
      record_installment_completion: {
        Args: {
          p_actor_name?: string
          p_learner_id: string
          p_payment_date?: string
        }
        Returns: string
      }
      renew_learner_subscription: {
        Args: {
          p_actor_name?: string
          p_days: number
          p_discount_type?: string
          p_discount_value?: number
          p_english_level?: Database["public"]["Enums"]["cefr_level"]
          p_learner_id: string
          p_note?: string
          p_paid_amount_fcfa?: number
          p_payment_mode?: Database["public"]["Enums"]["payment_mode"]
          p_plan_id?: string
          p_second_payment_due_date?: string
          p_start_date?: string
        }
        Returns: string
      }
      replace_teacher_payment_methods: {
        Args: { p_methods: Json; p_teacher_id: string }
        Returns: undefined
      }
      resume_learner: {
        Args: {
          p_actor_name?: string
          p_frozen_days_override?: number
          p_frozen_second_payment_days_override?: number
          p_learner_id: string
          p_note?: string
          p_resume_date?: string
        }
        Returns: undefined
      }
      update_learner_record: {
        Args: {
          p_actor_name?: string
          p_churned_at?: string
          p_company_name?: string
          p_country_code?: string
          p_email?: string
          p_english_level?: Database["public"]["Enums"]["cefr_level"]
          p_enrolled_at?: string
          p_full_name?: string
          p_learner_id: string
          p_notes?: string
          p_pause_days?: number
          p_pause_until?: string
          p_paused_at?: string
          p_phone_country_code?: string
          p_phone_number?: string
          p_plan_id?: string
          p_renewal_date?: string
          p_set_company?: boolean
          p_set_phone?: boolean
          p_set_teacher?: boolean
          p_status?: Database["public"]["Enums"]["learner_status"]
          p_teacher_id?: string
        }
        Returns: undefined
      }
      update_subscription_transaction: {
        Args: {
          p_actor_name?: string
          p_cefr_level?: Database["public"]["Enums"]["cefr_level"]
          p_discount_type?: string
          p_discount_value?: number
          p_note?: string
          p_paid_amount_fcfa?: number
          p_plan_id?: string
          p_remaining_amount_fcfa?: number
          p_renewal_date?: string
          p_second_payment_due_date?: string
          p_set_cefr_level?: boolean
          p_set_second_due?: boolean
          p_start_date?: string
          p_subscription_id: string
        }
        Returns: string
      }
    }
    Enums: {
      action_task_type:
        | "call"
        | "live_session"
        | "workout"
        | "weekend_activity"
        | "unit_test"
      call_subtype: "conversation" | "dictation"
      cefr_level: "A1" | "A2" | "B1" | "B1+" | "B2" | "C1"
      learner_event_type:
        | "status_change"
        | "level_change"
        | "plan_change"
        | "renewal"
        | "completion"
        | "note"
      learner_status: "active" | "paused" | "churn"
      payment_method_type: "Cash" | "OM" | "MoMo" | "Wave" | "Djamo"
      payment_mode: "full" | "installment"
      subscription_kind: "enrollment" | "renewal" | "completion"
      subscription_status: "active" | "paused" | "cancelled" | "expired"
      teacher_status: "active" | "churn"
      user_role: "admin" | "ops" | "teacher" | "learner"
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
      action_task_type: [
        "call",
        "live_session",
        "workout",
        "weekend_activity",
        "unit_test",
      ],
      call_subtype: ["conversation", "dictation"],
      cefr_level: ["A1", "A2", "B1", "B1+", "B2", "C1"],
      learner_event_type: [
        "status_change",
        "level_change",
        "plan_change",
        "renewal",
        "completion",
        "note",
      ],
      learner_status: ["active", "paused", "churn"],
      payment_method_type: ["Cash", "OM", "MoMo", "Wave", "Djamo"],
      payment_mode: ["full", "installment"],
      subscription_kind: ["enrollment", "renewal", "completion"],
      subscription_status: ["active", "paused", "cancelled", "expired"],
      teacher_status: ["active", "churn"],
      user_role: ["admin", "ops", "teacher", "learner"],
    },
  },
} as const

