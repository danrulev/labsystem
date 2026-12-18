package contextkeys

import (
	"context"

	"go.uber.org/zap"
)

type contextKey string

const (
	RequestIDKey contextKey = "request_id"
	RoleKey      contextKey = "role"
	UserIDKey    contextKey = "user_id"
)

func LoggerWith(ctx context.Context, log *zap.Logger, fields ...zap.Field) *zap.Logger {
	base := []zap.Field{}
	if requestID, ok := ctx.Value(RequestIDKey).(string); ok && requestID != "" {
		base = append(base, zap.String("request_id", requestID))
	}
	if userID, ok := ctx.Value(UserIDKey).(string); ok && userID != "" {
		base = append(base, zap.String("user_id", userID))
	}
	return log.With(append(base, fields...)...)
}
