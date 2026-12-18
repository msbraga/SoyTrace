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
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      audit_log: {
        Row: {
          acao: string
          criado_em: string
          dados: Json | null
          documento_nome: string | null
          empresa: string | null
          id: number
          lote_id: string | null
          papel: Database["public"]["Enums"]["app_role"] | null
          registro_id: string | null
          tabela: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          acao: string
          criado_em?: string
          dados?: Json | null
          documento_nome?: string | null
          empresa?: string | null
          id?: never
          lote_id?: string | null
          papel?: Database["public"]["Enums"]["app_role"] | null
          registro_id?: string | null
          tabela: string
          user_id?: string | null
        }
        Update: {
          acao?: string
          criado_em?: string
          dados?: Json | null
          documento_nome?: string | null
          empresa?: string | null
          id?: never
          lote_id?: string | null
          papel?: Database["public"]["Enums"]["app_role"] | null
          registro_id?: string | null
          tabela?: string
          user_id?: string | null
        }
        Relationships: []
      }
      documentos: {
        Row: {
          area_ha: number | null
          arquivo_path: string
          enviado_em: string
          enviado_por: string
          excluido_em: string | null
          excluido_por: string | null
          id: string
          lote_id: string
          mime: string
          nome_arquivo: string
          oficial: boolean
          poligono: Json | null
          tamanho_bytes: number
          tipo: string
          titulo: string
          validade: string | null
          versao: number
        }
        ComputedFields: never
        Insert: {
          area_ha?: number | null
          arquivo_path: string
          enviado_em?: string
          enviado_por: string
          excluido_em?: string | null
          excluido_por?: string | null
          id?: string
          lote_id: string
          mime?: string
          nome_arquivo?: string
          oficial?: boolean
          poligono?: Json | null
          tamanho_bytes?: number
          tipo: string
          titulo?: string
          validade?: string | null
          versao?: number
        }
        Update: {
          area_ha?: number | null
          arquivo_path?: string
          enviado_em?: string
          enviado_por?: string
          excluido_em?: string | null
          excluido_por?: string | null
          id?: string
          lote_id?: string
          mime?: string
          nome_arquivo?: string
          oficial?: boolean
          poligono?: Json | null
          tamanho_bytes?: number
          tipo?: string
          titulo?: string
          validade?: string | null
          versao?: number
        }
        Relationships: [
          {
            foreignKeyName: "documentos_lote_id_fkey"
            columns: ["lote_id"]
            isOneToOne: false
            referencedRelation: "lotes"
            referencedColumns: ["id"]
          },
        ]
      }
      eventos_rastreamento: {
        Row: {
          id: string
          lat: number | null
          lng: number | null
          local_descricao: string
          lote_id: string
          ocorrido_em: string
          registrado_por: string
          tipo_status: Database["public"]["Enums"]["lote_status"]
        }
        ComputedFields: never
        Insert: {
          id?: string
          lat?: number | null
          lng?: number | null
          local_descricao?: string
          lote_id: string
          ocorrido_em?: string
          registrado_por: string
          tipo_status: Database["public"]["Enums"]["lote_status"]
        }
        Update: {
          id?: string
          lat?: number | null
          lng?: number | null
          local_descricao?: string
          lote_id?: string
          ocorrido_em?: string
          registrado_por?: string
          tipo_status?: Database["public"]["Enums"]["lote_status"]
        }
        Relationships: [
          {
            foreignKeyName: "eventos_rastreamento_lote_id_fkey"
            columns: ["lote_id"]
            isOneToOne: false
            referencedRelation: "lotes"
            referencedColumns: ["id"]
          },
        ]
      }
      fazendas: {
        Row: {
          created_at: string
          id: string
          municipio: string
          nome: string
          numero_car: string
          produtor_id: string
          uf: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          municipio?: string
          nome: string
          numero_car: string
          produtor_id: string
          uf?: string
        }
        Update: {
          created_at?: string
          id?: string
          municipio?: string
          nome?: string
          numero_car?: string
          produtor_id?: string
          uf?: string
        }
        Relationships: [
          {
            foreignKeyName: "fazendas_produtor_id_fkey"
            columns: ["produtor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      lote_vinculos: {
        Row: {
          aceite: Database["public"]["Enums"]["aceite_status"]
          aceito_em: string | null
          created_at: string
          encerrado_em: string | null
          encerrado_por: string | null
          etapa: string
          id: string
          lote_id: string
          papel: Database["public"]["Enums"]["app_role"]
          status: Database["public"]["Enums"]["vinculo_status"]
          user_id: string
          vinculado_por: string
        }
        ComputedFields: never
        Insert: {
          aceite?: Database["public"]["Enums"]["aceite_status"]
          aceito_em?: string | null
          created_at?: string
          encerrado_em?: string | null
          encerrado_por?: string | null
          etapa?: string
          id?: string
          lote_id: string
          papel: Database["public"]["Enums"]["app_role"]
          status?: Database["public"]["Enums"]["vinculo_status"]
          user_id: string
          vinculado_por: string
        }
        Update: {
          aceite?: Database["public"]["Enums"]["aceite_status"]
          aceito_em?: string | null
          created_at?: string
          encerrado_em?: string | null
          encerrado_por?: string | null
          etapa?: string
          id?: string
          lote_id?: string
          papel?: Database["public"]["Enums"]["app_role"]
          status?: Database["public"]["Enums"]["vinculo_status"]
          user_id?: string
          vinculado_por?: string
        }
        Relationships: [
          {
            foreignKeyName: "lote_vinculos_lote_id_fkey"
            columns: ["lote_id"]
            isOneToOne: false
            referencedRelation: "lotes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lote_vinculos_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      lotes: {
        Row: {
          codigo: string
          created_at: string
          id: string
          produtor_id: string
          qr_status: Database["public"]["Enums"]["qr_status"]
          qr_token: string
          safra: string
          status_atual: Database["public"]["Enums"]["lote_status"]
          talhao_id: string
          volume_t: number
        }
        ComputedFields: never
        Insert: {
          codigo?: string
          created_at?: string
          id?: string
          produtor_id: string
          qr_status?: Database["public"]["Enums"]["qr_status"]
          qr_token?: string
          safra: string
          status_atual?: Database["public"]["Enums"]["lote_status"]
          talhao_id: string
          volume_t: number
        }
        Update: {
          codigo?: string
          created_at?: string
          id?: string
          produtor_id?: string
          qr_status?: Database["public"]["Enums"]["qr_status"]
          qr_token?: string
          safra?: string
          status_atual?: Database["public"]["Enums"]["lote_status"]
          talhao_id?: string
          volume_t?: number
        }
        Relationships: [
          {
            foreignKeyName: "lotes_produtor_id_fkey"
            columns: ["produtor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lotes_talhao_id_fkey"
            columns: ["talhao_id"]
            isOneToOne: false
            referencedRelation: "talhoes"
            referencedColumns: ["id"]
          },
        ]
      }
      posicoes: {
        Row: {
          id: number
          lat: number
          lng: number
          registrado_em: string
          viagem_id: string
        }
        ComputedFields: never
        Insert: {
          id?: never
          lat: number
          lng: number
          registrado_em?: string
          viagem_id: string
        }
        Update: {
          id?: never
          lat?: number
          lng?: number
          registrado_em?: string
          viagem_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "posicoes_viagem_id_fkey"
            columns: ["viagem_id"]
            isOneToOne: false
            referencedRelation: "viagens"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          aprovado_em: string | null
          aprovado_por: string | null
          created_at: string
          documento: string | null
          email: string
          empresa: string
          id: string
          idioma: string
          nome: string
          pais: string
          status: Database["public"]["Enums"]["account_status"]
          telefone: string
          tipo_documento: string | null
        }
        ComputedFields: never
        Insert: {
          aprovado_em?: string | null
          aprovado_por?: string | null
          created_at?: string
          documento?: string | null
          email: string
          empresa?: string
          id: string
          idioma?: string
          nome?: string
          pais?: string
          status?: Database["public"]["Enums"]["account_status"]
          telefone?: string
          tipo_documento?: string | null
        }
        Update: {
          aprovado_em?: string | null
          aprovado_por?: string | null
          created_at?: string
          documento?: string | null
          email?: string
          empresa?: string
          id?: string
          idioma?: string
          nome?: string
          pais?: string
          status?: Database["public"]["Enums"]["account_status"]
          telefone?: string
          tipo_documento?: string | null
        }
        Relationships: []
      }
      talhoes: {
        Row: {
          area_ha: number | null
          created_at: string
          documento_origem_id: string | null
          documento_origem_path: string | null
          fazenda_id: string
          id: string
          nome: string
          poligono: Json | null
        }
        ComputedFields: never
        Insert: {
          area_ha?: number | null
          created_at?: string
          documento_origem_id?: string | null
          documento_origem_path?: string | null
          fazenda_id: string
          id?: string
          nome: string
          poligono?: Json | null
        }
        Update: {
          area_ha?: number | null
          created_at?: string
          documento_origem_id?: string | null
          documento_origem_path?: string | null
          fazenda_id?: string
          id?: string
          nome?: string
          poligono?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "talhoes_documento_origem_id_fkey"
            columns: ["documento_origem_id"]
            isOneToOne: false
            referencedRelation: "documentos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "talhoes_fazenda_id_fkey"
            columns: ["fazenda_id"]
            isOneToOne: false
            referencedRelation: "fazendas"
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
          role: Database["public"]["Enums"]["app_role"]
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
      verificacoes_desmatamento: {
        Row: {
          area_cultivada_ha: number | null
          area_declarada_ha: number | null
          cenas: Json | null
          documento_id: string | null
          executado_por: string | null
          explicacao_en: string | null
          explicacao_pt: string | null
          id: string
          lote_id: string | null
          metodo_versao: string | null
          modo: string
          motivos: NonNullable<Json>
          pct_desmatamento: number | null
          pct_divergente: number | null
          pct_sobreposicao: number | null
          perda_dentro_ha: number | null
          perda_entorno_ha: number | null
          periodo_antes: string | null
          periodo_depois: string | null
          poligono_declarado: Json | null
          poligono_detectado: Json | null
          poligono_perda: Json | null
          prodes: Json | null
          relatorio: Json | null
          relatorio_path: string | null
          resultado: Database["public"]["Enums"]["verificacao_resultado"]
          talhao_id: string
          verificado_em: string
        }
        ComputedFields: never
        Insert: {
          area_cultivada_ha?: number | null
          area_declarada_ha?: number | null
          cenas?: Json | null
          documento_id?: string | null
          executado_por?: string | null
          explicacao_en?: string | null
          explicacao_pt?: string | null
          id?: string
          lote_id?: string | null
          metodo_versao?: string | null
          modo?: string
          motivos?: NonNullable<Json>
          pct_desmatamento?: number | null
          pct_divergente?: number | null
          pct_sobreposicao?: number | null
          perda_dentro_ha?: number | null
          perda_entorno_ha?: number | null
          periodo_antes?: string | null
          periodo_depois?: string | null
          poligono_declarado?: Json | null
          poligono_detectado?: Json | null
          poligono_perda?: Json | null
          prodes?: Json | null
          relatorio?: Json | null
          relatorio_path?: string | null
          resultado: Database["public"]["Enums"]["verificacao_resultado"]
          talhao_id: string
          verificado_em?: string
        }
        Update: {
          area_cultivada_ha?: number | null
          area_declarada_ha?: number | null
          cenas?: Json | null
          documento_id?: string | null
          executado_por?: string | null
          explicacao_en?: string | null
          explicacao_pt?: string | null
          id?: string
          lote_id?: string | null
          metodo_versao?: string | null
          modo?: string
          motivos?: NonNullable<Json>
          pct_desmatamento?: number | null
          pct_divergente?: number | null
          pct_sobreposicao?: number | null
          perda_dentro_ha?: number | null
          perda_entorno_ha?: number | null
          periodo_antes?: string | null
          periodo_depois?: string | null
          poligono_declarado?: Json | null
          poligono_detectado?: Json | null
          poligono_perda?: Json | null
          prodes?: Json | null
          relatorio?: Json | null
          relatorio_path?: string | null
          resultado?: Database["public"]["Enums"]["verificacao_resultado"]
          talhao_id?: string
          verificado_em?: string
        }
        Relationships: [
          {
            foreignKeyName: "verificacoes_desmatamento_documento_id_fkey"
            columns: ["documento_id"]
            isOneToOne: false
            referencedRelation: "documentos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "verificacoes_desmatamento_lote_id_fkey"
            columns: ["lote_id"]
            isOneToOne: false
            referencedRelation: "lotes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "verificacoes_desmatamento_talhao_id_fkey"
            columns: ["talhao_id"]
            isOneToOne: false
            referencedRelation: "talhoes"
            referencedColumns: ["id"]
          },
        ]
      }
      viagens: {
        Row: {
          fim: string | null
          id: string
          inicio: string
          lote_id: string
          transportador_id: string
          vinculo_id: string | null
        }
        ComputedFields: never
        Insert: {
          fim?: string | null
          id?: string
          inicio?: string
          lote_id: string
          transportador_id: string
          vinculo_id?: string | null
        }
        Update: {
          fim?: string | null
          id?: string
          inicio?: string
          lote_id?: string
          transportador_id?: string
          vinculo_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "viagens_lote_id_fkey"
            columns: ["lote_id"]
            isOneToOne: false
            referencedRelation: "lotes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "viagens_transportador_id_fkey"
            columns: ["transportador_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "viagens_vinculo_id_fkey"
            columns: ["vinculo_id"]
            isOneToOne: false
            referencedRelation: "lote_vinculos"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      _vincular: {
        Args: {
          _etapa: string
          _identificador: string
          _lote_id: string
          _papel: Database["public"]["Enums"]["app_role"]
          _por: string
        }
        Returns: string
      }
      acessar_documento: {
        Args: { _acao: string; _documento_id: string }
        Returns: string
      }
      adicionar_vinculo: {
        Args: {
          _etapa?: string
          _identificador: string
          _lote_id: string
          _papel: Database["public"]["Enums"]["app_role"]
        }
        Returns: string
      }
      admin_definir_status: {
        Args: {
          _status: Database["public"]["Enums"]["account_status"]
          _user_id: string
        }
        Returns: undefined
      }
      conciliar_qr_validade: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      criar_lote: {
        Args: {
          _safra: string
          _talhao_id: string
          _vinculos?: Json
          _volume_t: number
        }
        Returns: string
      }
      definir_area_oficial: {
        Args: { _documento_id: string }
        Returns: undefined
      }
      documentacao_faltante: { Args: { _lote: string }; Returns: string[] }
      encerrar_vinculo: { Args: { _vinculo_id: string }; Returns: undefined }
      excluir_documento: { Args: { _documento_id: string }; Returns: undefined }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_approved: { Args: { _user_id: string }; Returns: boolean }
      listar_documentos: {
        Args: {
          _ate?: string
          _de?: string
          _lote?: string
          _pagina?: number
          _status?: string
          _tipo?: string
        }
        Returns: {
          codigo: string
          documento: Json
          vigente: boolean
        }[]
      }
      lote_auditoria: {
        Args: { _lote_id: string; _pagina?: number }
        Returns: {
          acao: string
          criado_em: string
          documento: string
          empresa: string
          id: number
          papel: Database["public"]["Enums"]["app_role"]
          quantidade: number
          ultima_em: string
        }[]
      }
      lote_participantes: {
        Args: { _lote_id: string }
        Returns: {
          aceite: Database["public"]["Enums"]["aceite_status"]
          criado_em: string
          empresa: string
          encerrado_em: string
          etapa: string
          nome: string
          papel: Database["public"]["Enums"]["app_role"]
          status: Database["public"]["Enums"]["vinculo_status"]
          user_id: string
          vinculo_id: string
        }[]
      }
      meus_convites: {
        Args: Record<PropertyKey, never>
        Returns: {
          codigo: string
          criado_em: string
          etapa: string
          lote_id: string
          produtor_empresa: string
          produtor_nome: string
          safra: string
          vinculo_id: string
          volume_t: number
        }[]
      }
      registrar_acesso_verificacao: {
        Args: { _acao: string; _verificacao_id: string }
        Returns: undefined
      }
      registrar_documento: {
        Args: {
          _area_ha?: number
          _ator: string
          _lote_id: string
          _path: string
          _poligono?: Json
          _tipo: string
          _titulo?: string
          _validade?: string
        }
        Returns: string
      }
      registrar_verificacao: {
        Args: {
          _ator: string
          _dados: Json
          _documento_id: string
          _lote_id: string
        }
        Returns: string
      }
      responder_convite: {
        Args: { _aceitar: boolean; _vinculo_id: string }
        Returns: undefined
      }
      resumo_documentacao: {
        Args: { _lotes: string[] }
        Returns: {
          faltantes: string[]
          lote_id: string
          qr_calculado: Database["public"]["Enums"]["qr_status"]
        }[]
      }
      selo_conformidade: {
        Args: { _lotes: string[] }
        Returns: {
          atual: boolean
          lote_id: string
          modo: string
          resultado: Database["public"]["Enums"]["verificacao_resultado"]
          verificado_em: string
        }[]
      }
      user_fazenda_ids: { Args: Record<PropertyKey, never>; Returns: string[] }
      user_lote_ids: { Args: Record<PropertyKey, never>; Returns: string[] }
      user_lote_resultado_ids: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      user_talhao_ids: { Args: Record<PropertyKey, never>; Returns: string[] }
    }
    Enums: {
      account_status: "pendente" | "aprovado" | "rejeitado"
      aceite_status: "pendente" | "aceito" | "recusado"
      app_role:
        | "produtor"
        | "transportador"
        | "armazem"
        | "importador"
        | "admin"
      lote_status:
        | "criado"
        | "em_transporte"
        | "armazenado"
        | "embarcado"
        | "entregue"
      qr_status: "rascunho" | "ativo" | "encerrado"
      verificacao_resultado:
        | "conforme"
        | "nao_conforme"
        | "inconclusivo"
        | "atencao"
      vinculo_status: "ativo" | "encerrado"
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
      account_status: ["pendente", "aprovado", "rejeitado"],
      aceite_status: ["pendente", "aceito", "recusado"],
      app_role: ["produtor", "transportador", "armazem", "importador", "admin"],
      lote_status: [
        "criado",
        "em_transporte",
        "armazenado",
        "embarcado",
        "entregue",
      ],
      qr_status: ["rascunho", "ativo", "encerrado"],
      verificacao_resultado: [
        "conforme",
        "nao_conforme",
        "inconclusivo",
        "atencao",
      ],
      vinculo_status: ["ativo", "encerrado"],
    },
  },
} as const
