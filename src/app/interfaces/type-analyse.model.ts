
// models/type-analyse.model.ts
export interface TypeAnalyse {
    id: number;
    nom: string;
    prix: number;
    discipline?: string | null;
    codeCatalogue?: string | null;
    echantillon?: string | null;
    loinc?: string | null;
    delaiRoutine?: number | null;
    delaiUrgence?: number | null;
  }
