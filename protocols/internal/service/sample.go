// internal/service/sample_service.go
package service

import (
	"context"
	"errors"
	"fmt"
	"time"

	contextkeys "desktop_lab/internal/contextKey"
	"desktop_lab/internal/models"

	"github.com/google/uuid"
	"go.uber.org/zap"
)

type SampleService struct {
	repo SampleRepo
	log  *zap.Logger
}

func NewSampleService(repo SampleRepo, log *zap.Logger) *SampleService {
	return &SampleService{repo: repo, log: log}
}

func (s *SampleService) GetList(ctx context.Context, filter models.SampleListFilter) (models.SampleListResponse, error) {
	samples, total, err := s.repo.GetList(ctx, filter)
	if err != nil {
		return models.SampleListResponse{}, err
	}
	return models.SampleListResponse{
		Items: samples,
		Meta:  models.MakePaginatedMetadata(filter.Limit, filter.Offset, total),
	}, nil
}

// CreateSample создает пробу отдельно (если нужно без протокола сразу)
func (s *SampleService) CreateSample(ctx context.Context, dto models.CreateSampleDTO, groupID string) (models.SampleFull, error) {
	log := contextkeys.LoggerWith(
		ctx, s.log,
		zap.String("service_name", "CreateSample"),
		zap.String("group_id", groupID),
		zap.String("sample_number", dto.SampleNumber),
		zap.Int("context_params_count", len(dto.ContextParams)),
	)
	log.Debug("creating new sample")

	// Валидация обязательных полей
	if dto.SampleNumber == "" {
		return models.SampleFull{}, errors.New("sample_number is required")
	}
	if dto.MaterialID == "" {
		return models.SampleFull{}, errors.New("material_id is required")
	}
	if groupID == "" {
		return models.SampleFull{}, errors.New("group_id is required")
	}

	nowUTC := time.Now().UTC()
	sampleID := uuid.New().String()
	sample := models.SampleFull{
		Sample: models.Sample{
			ID:            sampleID,
			GroupID:       groupID,
			MaterialID:    dto.MaterialID,
			SampleNumber:  dto.SampleNumber,
			ContextParams: dto.ContextParams,
			Note:          dto.Note,
			MixType:       dto.MixType,
			RecipeNumber:  dto.RecipeNumber,
			ObjectName:    dto.ObjectName,
			StandardCode:  dto.StandardCode,
			PhotoURL:      dto.PhotoURL,
			LengthMM:      dto.LengthMM,
			WidthMM:       dto.WidthMM,
			HeightMM:      dto.HeightMM,
			Shape:         dto.Shape,
			WeightGrams:   dto.WeightGrams,
			Color:         dto.Color,
			BatchNumber:   dto.BatchNumber,
			Manufacturer:  dto.Manufacturer,
			CreatedAt:     nowUTC,
			UpdatedAt:     nowUTC,
		},
	}
	if dto.CollectionDate != nil {
		sample.Sample.CollectionDate = *dto.CollectionDate
	}
	sample.Sample.CollectionPlace = dto.CollectionPlace

	sample.SieveAnalyses = make([]models.SieveAnalysis, len(dto.SieveAnalyses))
	for i, a := range dto.SieveAnalyses {
		sample.SieveAnalyses[i] = models.SieveAnalysis{
			SampleID:    sampleID,
			SieveSizeMM: a.SieveSizeMM,
			PassingPct:  a.PassingPct,
			RetainedPct: a.RetainedPct,
			SortOrder:   a.SortOrder,
		}
	}

	sample.MixComponents = make([]models.MixComponent, len(dto.MixComponents))
	for i, c := range dto.MixComponents {
		sample.MixComponents[i] = models.MixComponent{
			SampleID:            sampleID,
			MaterialID:          c.MaterialID,
			MaterialName:        c.MaterialName,
			ContentPct:          c.ContentPct,
			ContentPct100:       c.ContentPct100,
			DosagePer1000g:      c.DosagePer1000g,
			IsAdditive:          c.IsAdditive,
			AdditiveType:        c.AdditiveType,
			AdditiveName:        c.AdditiveName,
			AdditivePctInBinder: c.AdditivePctInBinder,
			SortOrder:           c.SortOrder,
		}
	}

	log.Debug("saving sample to repository", zap.String("sample_id", sample.Sample.ID))
	if err := s.repo.Create(ctx, sample); err != nil {
		log.Error("failed to create sample in repository",
			zap.Error(err),
			zap.String("sample_id", sample.Sample.ID),
			zap.String("group_id", groupID))
		return models.SampleFull{}, err
	}

	log.Info("sample successfully created",
		zap.String("sample_id", sample.Sample.ID),
		zap.String("sample_number", sample.Sample.SampleNumber))
	return sample, nil
}

// UpdateSample обновляет данные пробы с валидацией и логированием.
// Все поля DTO — опциональны. nil = «не менять», не-nil = «присвоить» (включая пустые значения).
func (s *SampleService) UpdateSample(ctx context.Context, id string, dto models.UpdateSampleDTO) (models.SampleFull, error) {
	log := contextkeys.LoggerWith(
		ctx, s.log,
		zap.String("service_name", "UpdateSample"),
		zap.String("sample_id", id),
	)
	log.Debug("updating sample")

	if id == "" {
		return models.SampleFull{}, errors.New("sample id is required")
	}

	// 1. Получаем текущий образец
	existing, err := s.repo.GetFull(ctx, id)
	if err != nil {
		log.Error("failed to get existing sample", zap.Error(err))
		return models.SampleFull{}, fmt.Errorf("failed to get sample: %w", err)
	}
	if existing.Sample.ID == "" {
		return models.SampleFull{}, errors.New("sample not found")
	}

	// 2. Обязательные поля: sample_number и material_id
	//    (по контракту DTO они обязательны, но проверяем на пустоту)
	if dto.SampleNumber != "" {
		existing.Sample.SampleNumber = dto.SampleNumber
	} else if existing.Sample.SampleNumber == "" {
		return models.SampleFull{}, errors.New("sample_number is required")
	}

	if dto.MaterialID != "" {
		existing.Sample.MaterialID = dto.MaterialID
	} else if existing.Sample.MaterialID == "" {
		return models.SampleFull{}, errors.New("material_id is required")
	}

	// 3. Опциональные скалярные поля — присваиваем только если переданы
	if dto.CollectionDate != nil {
		existing.Sample.CollectionDate = *dto.CollectionDate
	}
	if dto.CollectionPlace != nil {
		existing.Sample.CollectionPlace = *dto.CollectionPlace
	}
	if dto.ContextParams != nil {
		existing.Sample.ContextParams = dto.ContextParams
	}
	if dto.Note != nil {
		existing.Sample.Note = *dto.Note
	}
	if dto.GroupID != nil {
		existing.Sample.GroupID = *dto.GroupID
	}

	// Идентификация смеси / рецепта / объекта / стандарта
	if dto.MixType != nil {
		existing.Sample.MixType = *dto.MixType
	}
	if dto.RecipeNumber != nil {
		existing.Sample.RecipeNumber = *dto.RecipeNumber
	}
	if dto.ObjectName != nil {
		existing.Sample.ObjectName = *dto.ObjectName
	}
	if dto.StandardCode != nil {
		existing.Sample.StandardCode = *dto.StandardCode
	}

	// Расширенные поля образца
	if dto.PhotoURL != nil {
		existing.Sample.PhotoURL = *dto.PhotoURL
	}
	if dto.LengthMM != nil {
		existing.Sample.LengthMM = dto.LengthMM
	}
	if dto.WidthMM != nil {
		existing.Sample.WidthMM = dto.WidthMM
	}
	if dto.HeightMM != nil {
		existing.Sample.HeightMM = dto.HeightMM
	}
	if dto.Shape != nil {
		existing.Sample.Shape = *dto.Shape
	}
	if dto.WeightGrams != nil {
		existing.Sample.WeightGrams = dto.WeightGrams
	}
	if dto.Color != nil {
		existing.Sample.Color = *dto.Color
	}
	if dto.BatchNumber != nil {
		existing.Sample.BatchNumber = *dto.BatchNumber
	}
	if dto.Manufacturer != nil {
		existing.Sample.Manufacturer = *dto.Manufacturer
	}

	if dto.SieveAnalyses != nil {
		existing.SieveAnalyses = *dto.SieveAnalyses
	}

	if dto.MixComponents != nil {
		existing.MixComponents = *dto.MixComponents
	}

	existing.Sample.UpdatedAt = time.Now().UTC()

	// 4. Сохраняем скалярные поля пробы
	log.Debug("updating sample in repository", zap.String("sample_id", existing.Sample.ID))
	if err := s.repo.Update(ctx, existing); err != nil {
		log.Error("failed to update sample in repository",
			zap.Error(err),
			zap.String("sample_id", existing.Sample.ID))
		return models.SampleFull{}, fmt.Errorf("failed to update sample: %w", err)
	}

	log.Info("sample successfully updated",
		zap.String("sample_id", existing.Sample.ID),
		zap.String("sample_number", existing.Sample.SampleNumber))
	return existing, nil
}

// DeleteSample удаляет пробу по ID
func (s *SampleService) DeleteSample(ctx context.Context, id string) error {
	log := contextkeys.LoggerWith(
		ctx, s.log,
		zap.String("service_name", "DeleteSample"),
		zap.String("sample_id", id),
	)
	log.Debug("deleting sample")

	if id == "" {
		return errors.New("sample id is required")
	}

	// Проверяем существование образца
	existing, err := s.repo.GetByID(ctx, id)
	if err != nil {
		log.Error("failed to get sample before deletion", zap.Error(err))
		return fmt.Errorf("failed to get sample: %w", err)
	}
	if existing.ID == "" {
		return errors.New("sample not found")
	}

	if err := s.repo.Delete(ctx, id); err != nil {
		log.Error("failed to delete sample in repository",
			zap.Error(err),
			zap.String("sample_id", id))
		return fmt.Errorf("failed to delete sample: %w", err)
	}

	log.Info("sample successfully deleted",
		zap.String("sample_id", id),
		zap.String("sample_number", existing.SampleNumber))
	return nil
}

// GetSampleByID возвращает пробу по ID
func (s *SampleService) GetSampleByID(ctx context.Context, id string) (models.Sample, error) {
	log := contextkeys.LoggerWith(
		ctx, s.log,
		zap.String("service_name", "GetSampleByID"),
		zap.String("sample_id", id),
	)
	log.Debug("getting sample by ID")

	if id == "" {
		return models.Sample{}, errors.New("sample id is required")
	}

	sample, err := s.repo.GetByID(ctx, id)
	if err != nil {
		log.Error("failed to get sample from repository",
			zap.Error(err),
			zap.String("sample_id", id))
		return models.Sample{}, fmt.Errorf("failed to get sample: %w", err)
	}
	if sample.ID == "" {
		return models.Sample{}, errors.New("sample not found")
	}

	log.Debug("sample retrieved successfully",
		zap.String("sample_id", sample.ID),
		zap.String("sample_number", sample.SampleNumber))
	return sample, nil
}

// GetSamplesByGroupID возвращает все пробы группы
func (s *SampleService) GetSamplesByGroupID(ctx context.Context, groupID string) ([]models.Sample, error) {
	log := contextkeys.LoggerWith(
		ctx, s.log,
		zap.String("service_name", "GetSamplesByGroupID"),
		zap.String("group_id", groupID),
	)
	log.Debug("getting samples by group ID")

	if groupID == "" {
		return []models.Sample{}, nil
	}

	samples, err := s.repo.GetByGroupID(ctx, groupID)
	if err != nil {
		log.Error("failed to get samples from repository",
			zap.Error(err),
			zap.String("group_id", groupID))
		return nil, fmt.Errorf("failed to get samples: %w", err)
	}

	log.Debug("samples retrieved successfully",
		zap.String("group_id", groupID),
		zap.Int("count", len(samples)))
	return samples, nil
}

func (s *SampleService) GetSampleFull(ctx context.Context, id string) (models.SampleFull, error) {
	if id == "" {
		return models.SampleFull{}, errors.New("sample id is required")
	}
	full, err := s.repo.GetFull(ctx, id)
	if err != nil {
		return models.SampleFull{}, fmt.Errorf("failed to get sample: %w", err)
	}
	if full.Sample.ID == "" {
		return models.SampleFull{}, errors.New("sample not found")
	}
	return full, nil
}
