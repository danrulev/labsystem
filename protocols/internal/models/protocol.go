package models

import "time"

// Protocol соответствует таблице protocols
type Protocol struct {
	ID                    string    `json:"id" db:"id"`
	SampleID              string    `json:"sample_id" db:"sample_id"`
	ProtocolNumber        string    `json:"protocol_number,omitempty" db:"protocol_number"`
	LabName               string    `json:"lab_name,omitempty" db:"lab_name"`
	OperatorName          string    `json:"operator_name,omitempty" db:"operator_name"`
	ResponsiblePersonName string    `json:"responsible_person_name,omitempty" db:"responsible_person_name"`
	TestDate              time.Time `json:"test_date,omitempty" db:"test_date"`
	Status                string    `json:"status" db:"status"`
	Note                  string    `json:"note,omitempty" db:"note"`
	CreatedAt             time.Time `json:"created_at" db:"created_at"`
	UpdatedAt             time.Time `json:"updated_at" db:"updated_at"`
}

// ProtocolFull — агрегированный ответ (не маппится напрямую в БД)
type ProtocolFull struct {
	Protocol      Protocol             `json:"protocol" db:"-"`
	Sample        Sample               `json:"sample" db:"-"`
	SieveAnalyses []SieveAnalysis      `json:"sieve_analyses" db:"-"`
	MixComponents []MixComponent       `json:"mix_components" db:"-"`
	Material      Material             `json:"material" db:"-"`
	Results       []TestResultResponse `json:"results" db:"-"`
}

// GetProtocolByIDRequest — агрегированный ответ
type GetProtocolByIDRequest struct {
	Protocol Protocol     `json:"Protocol" db:"-"`
	Results  []TestResult `json:"Results" db:"-"`
}

type UpdateProtocolRequest struct {
	GroupID               *string           `json:"group_id,omitempty" validate:"omitempty,uuid" label:"Группа"`
	LabName               *string           `json:"lab_name,omitempty" validate:"omitempty,min=1,max=255" label:"Лаборатория"`
	OperatorName          *string           `json:"operator_name,omitempty" validate:"omitempty,min=1,max=255" label:"Оператор"`
	ResponsiblePersonName *string           `json:"responsible_person_name,omitempty" validate:"omitempty,max=255" label:"Ответственное лицо"`
	TestDate              *time.Time        `json:"test_date,omitempty" label:"Дата испытания"`
	SampleNumber          *string           `json:"sample_number,omitempty" validate:"omitempty,min=1,max=100" label:"Номер пробы"`
	CollectionPlace       *string           `json:"collection_place,omitempty" validate:"omitempty,max=500" label:"Место отбора"`
	CollectionDate        *time.Time        `json:"collection_date,omitempty" label:"Дата отбора"`
	ContextParams         map[string]string `json:"context_params,omitempty" label:"Параметры контекста"`
	Note                  *string           `json:"note,omitempty" validate:"omitempty,max=2000" label:"Заметка"`
}

type CreateProtocolRequest struct {
	GroupID               string            `json:"group_id" validate:"required,uuid" label:"Группа"`
	Sample                CreateSampleDTO   `json:"sample" validate:"required" label:"Проба"`
	LabName               string            `json:"lab_name" validate:"required,min=1,max=255" label:"Лаборатория"`
	OperatorName          string            `json:"operator_name" validate:"required,min=1,max=255" label:"Оператор"`
	ResponsiblePersonName *string           `json:"responsible_person_name,omitempty" validate:"omitempty,max=255" label:"Ответственное лицо"`
	Note                  string            `json:"note,omitempty" validate:"max=2000" label:"Заметка"`
	Results               []CreateResultDTO `json:"results" validate:"required,min=1,dive" label:"Результаты"`
}

type CreateResultDTO struct {
	MethodID  string            `json:"method_id" validate:"required,uuid" label:"Метод"`
	RawInputs map[string]string `json:"raw_inputs" label:"Входные данные"`
	Note      string            `json:"note,omitempty" validate:"max=1000" label:"Заметка"`
}

type CreateProtocolForSampleRequest struct {
	LabName               string            `json:"lab_name" validate:"required,min=1,max=255" label:"Лаборатория"`
	OperatorName          string            `json:"operator_name" validate:"required,min=1,max=255" label:"Оператор"`
	ResponsiblePersonName string            `json:"responsible_person_name,omitempty" validate:"max=255" label:"Ответственное лицо"`
	Note                  string            `json:"note,omitempty" validate:"max=2000" label:"Заметка"`
	ContextParams         map[string]string `json:"context_params,omitempty" label:"Параметры контекста"`
	Results               []CreateResultDTO `json:"results" validate:"required,min=1,dive" label:"Результаты"`
}

type FullProtocolResponse struct {
	Protocol Protocol     `json:"protocol" db:"-"`
	Results  []TestResult `json:"results" db:"-"`
	Samples  []Sample     `json:"samples" db:"-"`
}

type ProtocolListFilter struct {
	ProtocolID    *string    `json:"protocol_id" form:"protocol_id"`
	LabName       *string    `json:"lab_name" form:"lab_name"`
	OperatorName  *string    `json:"operator_name" form:"operator_name"`
	Status        *string    `json:"status" form:"status"`
	StartTestDate *time.Time `json:"start_test_date" form:"start_test_date"`
	EndTestDate   *time.Time `json:"end_test_date" form:"end_test_date"`
	Paginated
}

type ProtocolListResponse struct {
	Items []Protocol        `json:"items"`
	Meta  PaginatedMetadata `json:"meta"`
}

func (p *ProtocolFull) IsEmpty() bool {
	return p.Protocol.ID == ""
}
