package service

import (
	"context"
	"fmt"

	"desktop_lab/internal/models"

	"github.com/google/uuid"
	"go.uber.org/zap"
)

type hash interface {
	GenerateHash(password string) (string, error)
	ComparePassword(hash string, password string) error
}

type UserService struct {
	repo UserRepo
	hash
	log *zap.Logger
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

func (s *UserService) Create(ctx context.Context, req models.CreateUserRequest) (models.User, error) {
	hashedPassword, err := s.hash.GenerateHash(req.Password)
	if err != nil {
		return models.User{}, fmt.Errorf("failed password save: %w", err)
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
	user, err := s.repo.GetByID(ctx, id)
	if err != nil {
		return err
	}
	if user.Role == "admin" {
		// Проверяем, сколько админов осталось
		users, _, _ := s.repo.List(ctx, 1000, 0)
		adminCount := 0
		for _, u := range users {
			if u.Role == "admin" {
				adminCount++
			}
		}
		if adminCount <= 1 {
			return fmt.Errorf("нельзя удалить последнего администратора")
		}
	}
	return s.repo.Delete(ctx, id)
}

func (s *UserService) UpdateRole(ctx context.Context, id, role string) error {
	return s.repo.UpdateRole(ctx, id, role)
}
