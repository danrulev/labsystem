package models

import "time"

// ExperimentGroup соответствует таблице experiment_groups
type ExperimentGroup struct {
	ID                    string    `json:"id" db:"id"`
	Name                  string    `json:"name" db:"name"`
	MaterialID            string    `json:"material_id" db:"material_id"`
	ProjectName           string    `json:"project_name" db:"project_name"`
	ObjectType            string    `json:"object_type,omitempty" db:"object_type"`
	Customer              string    `json:"customer,omitempty" db:"customer"`
	ContractNumber        string    `json:"contract_number,omitempty" db:"contract_number"`
	Status                string    `json:"status" db:"status"`
	ResponsiblePersonName string    `json:"responsible_person_name,omitempty" db:"responsible_person_name"`
	Location              string    `json:"location,omitempty" db:"location"`
	Description           string    `json:"description,omitempty" db:"description"`
	CreatedAt             time.Time `json:"created_at" db:"created_at"`
	UpdatedAt             time.Time `json:"updated_at,omitempty" db:"updated_at"`
}

type CreateGroupDTO struct {
	Name                  string `json:"name" validate:"required,min=1,max=255" label:"Название"`
	ProjectName           string `json:"project_name" validate:"required,min=1,max=255" label:"Проект"`
	MaterialID            string `json:"material_id" validate:"required,uuid" label:"Материал"`
	ObjectType            string `json:"object_type,omitempty" validate:"max=100" label:"Тип объекта"`
	Customer              string `json:"customer,omitempty" validate:"max=255" label:"Заказчик"`
	ContractNumber        string `json:"contract_number,omitempty" validate:"max=100" label:"Номер контракта"`
	Status                string `json:"status,omitempty" validate:"omitempty,oneof=draft in_progress completed archived" label:"Статус"`
	ResponsiblePersonName string `json:"responsible_person_name,omitempty" validate:"max=255" label:"Ответственный"`
	Location              string `json:"location,omitempty" validate:"max=255" label:"Место"`
	Description           string `json:"description,omitempty" validate:"max=2000" label:"Описание"`
}

type UpdateExperimentGroup struct {
	Name                  *string `json:"name,omitempty" validate:"omitempty,min=1,max=255" label:"Название"`
	ProjectName           *string `json:"project_name,omitempty" validate:"omitempty,min=1,max=255" label:"Проект"`
	ObjectType            *string `json:"object_type,omitempty" validate:"omitempty,max=100" label:"Тип объекта"`
	Customer              *string `json:"customer,omitempty" validate:"omitempty,max=255" label:"Заказчик"`
	ContractNumber        *string `json:"contract_number,omitempty" validate:"omitempty,max=100" label:"Номер контракта"`
	Status                *string `json:"status,omitempty" validate:"omitempty,oneof=draft in_progress completed archived" label:"Статус"`
	ResponsiblePersonName *string `json:"responsible_person_name,omitempty" validate:"omitempty,max=255" label:"Ответственный"`
	Location              *string `json:"location,omitempty" validate:"omitempty,max=255" label:"Место"`
	Description           *string `json:"description,omitempty" validate:"omitempty,max=2000" label:"Описание"`
}

type FullProtocolGroupResponse struct {
	Protocols []Protocol `json:"protocols" db:"-"`
	Samples   []Sample   `json:"samples" db:"-"`
}

type GroupSummary struct {
	GroupID       string                `json:"group_id"`
	GroupName     string                `json:"group_name"`
	MaterialID    string                `json:"material_id"`
	TotalSamples  int                   `json:"total_samples"`
	CompliantRate float64               `json:"compliant_rate"`
	Results       []MethodResultSummary `json:"results"`
}

type GroupListFilter struct {
	Name        *string `form:"name"`
	MaterialID  *string `form:"material_id"`
	ProjectName *string `form:"project_name"`
	ObjectType  *string `form:"object_type"`
	Customer    *string `form:"customer"`
	Status      *string `form:"status"`
	Location    *string `form:"location"`
	Paginated
}

type GroupListResponse struct {
	Items []ExperimentGroup `json:"items"`
	Meta  PaginatedMetadata `json:"meta"`
}
