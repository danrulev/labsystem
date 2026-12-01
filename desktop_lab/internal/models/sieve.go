package models

import "time"

// ============================================================================
// Гранулометрический (зерновой) состав
// ============================================================================

// SieveAnalysis — одна строка ситового анализа для пробы.
// Соответствует таблице sieve_analyses.
type SieveAnalysis struct {
	ID          string    `json:"id,omitempty" db:"id"`
	SampleID    string    `json:"sample_id,omitempty" db:"sample_id"`
	SieveSizeMM float64   `json:"sieve_size_mm" db:"sieve_size_mm"`         // Размер сита, мм
	PassingPct  float64   `json:"passing_pct" db:"passing_pct"`             // Содержание зерен мельче данного размера, %
	RetainedPct *float64  `json:"retained_pct,omitempty" db:"retained_pct"` // Остаток на сите, % (опционально)
	SortOrder   int       `json:"sort_order" db:"sort_order"`               // Порядок вывода
	CreatedAt   time.Time `json:"created_at,omitempty" db:"created_at"`
}
