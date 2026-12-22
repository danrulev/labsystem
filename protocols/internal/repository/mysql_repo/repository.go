package mysql_repo

import (
	"context"
	"strings"

	contextkeys "desktop_lab/internal/contextKey"

	"github.com/jmoiron/sqlx"
	"go.uber.org/zap"
)

type Repository struct {
	Dimension *DimensionRepo
	Group     *ExperimentGroupRepo
	Material  *MaterialRepo

	Protocol         *ProtocolRepo
	Sample           *SampleRepo
	Standard         *StandardRepo
	Token            *TokenRepo
	User             *UserRepo
	Audit            *AuditRepo
	ProtocolVersion  *ProtocolVersionRepo
	ProtocolTemplate *ProtocolTemplateRepo
}

func NewRepository(db *sqlx.DB, log *zap.Logger) *Repository {
	return &Repository{
		Dimension:        NewDimensionRepo(db, log),
		Group:            NewExperimentGroupRepo(db, log),
		Material:         NewMaterialRepo(db, log),
		Protocol:         NewProtocolRepo(db, log),
		Sample:           NewSampleRepo(db, log),
		Standard:         NewStandardRepo(db, log),
		Token:            NewTokenRepo(db, log),
		User:             NewUserRepo(db, log),
		Audit:            NewAuditRepo(db, log),
		ProtocolVersion:  NewProtocolVersionRepo(db, log),
		ProtocolTemplate: NewProtocolTemplateRepo(db, log),
	}
}

func logQuery(ctx context.Context, log *zap.Logger, repo, operation, table string, fields ...zap.Field) *zap.Logger {
	return contextkeys.LoggerWith(ctx, log, append([]zap.Field{
		zap.String("repo", repo),
		zap.String("operation", operation),
		zap.String("table", table),
	}, fields...)...)
}

func boolToInt(b bool) int {
	if b {
		return 1
	}
	return 0
}

func escapeLike(s string) string {
	r := strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`)
	return r.Replace(s)
}
