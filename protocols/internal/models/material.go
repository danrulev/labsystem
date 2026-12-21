package models

import "time"

// Material соответствует таблице materials
type Material struct {
	ID          string    `json:"id" db:"id"`
	Name        string    `json:"name" db:"name"`
	Code        string    `json:"code,omitempty" db:"code"`
	Description string    `json:"description,omitempty" db:"description"`
	IsActive    bool      `json:"is_active" db:"is_active"`
	CreatedAt   time.Time `json:"created_at" db:"created_at"`
	UpdatedAt   time.Time `json:"updated_at,omitempty" db:"updated_at"`
}

type CreateMaterialRequest struct {
	Name        string `json:"name" validate:"required,min=1,max=255" label:"Название"`
	Code        string `json:"code,omitempty" validate:"max=50" label:"Код"`
	Description string `json:"description,omitempty" validate:"max=2000" label:"Описание"`
	IsActive    *bool  `json:"is_active,omitempty" label:"Активен"`
}

type UpdateMaterialRequest struct {
	Name        *string `json:"name,omitempty" validate:"omitempty,min=1,max=255" label:"Название"`
	Code        *string `json:"code,omitempty" validate:"omitempty,max=50" label:"Код"`
	Description *string `json:"description,omitempty" validate:"omitempty,max=2000" label:"Описание"`
	IsActive    *bool   `json:"is_active,omitempty" label:"Активен"`
}

type MaterialListFilter struct {
	Name     *string `json:"name" form:"name"`
	Code     *string `json:"code" form:"code"`
	IsActive *bool   `json:"is_active" form:"is_active"`
	Paginated
}

type MaterialListResponse struct {
	Items []Material        `json:"items"`
	Meta  PaginatedMetadata `json:"meta"`
}
