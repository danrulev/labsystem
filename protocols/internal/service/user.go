package service

import (
	"context"
	"fmt"

	"desktop_lab/internal/models"
	"desktop_lab/pkg/hasher"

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
	return &UserService{repo: repo, hash: hasher.NewHasher(), log: log}
}

func (s *UserService) List(ctx context.Context, filter models.UserListFilter) (models.UserListResponse, error) {
	users, total, err := s.repo.List(ctx, filter)
	if err != nil {
		return models.UserListResponse{}, err
	}

	meta := models.MakePaginatedMetadata(filter.Limit, filter.Offset, total)

	s.log.Debug(
		"successfully retrieved users list",
		zap.Int("returned_count", len(users)),
		zap.Int64("total_count", total),
	)

	return models.UserListResponse{
		Items: users,
		Meta:  meta,
	}, nil
}

func (s *UserService) GetByID(ctx context.Context, id string) (models.User, error) {
	return s.repo.GetByID(ctx, id)
}

func (s *UserService) Create(ctx context.Context, req models.CreateUserRequest) (models.User, error) {
	if existing, _ := s.repo.GetByEmail(ctx, req.Email); existing != nil {
		return models.User{}, fmt.Errorf("пользователь с таким email уже существует")
	}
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
	if req.Email != nil {
		existing, _ := s.repo.GetByEmail(ctx, *req.Email)
		if existing != nil && existing.ID != id {
			return models.User{}, fmt.Errorf("пользователь с таким email уже существует")
		}
	}
	if req.Role != nil {
		user, err := s.repo.GetByID(ctx, id)
		if err != nil {
			return models.User{}, err
		}
		if user.Role == "admin" && *req.Role != "admin" {
			if err := s.checkNotLastAdmin(ctx); err != nil {
				return models.User{}, err
			}
		}
	}
	return s.repo.Update(ctx, id, req)
}

func (s *UserService) Delete(ctx context.Context, id string) error {
	user, err := s.repo.GetByID(ctx, id)
	if err != nil {
		return err
	}
	if user.Role == "admin" {
		if err := s.checkNotLastAdmin(ctx); err != nil {
			return err
		}
	}
	return s.repo.Delete(ctx, id)
}

func (s *UserService) UpdateRole(ctx context.Context, id, role string) error {
	if role != models.AdminRole && role != models.EngineerRole &&
		role != models.TechnicianRole && role != "client" {
		return fmt.Errorf("некорректная роль: %s", role)
	}
	user, err := s.repo.GetByID(ctx, id)
	if err != nil {
		return err
	}
	if user.Role == "admin" && role != "admin" {
		if err := s.checkNotLastAdmin(ctx); err != nil {
			return err
		}
	}
	return s.repo.UpdateRole(ctx, id, role)
}

func (s *UserService) checkNotLastAdmin(ctx context.Context) error {
	role := "admin"
	_, total, err := s.repo.List(ctx, models.UserListFilter{
		Role: &role,
		Paginated: models.Paginated{
			Limit: 1,
		},
	})
	if err != nil {
		return fmt.Errorf("failed to count admins: %w", err)
	}

	if total == 1 {
		return fmt.Errorf("last admin user")
	}

	return nil
}
