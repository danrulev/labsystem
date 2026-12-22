package service

import (
	"context"
	"fmt"

	contextkeys "desktop_lab/internal/contextKey"
	"desktop_lab/internal/models"

	"github.com/google/uuid"
	"go.uber.org/zap"
)

type MaterialService struct {
	repo MaterialRepo
	log  *zap.Logger
}

func NewMaterialService(repo MaterialRepo, log *zap.Logger) *MaterialService {
	return &MaterialService{repo: repo, log: log}
}

func (s *MaterialService) Create(ctx context.Context, req models.CreateMaterialRequest) (models.Material, error) {
	log := contextkeys.LoggerWith(
		ctx, s.log,
		zap.String("service_name", "Create"),
		zap.String("material_name", req.Name),
		zap.String("material_code", req.Code),
	)
	log.Debug("creating new material")

	if req.Name == "" {
		log.Warn("validation failed: name is required")
		return models.Material{}, fmt.Errorf("name is required")
	}

	mat := models.Material{
		ID:          uuid.New().String(),
		Name:        req.Name,
		Description: req.Description,
		Code:        req.Code,
		IsActive:    true,
	}

	m, err := s.repo.Create(ctx, mat)
	if err != nil {
		log.Error("failed to create material in repo", zap.Error(err))
		return models.Material{}, err
	}

	log.Info("material successfully created", zap.String("material_id", mat.ID))
	return m, nil
}

func (s *MaterialService) List(ctx context.Context, filter models.MaterialListFilter) (models.MaterialListResponse, error) {
	log := contextkeys.LoggerWith(ctx, s.log, zap.String("service_name", "List"))
	log.Debug("listing materials with filter",
		zap.Int64("limit", filter.Limit), zap.Int64("offset", filter.Offset))

	items, total, err := s.repo.List(ctx, filter)
	if err != nil {
		log.Error("failed to list materials", zap.Error(err))
		return models.MaterialListResponse{}, err
	}
	return models.MaterialListResponse{
		Items: items,
		Meta:  models.MakePaginatedMetadata(filter.Limit, filter.Offset, total),
	}, nil
}

func (s *MaterialService) GetAll(ctx context.Context) ([]models.Material, error) {
	log := contextkeys.LoggerWith(ctx, s.log, zap.String("service_name", "GetAll"))
	log.Debug("fetching all materials")

	mats, err := s.repo.GetAll(ctx)
	if err != nil {
		log.Error("failed to get materials from repo", zap.Error(err))
		return nil, err
	}

	log.Debug("successfully retrieved materials", zap.Int("count", len(mats)))
	return mats, nil
}

func (s *MaterialService) GetByID(ctx context.Context, id string) (models.Material, error) {
	log := contextkeys.LoggerWith(
		ctx, s.log,
		zap.String("service_name", "GetByID"),
		zap.String("material_id", id),
	)
	log.Debug("fetching material by ID")

	mat, err := s.repo.GetByID(ctx, id)
	if err != nil {
		log.Error("failed to get material from repo", zap.Error(err))
		return models.Material{}, err
	}

	log.Debug("material successfully retrieved", zap.String("material_name", mat.Name))
	return mat, nil
}

func (s *MaterialService) GetOrCreate(ctx context.Context, req models.CreateMaterialRequest) (string, error) {
	log := contextkeys.LoggerWith(
		ctx, s.log,
		zap.String("service_name", "GetOrCreate"),
		zap.String("material_name", req.Name),
		zap.String("material_code", req.Code),
	)
	log.Debug("getting or creating material")

	// Пробуем найти
	mat, err := s.repo.GetByName(ctx, req.Name)
	if err != nil {
		log.Error("failed to search material by name in repo", zap.Error(err))
		return "", err
	}

	// Если нашли, возвращаем ID
	if mat.ID != "" {
		log.Debug("material found, returning existing ID", zap.String("material_id", mat.ID))
		return mat.ID, nil
	}

	// Если не нашли, создаем
	log.Info("material not found, creating new one")
	newMat, err := s.Create(ctx, req)
	if err != nil {
		// Create уже залогировал ошибку, но добавим контекст
		log.Error("failed to create new material in GetOrCreate", zap.Error(err))
		return "", err
	}

	log.Info("new material created via GetOrCreate", zap.String("material_id", newMat.ID))
	return newMat.ID, nil
}
