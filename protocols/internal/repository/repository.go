package repository

import (
	"context"

	contextkeys "desktop_lab/internal/contextKey"
	"desktop_lab/internal/repository/mysql_repo"

	"github.com/jmoiron/sqlx"
	"go.uber.org/zap"
)

func loggerWith(ctx context.Context, log *zap.Logger, fields ...zap.Field) *zap.Logger {
	base := []zap.Field{}
	if requestID, ok := ctx.Value(contextkeys.RequestIDKey).(string); ok && requestID != "" {
		base = append(base, zap.String("request_id", requestID))
	}
	if userID, ok := ctx.Value(contextkeys.UserIDKey).(string); ok && userID != "" {
		base = append(base, zap.String("user_id", userID))
	}
	return log.With(append(base, fields...)...)
}

type Repository struct {
	*mysql_repo.Repository
}

func NewRepository(db *sqlx.DB, log *zap.Logger) *Repository {
	return &Repository{
		Repository: mysql_repo.NewRepository(db, log),
	}
}
