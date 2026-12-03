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
      print_order_files: {
        Row: {
          copies: number
          created_at: string
          deleted_at: string | null
          file_size_bytes: number
          id: string
          mime_type: string
          needs_review: boolean
          order_id: string
          original_name: string
          page_count: number
          storage_path: string
        }
        ComputedFields: never
        Insert: {
          copies?: number
          created_at?: string
          deleted_at?: string | null
          file_size_bytes: number
          id?: string
          mime_type: string
          needs_review?: boolean
          order_id: string
          original_name: string
          page_count?: number
          storage_path: string
        }
        Update: {
          copies?: number
          created_at?: string
          deleted_at?: string | null
          file_size_bytes?: number
          id?: string
          mime_type?: string
          needs_review?: boolean
          order_id?: string
          original_name?: string
          page_count?: number
          storage_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "print_order_files_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "print_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      print_order_pages: {
        Row: {
          color_percent: number
          confidence: number
          created_at: string
          file_id: string
          id: string
          page_number: number
          paper_size: string
          print_type: string
          unit_price_snapshot: number
        }
        ComputedFields: never
        Insert: {
          color_percent?: number
          confidence?: number
          created_at?: string
          file_id: string
          id?: string
          page_number: number
          paper_size: string
          print_type: string
          unit_price_snapshot: number
        }
        Update: {
          color_percent?: number
          confidence?: number
          created_at?: string
          file_id?: string
          id?: string
          page_number?: number
          paper_size?: string
          print_type?: string
          unit_price_snapshot?: number
        }
        Relationships: [
          {
            foreignKeyName: "print_order_pages_file_id_fkey"
            columns: ["file_id"]
            isOneToOne: false
            referencedRelation: "print_order_files"
            referencedColumns: ["id"]
          },
        ]
      }
      print_orders: {
        Row: {
          contact: string | null
          copies: number
          id: string
          is_paid: boolean
          notes: string
          paid_at: string | null
          queue_number: number
          queue_position: number
          section: string | null
          status: string
          status_token: string
          student_id: string | null
          student_name: string | null
          submitted_at: string
          total_amount: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          contact?: string | null
          copies?: number
          id?: string
          is_paid?: boolean
          notes?: string
          paid_at?: string | null
          queue_number?: number
          queue_position?: number
          section?: string | null
          status?: string
          status_token?: string
          student_id?: string | null
          student_name?: string | null
          submitted_at?: string
          total_amount?: number
          updated_at?: string
        }
        Update: {
          contact?: string | null
          copies?: number
          id?: string
          is_paid?: boolean
          notes?: string
          paid_at?: string | null
          queue_number?: number
          queue_position?: number
          section?: string | null
          status?: string
          status_token?: string
          student_id?: string | null
          student_name?: string | null
          submitted_at?: string
          total_amount?: number
          updated_at?: string
        }
        Relationships: []
      }
      print_prices: {
        Row: {
          paper_size: string
          price_per_page: number
          print_type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          paper_size: string
          price_per_page: number
          print_type: string
          updated_at?: string
        }
        Update: {
          paper_size?: string
          price_per_page?: number
          print_type?: string
          updated_at?: string
        }
        Relationships: []
      }
      print_rate_limits: {
        Row: {
          identifier_hash: string
          request_count: number
          updated_at: string
          window_started_at: string
        }
        ComputedFields: never
        Insert: {
          identifier_hash: string
          request_count?: number
          updated_at?: string
          window_started_at: string
        }
        Update: {
          identifier_hash?: string
          request_count?: number
          updated_at?: string
          window_started_at?: string
        }
        Relationships: []
      }
      print_settings: {
        Row: {
          color_threshold_percent: number
          file_retention_days: number
          id: number
          max_file_size_bytes: number
          queue_open: boolean
          shop_name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          color_threshold_percent?: number
          file_retention_days?: number
          id?: number
          max_file_size_bytes?: number
          queue_open?: boolean
          shop_name?: string
          updated_at?: string
        }
        Update: {
          color_threshold_percent?: number
          file_retention_days?: number
          id?: number
          max_file_size_bytes?: number
          queue_open?: boolean
          shop_name?: string
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const
