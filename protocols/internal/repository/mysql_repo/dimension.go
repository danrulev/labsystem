package mysql_repo

import (
	"context"
	"database/sql"
	"encoding/json"
	"fmt"

	contextkeys "desktop_lab/internal/contextKey"
	"desktop_lab/internal/models"

	"github.com/google/uuid"
	"github.com/jmoiron/sqlx"
	"go.uber.org/zap"
)

type DimensionRepo struct {
	db  *sqlx.DB
	log *zap.Logger
}

func NewDimensionRepo(db *sqlx.DB, log *zap.Logger) *DimensionRepo {
	return &DimensionRepo{db: db, log: log}
}

func (r *DimensionRepo) GetContextDimensionsByMaterialID(ctx context.Context, materialID string) ([]models.ContextDimension, error) {
	log := logQuery(ctx, r.log, "SELECT", "materials", zap.String("material_id", materialID))
	log.Debug("fetching context dimensions for material")

	query := `
		SELECT cd.id, cd.key_name, cd.label, cd.data_type, cd.possible_values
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

		err := rows.Scan(&d.ID, &d.KeyName, &d.Label, &d.DataType, &possibleValuesRaw)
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

func (r *DimensionRepo) AddContextDimensionToMaterial(ctx context.Context, materialID, dimensionID string, isRequired bool) error {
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

func (r *DimensionRepo) DeleteContextDimensionFromMaterial(ctx context.Context, materialID, dimensionID string) error {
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

// GetAvailableDimensions возвращает все доступные измерения из глобального справочника
func (r *DimensionRepo) GetAvailableDimensions(ctx context.Context) ([]models.ContextDimension, error) {
	const query = `SELECT id, key_name, label, data_type, possible_values FROM context_dimensions ORDER BY label`

	rows, err := r.db.QueryContext(ctx, query)
	if err != nil {
		contextkeys.LoggerWith(ctx, r.log, zap.Error(err))
		return nil, err
	}
	defer rows.Close()

	var dims []models.ContextDimension
	for rows.Next() {
		var d models.ContextDimension
		var possibleValuesRaw sql.NullString
		if err := rows.Scan(&d.ID, &d.KeyName, &d.Label, &d.DataType, &possibleValuesRaw); err != nil {
			return nil, err
		}

		if possibleValuesRaw.Valid && possibleValuesRaw.String != "" && possibleValuesRaw.String != "null" {
			if err := json.Unmarshal([]byte(possibleValuesRaw.String), &d.PossibleValues); err != nil {
				d.PossibleValues = []string{}
			}
		} else {
			d.PossibleValues = []string{}
		}
		dims = append(dims, d)
	}

	return dims, rows.Err()
}

// GetDimensionByID получает измерение по ID
func (r *DimensionRepo) GetDimensionByID(ctx context.Context, id string) (models.ContextDimension, error) {
	const query = `SELECT id, key_name, label, data_type, possible_values FROM context_dimensions WHERE id = ?`

	var d models.ContextDimension
	var possibleValuesRaw sql.NullString

	err := r.db.QueryRowContext(ctx, query, id).Scan(&d.ID, &d.KeyName, &d.Label, &d.DataType, &possibleValuesRaw)
	if err == sql.ErrNoRows {
		return models.ContextDimension{}, nil
	}
	if err != nil {
		return models.ContextDimension{}, err
	}

	if possibleValuesRaw.Valid && possibleValuesRaw.String != "" && possibleValuesRaw.String != "null" {
		if err := json.Unmarshal([]byte(possibleValuesRaw.String), &d.PossibleValues); err != nil {
			d.PossibleValues = []string{}
		}
	} else {
		d.PossibleValues = []string{}
	}

	return d, nil
}

// AddDimension добавляет новое измерение в глобальный справочник
func (r *DimensionRepo) AddDimension(ctx context.Context, dim models.ContextDimension) error {
	id := uuid.New().String()
	valuesJSON := "null"
	if len(dim.PossibleValues) > 0 {
		b, err := json.Marshal(dim.PossibleValues)
		if err != nil {
			return fmt.Errorf("failed to marshal possible_values: %w", err)
		}
		valuesJSON = string(b)
	}

	_, err := r.db.ExecContext(
		ctx,
		`INSERT INTO context_dimensions (id, key_name, label, data_type, possible_values) VALUES (?, ?, ?, ?, ?)`,
		id, dim.KeyName, dim.Label, dim.DataType, valuesJSON,
	)
	return err
}

// UpdatePossibleValues обновляет список возможных значений для существующего измерения
func (r *DimensionRepo) UpdatePossibleValues(ctx context.Context, id string, values []string) error {
	valuesJSON := "null"
	if len(values) > 0 {
		b, err := json.Marshal(values)
		if err != nil {
			return fmt.Errorf("failed to marshal possible_values: %w", err)
		}
		valuesJSON = string(b)
	}

	res, err := r.db.ExecContext(
		ctx,
		`UPDATE context_dimensions SET possible_values = ? WHERE id = ?`,
		valuesJSON, id,
	)
	if err != nil {
		return err
	}

	rowsAffected, err := res.RowsAffected()
	if err != nil {
		return err
	}
	if rowsAffected == 0 {
		return fmt.Errorf("dimension with id %s not found", id)
	}
	return nil
}

// DeletePossibleValues очищает список возможных значений
func (r *DimensionRepo) DeletePossibleValues(ctx context.Context, id string) error {
	_, err := r.db.ExecContext(ctx, `UPDATE context_dimensions SET possible_values = '[]' WHERE id = ?`, id)
	return err
}

func (r *DimensionRepo) DeleteDimension(ctx context.Context, id string) error {
	_, err := r.db.ExecContext(ctx, `DELETE FROM context_dimensions WHERE id = ?`, id)
	return err
}

func (r *DimensionRepo) GetDimensionByKey(ctx context.Context, key string) (models.ContextDimension, error) {
	var dim models.ContextDimension
	var possibleValuesRaw sql.NullString

	const query = `SELECT id, key_name, label, data_type, possible_values FROM context_dimensions WHERE key_name = ?`
	err := r.db.QueryRowContext(ctx, query, key).Scan(
		&dim.ID, &dim.KeyName, &dim.Label, &dim.DataType, &possibleValuesRaw,
	)
	if err == sql.ErrNoRows {
		return models.ContextDimension{}, nil
	}
	if err != nil {
		return models.ContextDimension{}, err
	}

	if possibleValuesRaw.Valid && possibleValuesRaw.String != "" && possibleValuesRaw.String != "null" {
		if err := json.Unmarshal([]byte(possibleValuesRaw.String), &dim.PossibleValues); err != nil {
			dim.PossibleValues = []string{}
		}
	} else {
		dim.PossibleValues = []string{}
	}
	return dim, nil
}

func (r *DimensionRepo) GetStandardDimensions(ctx context.Context, standardID string) ([]models.ContextDimension, error) {
	log := logQuery(ctx, r.log, "SELECT (JOIN)", "context_dimensions + standard_context_dims",
		zap.String("standard_id", standardID))
	log.Debug("fetching dimensions for standard")

	query := `
		SELECT cd.id, cd.key_name, cd.label, cd.data_type, cd.possible_values, cd.description
		FROM context_dimensions cd
		JOIN standard_context_dims scd ON cd.id = scd.dimension_id
		WHERE scd.standard_id = ? 
		ORDER BY cd.label
	`

	rows, err := r.db.QueryContext(ctx, query, standardID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var dimensions []models.ContextDimension

	for rows.Next() {
		var dim models.ContextDimension
		var possibleValuesRaw, description sql.NullString

		err := rows.Scan(
			&dim.ID, &dim.KeyName, &dim.Label, &dim.DataType, &possibleValuesRaw, &description,
		)
		if err != nil {
			return nil, err
		}

		if possibleValuesRaw.Valid && possibleValuesRaw.String != "" && possibleValuesRaw.String != "null" {
			if err := json.Unmarshal([]byte(possibleValuesRaw.String), &dim.PossibleValues); err != nil {
				r.log.Warn("failed to parse possible_values",
					zap.String("dimension", dim.KeyName), zap.Error(err))
				dim.PossibleValues = []string{}
			}
		} else {
			dim.PossibleValues = []string{}
		}

		dimensions = append(dimensions, dim)
	}

	if err := rows.Err(); err != nil {
		log.Error("rows iteration error", zap.Error(err))
		return nil, err
	}

	log.Debug("dimensions retrieved successfully",
		zap.Int("count", len(dimensions)))
	return dimensions, rows.Err()
}
