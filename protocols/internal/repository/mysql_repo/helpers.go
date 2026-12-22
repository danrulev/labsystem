package mysql_repo

import (
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"time"
)

// timeLayout - единый формат времени для всех репозиториев (UTC)
const timeLayout = "2006-01-02 15:04:05"

// nullString возвращает sql.NullString для строк (пустая строка = NULL)
func nullString(s string) sql.NullString {
	if s == "" {
		return sql.NullString{Valid: false}
	}
	return sql.NullString{String: s, Valid: true}
}

// nullFloat64 возвращает sql.NullFloat64 для *float64 (nil = NULL)
func nullFloat64(f *float64) sql.NullFloat64 {
	if f == nil {
		return sql.NullFloat64{Valid: false}
	}
	return sql.NullFloat64{Float64: *f, Valid: true}
}

// parseTime парсит время из строки в формате UTC и возвращает локальное время
func parseTime(raw interface{}) (time.Time, error) {
	if raw == nil {
		return time.Time{}, nil
	}

	str, ok := raw.(string)
	if !ok {
		return time.Time{}, fmt.Errorf("expected string for time, got %T", raw)
	}

	if str == "" {
		return time.Time{}, nil
	}

	t, err := time.ParseInLocation(timeLayout, str, time.UTC)
	if err != nil {
		return time.Time{}, err
	}

	return t.Local(), nil
}

func parseTimeStr(s string) (time.Time, error) {
	if s == "" {
		return time.Time{}, nil
	}
	t, err := time.ParseInLocation(timeLayout, s, time.UTC)
	if err != nil {
		return time.Time{}, err
	}
	return t.Local(), nil
}

// checkContext проверяет контекст на отмену перед выполнением операции
func checkContext(ctx context.Context) error {
	select {
	case <-ctx.Done():
		return ctx.Err()
	default:
		return nil
	}
}

func parsePossibleValues(raw sql.NullString) []string {
	if !raw.Valid || raw.String == "" || raw.String == "null" {
		return []string{}
	}
	var out []string
	if err := json.Unmarshal([]byte(raw.String), &out); err != nil {
		return []string{}
	}
	return out
}
