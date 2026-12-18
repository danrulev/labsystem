package models

import "time"

// ============================================================================
// Состав смеси (рецепт)
// ============================================================================

// MixComponent — один компонент рецепта смеси для пробы.
// Соответствует таблице mix_components.
type MixComponent struct {
	ID                  string    `json:"id,omitempty"`
	SampleID            string    `json:"sample_id,omitempty"`
	MaterialID          *string   `json:"material_id,omitempty"`
	MaterialName        string    `json:"material_name" validate:"required,min=1,max=255" label:"Наименование"`
	ContentPct          *float64  `json:"content_pct,omitempty" validate:"omitempty,gte=0,lte=100" label:"%, сверх 100"`
	ContentPct100       *float64  `json:"content_pct_100,omitempty" validate:"omitempty,gte=0,lte=100" label:"%, в 100"`
	DosagePer1000g      *float64  `json:"dosage_per_1000g,omitempty" validate:"omitempty,gte=0" label:"Дозировка"`
	IsAdditive          bool      `json:"is_additive"`
	AdditiveType        string    `json:"additive_type,omitempty" validate:"max=50" label:"Тип аддитива"`
	AdditiveName        string    `json:"additive_name,omitempty" validate:"max=100" label:"Название аддитива"`
	AdditivePctInBinder *float64  `json:"additive_pct_in_binder,omitempty" validate:"omitempty,gte=0,lte=100" label:"% в битуме"`
	SortOrder           int       `json:"sort_order"`
	CreatedAt           time.Time `json:"created_at,omitempty"`
}
