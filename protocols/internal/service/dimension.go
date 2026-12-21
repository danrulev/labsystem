package service

import (
	"context"

	contextkeys "desktop_lab/internal/contextKey"
	"desktop_lab/internal/models"

	"go.uber.org/zap"
)

type DimensionService struct {
	repo DimensionRepo
	log  *zap.Logger
}

func NewDimensionService(repo DimensionRepo, log *zap.Logger) *DimensionService {
	return &DimensionService{repo: repo, log: log}
}

func (s *DimensionService) GetAvailableDimensions(ctx context.Context) ([]models.ContextDimension, error) {
	log := contextkeys.LoggerWith(ctx, s.log, zap.String("service_name", "GetAvailableDimensions"))
	log.Debug("getting available dimensions")

	dimensions, err := s.repo.GetAvailableDimensions(ctx)
	if err != nil {
		log.Error("failed to get available dimensions from repo", zap.Error(err))
		return nil, err
	}

	if len(dimensions) == 0 {
		log.Warn("no dimensions found")
	} else {
		log.Debug("successfully retrieved dimensions", zap.Int("count", len(dimensions)))
	}

	return dimensions, nil
}

func (s *DimensionService) AddDimension(ctx context.Context, dim models.ContextDimension) error {
	log := contextkeys.LoggerWith(ctx, s.log, zap.String("service_name", "AddDimension"))
	log.Debug("adding new dimension", zap.String("key_name", dim.KeyName), zap.String("label", dim.Label))

	err := s.repo.AddDimension(ctx, dim)
	if err != nil {
		log.Error("failed to add dimension to repo", zap.Error(err), zap.String("key_name", dim.KeyName))
		return err
	}

	log.Info("dimension successfully added", zap.String("key_name", dim.KeyName))
	return nil
}

func (s *DimensionService) UpdatePossibleValues(ctx context.Context, id string, values []string) error {
	log := contextkeys.LoggerWith(
		ctx, s.log,
		zap.String("service_name", "UpdatePossibleValues"),
		zap.String("dimension_id", id),
		zap.Int("values_count", len(values)),
	)
	log.Debug("updating possible values for dimension")

	err := s.repo.UpdatePossibleValues(ctx, id, values)
	if err != nil {
		log.Error("failed to update possible values", zap.Error(err))
		return err
	}

	log.Info("possible values successfully updated")
	return nil
}

func (s *DimensionService) DeletePossibleValues(ctx context.Context, id string) error {
	log := contextkeys.LoggerWith(
		ctx, s.log,
		zap.String("service_name", "DeletePossibleValues"),
		zap.String("dimension_id", id),
	)
	log.Debug("deleting possible values for dimension")

	err := s.repo.DeletePossibleValues(ctx, id)
	if err != nil {
		log.Error("failed to delete possible values", zap.Error(err))
		return err
	}

	log.Info("possible values successfully deleted")
	return nil
}

func (s *DimensionService) DeleteDimension(ctx context.Context, id string) error {
	log := contextkeys.LoggerWith(
		ctx, s.log,
		zap.String("service_name", "DeleteDimension"),
		zap.String("dimension_id", id),
	)
	log.Info("deleting dimension")

	err := s.repo.DeleteDimension(ctx, id)
	if err != nil {
		log.Error("failed to delete dimension from repo", zap.Error(err))
		return err
	}

	log.Info("dimension successfully deleted")
	return nil
}

func (s *DimensionService) GetDimensionByKey(ctx context.Context, key string) (models.ContextDimension, error) {
	log := contextkeys.LoggerWith(
		ctx, s.log,
		zap.String("service_name", "GetDimensionByKey"),
		zap.String("dimension_key", key),
	)
	log.Debug("getting dimension by key")

	dim, err := s.repo.GetDimensionByKey(ctx, key)
	if err != nil {
		log.Error("failed to get dimension by key from repo", zap.Error(err))
		return models.ContextDimension{}, err
	}

	log.Debug("dimension successfully retrieved", zap.String("key_name", dim.KeyName))
	return dim, nil
}

func (s *DimensionService) GetContextDimensionsByMaterialID(ctx context.Context, materialID string) ([]models.ContextDimension, error) {
	log := contextkeys.LoggerWith(
		ctx, s.log,
		zap.String("service_name", "GetContextDimensionsByMaterialID"),
		zap.String("material_id", materialID),
	)
	log.Debug("fetching context dimensions for material")

	dimensions, err := s.repo.GetContextDimensionsByMaterialID(ctx, materialID)
	if err != nil {
		log.Error("failed to get context dimensions from repo", zap.Error(err))
		return nil, err
	}

	log.Debug("successfully retrieved context dimensions", zap.Int("count", len(dimensions)))
	return dimensions, nil
}

// GetStandardDimensions - загрузка измерений стандарта
func (s *DimensionService) GetStandardDimensions(ctx context.Context, standardID string) ([]models.ContextDimension, error) {
	log := contextkeys.LoggerWith(
		ctx, s.log,
		zap.String("service_name", "GetStandardDimensions"),
		zap.String("standard_id", standardID),
	)
	log.Debug("fetching standard dimensions")

	dims, err := s.repo.GetStandardDimensions(ctx, standardID)
	if err != nil {
		log.Error("failed to fetch dimensions from repository", zap.Error(err))
		return nil, err
	}

	log.Debug("dimensions loaded",
		zap.Int("count", len(dims)),
		zap.String("standard_id", standardID))
	return dims, nil
}

func (s *DimensionService) AddContextDimensionToMaterial(ctx context.Context, materialID, dimensionID string, isRequired bool) error {
	log := contextkeys.LoggerWith(
		ctx, s.log,
		zap.String("service_name", "AddContextDimensionToMaterial"),
		zap.String("material_id", materialID),
		zap.String("dimension_id", dimensionID),
		zap.Bool("is_required", isRequired),
	)
	log.Debug("adding context dimension to material")

	err := s.repo.AddContextDimensionToMaterial(ctx, materialID, dimensionID, isRequired)
	if err != nil {
		log.Error("failed to add context dimension to material in repo", zap.Error(err))
		return err
	}

	log.Info("context dimension successfully added to material")
	return nil
}

func (s *DimensionService) DeleteContextDimensionFromMaterial(ctx context.Context, materialID, dimensionID string) error {
	log := contextkeys.LoggerWith(
		ctx, s.log,
		zap.String("service_name", "DeleteContextDimensionFromMaterial"),
		zap.String("material_id", materialID),
		zap.String("dimension_id", dimensionID),
	)
	log.Info("deleting context dimension from material")

	err := s.repo.DeleteContextDimensionFromMaterial(ctx, materialID, dimensionID)
	if err != nil {
		log.Error("failed to delete context dimension from material in repo", zap.Error(err))
		return err
	}

	log.Info("context dimension successfully deleted from material")
	return nil
}
