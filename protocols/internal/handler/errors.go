package handler

import (
	"github.com/gin-gonic/gin"
	"go.uber.org/zap"
)

// ErrorCode — код ошибки для API.
type ErrorCode string

const (
	ErrCodeValidation   ErrorCode = "VALIDATION_ERROR"
	ErrCodeUnauthorized ErrorCode = "UNAUTHORIZED"
	ErrCodeForbidden    ErrorCode = "FORBIDDEN"
	ErrCodeNotFound     ErrorCode = "NOT_FOUND"
	ErrCodeConflict     ErrorCode = "CONFLICT"
	ErrCodeInternal     ErrorCode = "INTERNAL_ERROR"
	ErrCodeBadRequest   ErrorCode = "BAD_REQUEST"
	ErrCodeRateLimit    ErrorCode = "RATE_LIMIT_EXCEEDED"
)

// ErrorResponse — единый формат ответа с ошибкой.
type ErrorResponse struct {
	Error     string    `json:"error"`
	Code      ErrorCode `json:"code"`
	Message   string    `json:"message,omitempty"`
	RequestID string    `json:"request_id,omitempty"`
}

// newErrorResponse отправляет JSON-ответ с ошибкой и логирует её.
func (h *Handler) newErrorResponse(c *gin.Context, statusCode int, handlerName, message string, err error) {
	requestID := h.getRequestID(c)
	if requestID == "" {
		requestID = "unknown"
	}

	// Логируем с полным контекстом
	fields := []zap.Field{
		zap.String("client_ip", c.ClientIP()),
		zap.String("request_id", requestID),
		zap.String("handler", handlerName),
		zap.String("message", message),
		zap.Int("status_code", statusCode),
		zap.String("path", c.Request.URL.Path),
		zap.String("method", c.Request.Method),
	}
	if userID, e := getUserID(c); e == nil {
		fields = append(fields, zap.String("user_id", userID))
	}
	if err != nil {
		fields = append(fields, zap.Error(err))
	}
	var logFn func(string, ...zap.Field)
	switch {
	case statusCode >= 500:
		logFn = h.log.Error
	case statusCode >= 400:
		logFn = h.log.Warn
	default:
		logFn = h.log.Info
	}
	logFn("api_error", fields...)

	code := statusToCode(statusCode)

	c.AbortWithStatusJSON(statusCode, ErrorResponse{
		Error:     message,
		Code:      code,
		RequestID: requestID,
	})
}

func statusToCode(status int) ErrorCode {
	switch {
	case status == 400:
		return ErrCodeBadRequest
	case status == 401:
		return ErrCodeUnauthorized
	case status == 403:
		return ErrCodeForbidden
	case status == 404:
		return ErrCodeNotFound
	case status == 409:
		return ErrCodeConflict
	case status == 422:
		return ErrCodeValidation
	case status == 429:
		return ErrCodeRateLimit
	default:
		return ErrCodeInternal
	}
}

// newValidationErrorResponse — для ошибок валидации (422).
func (h *Handler) newValidationErrorResponse(c *gin.Context, handlerName string, err error) {
	h.newErrorResponse(c, 422, handlerName, err.Error(), err)
}
