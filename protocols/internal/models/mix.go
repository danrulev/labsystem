package models

import "time"

// ============================================================================
// Состав смеси (рецепт)
// ============================================================================

// MixComponent — один компонент рецепта смеси для пробы.
// Соответствует таблице mix_components.
type MixComponent struct {
	ID                  string    `json:"id,omitempty" db:"id"`
	SampleID            string    `json:"sample_id,omitempty" db:"sample_id"`
	MaterialID          *string   `json:"material_id,omitempty" db:"material_id"`                       // FK на materials (nil для аддитивов)
	MaterialName        string    `json:"material_name" db:"material_name"`                             // Денормализация для отчёта
	ContentPct          *float64  `json:"content_pct,omitempty" db:"content_pct"`                       // Состав смеси (битум сверх 100 %), %
	ContentPct100       *float64  `json:"content_pct_100,omitempty" db:"content_pct_100"`               // Состав смеси (битум в 100 %), %
	DosagePer1000g      *float64  `json:"dosage_per_1000g,omitempty" db:"dosage_per_1000g"`             // Дозировка на замес 1000 кг
	IsAdditive          bool      `json:"is_additive" db:"is_additive"`                                 // true = ПАВ/стабилизатор
	AdditiveType        string    `json:"additive_type,omitempty" db:"additive_type"`                   // 'ПАВ', 'Стабилизатор'
	AdditiveName        string    `json:"additive_name,omitempty" db:"additive_name"`                   // 'ДАД-1С'
	AdditivePctInBinder *float64  `json:"additive_pct_in_binder,omitempty" db:"additive_pct_in_binder"` // % в битуме
	SortOrder           int       `json:"sort_order" db:"sort_order"`
	CreatedAt           time.Time `json:"created_at,omitempty" db:"created_at"`
}
