package models

import "time"

// ============================================================================
// Гранулометрический (зерновой) состав
// ============================================================================

// SieveAnalysis — одна строка ситового анализа для пробы.
// Соответствует таблице sieve_analyses.
type SieveAnalysis struct {
	ID          string    `json:"id,omitempty"`
	SampleID    string    `json:"sample_id,omitempty"`
	SieveSizeMM float64   `json:"sieve_size_mm" validate:"required,gt=0" label:"Размер сита"`
	PassingPct  float64   `json:"passing_pct" validate:"required,gte=0,lte=100" label:"Проход, %"`
	RetainedPct *float64  `json:"retained_pct,omitempty" validate:"omitempty,gte=0,lte=100" label:"Остаток, %"`
	SortOrder   int       `json:"sort_order"`
	CreatedAt   time.Time `json:"created_at,omitempty"`
}
