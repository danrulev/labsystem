package service

import (
	"context"
	"fmt"

	"desktop_lab/internal/models"

	"github.com/google/uuid"
	"go.uber.org/zap"
)

type UserService struct {
	repo UserRepo
	log  *zap.Logger
}

func NewUserService(repo UserRepo, log *zap.Logger) *UserService {
	return &UserService{repo: repo, log: log}
}

func (s *UserService) List(ctx context.Context, limit, offset int64) ([]models.User, int64, error) {
	return s.repo.List(ctx, limit, offset)
}

func (s *UserService) GetByID(ctx context.Context, id string) (models.User, error) {
	return s.repo.GetByID(ctx, id)
}

func (s *UserService) Create(ctx context.Context, req models.CreateUserRequest, hashedPassword string) (models.User, error) {
	// Проверка, что email не занят
	if existing, _ := s.repo.GetByEmail(ctx, req.Email); existing != nil {
		return models.User{}, fmt.Errorf("пользователь с таким email уже существует")
	}

	user := models.User{
		ID:       uuid.New().String(),
		Name:     req.Name,
		Email:    req.Email,
		Password: hashedPassword,
		Role:     req.Role,
	}
	if err := s.repo.Create(ctx, user); err != nil {
		return models.User{}, err
	}
	return user, nil
}

func (s *UserService) Update(ctx context.Context, id string, req models.UpdateUserRequest) (models.User, error) {
	return s.repo.Update(ctx, id, req)
}

func (s *UserService) Delete(ctx context.Context, id string) error {
	return s.repo.Delete(ctx, id)
}

func (s *UserService) UpdateRole(ctx context.Context, id, role string) error {
	return s.repo.UpdateRole(ctx, id, role)
}
