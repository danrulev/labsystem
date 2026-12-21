package mysql_repo

import (
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"strings"
	"time"

	"desktop_lab/internal/models"

	"github.com/google/uuid"
	"github.com/jmoiron/sqlx"
	"go.uber.org/zap"
)

type MaterialRepo struct {
	db  *sqlx.DB
	log *zap.Logger
}

func NewMaterialRepo(db *sqlx.DB, log *zap.Logger) *MaterialRepo {
	return &MaterialRepo{db: db, log: log}
}

func (r *MaterialRepo) Create(ctx context.Context, req models.CreateMaterialRequest) (models.Material, error) {
	log := logQuery(ctx, r.log, "INSERT", "materials", zap.String("name", req.Name))
	log.Debug("creating material")

	id := uuid.New().String()
	now := time.Now().UTC().Format(timeLayout)
	isActive := true
	if req.IsActive != nil {
		isActive = *req.IsActive
	}
	isActiveInt := 0
	if isActive {
		isActiveInt = 1
	}

	_, err := r.db.ExecContext(
		ctx,
		`INSERT INTO materials (id, name, code, description, is_active, created_at, updated_at)
		 VALUES (?, ?, ?, ?, ?, ?, ?)`,
		id, req.Name, nullString(req.Code), nullString(req.Description), isActiveInt, now, now,
	)
	if err != nil {
		return models.Material{}, err
	}
	return r.GetByID(ctx, id)
}

func (r *MaterialRepo) List(ctx context.Context, filter models.MaterialListFilter) ([]models.Material, int64, error) {
	log := logQuery(ctx, r.log, "SELECT", "materials",
		zap.Int64("limit", filter.Limit), zap.Int64("offset", filter.Offset))
	log.Debug("fetching materials list")

	if filter.Limit <= 0 || filter.Limit > 1000 {
		filter.Limit = 100
	}
	if filter.Offset < 0 {
		filter.Offset = 0
	}

	var fields []string
	var args []interface{}

	if filter.Name != nil && *filter.Name != "" {
		fields = append(fields, "name LIKE ?")
		args = append(args, "%"+*filter.Name+"%")
	}
	if filter.Code != nil && *filter.Code != "" {
		fields = append(fields, "code LIKE ?")
		args = append(args, "%"+*filter.Code+"%")
	}
	if filter.IsActive != nil {
		fields = append(fields, "is_active = ?")
		if *filter.IsActive {
			args = append(args, 1)
		} else {
			args = append(args, 0)
		}
	}

	where := ""
	if len(fields) > 0 {
		where = " WHERE " + strings.Join(fields, " AND ")
	}

	var total int64
	if err := r.db.QueryRowContext(ctx, "SELECT COUNT(*) FROM materials"+where, args...).Scan(&total); err != nil {
		return nil, 0, err
	}
	if total == 0 {
		return []models.Material{}, 0, nil
	}

	selArgs := append([]interface{}{}, args...)
	selArgs = append(selArgs, filter.Limit, filter.Offset)

	rows, err := r.db.QueryContext(
		ctx,
		`SELECT id, name, code, description, is_active, created_at, updated_at
		 FROM materials`+where+`
		 ORDER BY name ASC
		 LIMIT ? OFFSET ?`,
		selArgs...,
	)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()

	out := make([]models.Material, 0, filter.Limit)
	for rows.Next() {
		var m models.Material
		var code, desc, createdAt, updatedAt sql.NullString
		var isActive int

		if err := rows.Scan(&m.ID, &m.Name, &code, &desc, &isActive, &createdAt, &updatedAt); err != nil {
			return nil, 0, err
		}
		if code.Valid {
			m.Code = code.String
		}
		if desc.Valid {
			m.Description = desc.String
		}
		m.IsActive = isActive == 1
		if createdAt.Valid {
			if t, err := parseTime(createdAt.String); err == nil {
				m.CreatedAt = t
			}
		}
		if updatedAt.Valid {
			if t, err := parseTime(updatedAt.String); err == nil {
				m.UpdatedAt = t
			}
		}
		out = append(out, m)
	}
	if rows.Err() != nil {
		return nil, 0, err
	}
	return out, total, nil
}

func (r *MaterialRepo) GetAll(ctx context.Context) ([]models.Material, error) {
	log := logQuery(ctx, r.log, "SELECT", "materials")
	log.Debug("fetching all materials")

	rows, err := r.db.QueryContext(ctx, `SELECT id, name, code, created_at FROM materials ORDER BY name`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var materials []models.Material
	for rows.Next() {
		var m models.Material
		var createdAtRaw string

		err := rows.Scan(&m.ID, &m.Name, &m.Code, &createdAtRaw)
		if err != nil {
			return nil, fmt.Errorf("scan error: %w", err)
		}

		if createdAtRaw != "" {
			t, err := parseTime(createdAtRaw)
			if err == nil {
				m.CreatedAt = t
			} else {
				r.log.Warn("failed to parse material created_at", zap.String("raw", createdAtRaw), zap.Error(err))
			}
		}

		materials = append(materials, m)
	}
	if err := rows.Err(); err != nil {
		log.Error("rows iteration error", zap.Error(err))
		return nil, err
	}
	log.Debug("materials retrieved successfully", zap.Int("rows_returned", len(materials)))
	return materials, nil
}

func (r *MaterialRepo) GetByID(ctx context.Context, id string) (models.Material, error) {
	log := logQuery(ctx, r.log, "SELECT", "materials", zap.String("id", id))
	log.Debug("fetching material by ID")

	var m models.Material
	var code, desc, createdAt, updatedAt sql.NullString
	var isActive int

	err := r.db.QueryRowContext(
		ctx,
		`SELECT id, name, code, description, is_active, created_at, updated_at
		 FROM materials WHERE id = ?`, id,
	).Scan(&m.ID, &m.Name, &code, &desc, &isActive, &createdAt, &updatedAt)
	if err == sql.ErrNoRows {
		return models.Material{}, models.ErrNotFound
	}
	if err != nil {
		return models.Material{}, err
	}

	if code.Valid {
		m.Code = code.String
	}
	if desc.Valid {
		m.Description = desc.String
	}
	m.IsActive = isActive == 1
	if createdAt.Valid {
		if t, err := parseTime(createdAt.String); err == nil {
			m.CreatedAt = t
		}
	}
	if updatedAt.Valid {
		if t, err := parseTime(updatedAt.String); err == nil {
			m.UpdatedAt = t
		}
	}
	return m, nil
}

func (r *MaterialRepo) GetByName(ctx context.Context, name string) (models.Material, error) {
	log := logQuery(ctx, r.log, "SELECT", "materials", zap.String("material_name", name))
	log.Debug("fetching material by name")

	var m models.Material
	var createdAtRaw string

	err := r.db.QueryRowContext(
		ctx,
		`SELECT id, name, code, created_at FROM materials WHERE name = ?`, name,
	).Scan(&m.ID, &m.Name, &m.Code, &createdAtRaw)

	if err == sql.ErrNoRows {
		log.Debug("material not found", zap.String("material_name", name))
		return models.Material{}, nil
	}
	if err != nil {
		return models.Material{}, err
	}

	if createdAtRaw != "" {
		t, err := parseTime(createdAtRaw)
		if err == nil {
			m.CreatedAt = t
		}
	}

	log.Debug("material retrieved successfully", zap.String("material_name", name))
	return m, nil
}

func (r *MaterialRepo) Update(ctx context.Context, id string, req models.UpdateMaterialRequest) (models.Material, error) {
	log := logQuery(ctx, r.log, "UPDATE", "materials", zap.String("id", id))
	log.Debug("updating material")

	var fields []string
	var args []interface{}

	if req.Name != nil {
		fields = append(fields, "name = ?")
		args = append(args, *req.Name)
	}
	if req.Code != nil {
		fields = append(fields, "code = ?")
		args = append(args, nullString(*req.Code))
	}
	if req.Description != nil {
		fields = append(fields, "description = ?")
		args = append(args, nullString(*req.Description))
	}
	if req.IsActive != nil {
		fields = append(fields, "is_active = ?")
		if *req.IsActive {
			args = append(args, 1)
		} else {
			args = append(args, 0)
		}
	}

	if len(fields) == 0 {
		return r.GetByID(ctx, id)
	}

	fields = append(fields, "updated_at = ?")
	args = append(args, time.Now().UTC().Format(timeLayout))
	args = append(args, id)

	query := fmt.Sprintf(`UPDATE materials SET %s WHERE id = ?`, strings.Join(fields, ", "))
	if _, err := r.db.ExecContext(ctx, query, args...); err != nil {
		return models.Material{}, err
	}
	return r.GetByID(ctx, id)
}

func (r *MaterialRepo) Delete(ctx context.Context, id string) error {
	log := logQuery(ctx, r.log, "DELETE", "materials", zap.String("id", id))
	log.Debug("deleting material")

	// Проверяем, есть ли ссылки
	var count int64
	if err := r.db.QueryRowContext(ctx, "SELECT COUNT(*) FROM standards WHERE material_id = ?", id).Scan(&count); err != nil {
		return err
	}
	if count > 0 {
		return fmt.Errorf("материал используется в стандартах (%d)", count)
	}
	if err := r.db.QueryRowContext(ctx, "SELECT COUNT(*) FROM experiment_groups WHERE material_id = ?", id).Scan(&count); err != nil {
		return err
	}
	if count > 0 {
		return fmt.Errorf("материал используется в группах (%d)", count)
	}
	if err := r.db.QueryRowContext(ctx, "SELECT COUNT(*) FROM samples WHERE material_id = ?", id).Scan(&count); err != nil {
		return err
	}
	if count > 0 {
		return fmt.Errorf("материал используется в образцах (%d)", count)
	}

	res, err := r.db.ExecContext(ctx, "DELETE FROM materials WHERE id = ?", id)
	if err != nil {
		return err
	}
	rows, _ := res.RowsAffected()
	if rows == 0 {
		return models.ErrNotFound
	}
	return nil
}

func (r *MaterialRepo) GetContextDimensionsByMaterialID(ctx context.Context, materialID string) ([]models.ContextDimension, error) {
	log := logQuery(ctx, r.log, "SELECT", "materials", zap.String("material_id", materialID))
	log.Debug("fetching context dimensions for material")

	query := `
		SELECT cd.id, cd.key_name, cd.label, cd.data_type, cd.possible_values, cd.description
		FROM context_dimensions cd
		JOIN material_context_dims mcd ON cd.id = mcd.dimension_id
		WHERE mcd.material_id = ?
		ORDER BY cd.label
	`
	rows, err := r.db.QueryContext(ctx, query, materialID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var dims []models.ContextDimension
	for rows.Next() {
		var d models.ContextDimension
		var possibleValuesRaw sql.NullString
		var description sql.NullString

		err := rows.Scan(&d.ID, &d.KeyName, &d.Label, &d.DataType, &possibleValuesRaw, &description)
		if err != nil {
			return nil, err
		}

		if possibleValuesRaw.Valid && possibleValuesRaw.String != "" && possibleValuesRaw.String != "null" {
			json.Unmarshal([]byte(possibleValuesRaw.String), &d.PossibleValues)
		} else {
			d.PossibleValues = []string{}
		}

		dims = append(dims, d)
	}
	if err := rows.Err(); err != nil {
		log.Error("rows iteration error", zap.Error(err))
		return nil, err
	}

	log.Debug("query completed successfully",
		zap.Int("rows_returned", len(dims)))

	return dims, rows.Err()
}

func (r *MaterialRepo) AddContextDimensionToMaterial(ctx context.Context, materialID, dimensionID string, isRequired bool) error {
	log := logQuery(ctx, r.log, "INSERT", "material_context_dims", zap.String("material_id", materialID), zap.String("dimension_id", dimensionID))
	log.Debug("adding context dimension to material")

	id := uuid.New().String()
	isReqInt := 0
	if isRequired {
		isReqInt = 1
	}

	_, err := r.db.ExecContext(
		ctx,
		`INSERT INTO material_context_dims (id, material_id, dimension_id, is_required) VALUES (?, ?, ?, ?)`,
		id, materialID, dimensionID, isReqInt,
	)
	if err != nil {
		return fmt.Errorf("failed to add context dimension to material: %w", err)
	}
	log.Debug("context dimension added to material successfully")

	return nil
}

func (r *MaterialRepo) DeleteContextDimensionFromMaterial(ctx context.Context, materialID, dimensionID string) error {
	log := logQuery(ctx, r.log, "DELETE", "material_context_dims", zap.String("material_id", materialID), zap.String("dimension_id", dimensionID))
	log.Debug("deleting context dimension from material")

	_, err := r.db.ExecContext(
		ctx,
		`DELETE FROM material_context_dims WHERE material_id = ? AND dimension_id = ?`,
		materialID, dimensionID,
	)
	if err != nil {
		return fmt.Errorf("failed to delete context dimension from material: %w", err)
	}
	log.Debug("context dimension deleted from material successfully")
	return nil
}
