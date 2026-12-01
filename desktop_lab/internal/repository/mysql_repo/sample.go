package mysql_repo

import (
	"context"
	"database/sql"
	"desktop_lab/internal/models"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/jmoiron/sqlx"
	"go.uber.org/zap"
)

type SampleRepo struct {
	db  *sqlx.DB
	log *zap.Logger
}

func NewSampleRepo(db *sqlx.DB, log *zap.Logger) *SampleRepo {
	return &SampleRepo{db: db, log: log}
}

// sampleColumns — единый список колонок для SELECT, чтобы не рассинхронизировать порядок.
const sampleColumns = `id, group_id, material_id, sample_number, collection_place, collection_date,
	context_params, note, photo_url, length_mm, width_mm, height_mm, shape,
	weight_grams, color, batch_number, manufacturer,
	mix_type, recipe_number, object_name, standard_code,
	created_at, updated_at`

func (r *SampleRepo) Create(ctx context.Context, s models.Sample) error {
	log := logQuery(ctx, r.log, "INSERT", "samples",
		zap.String("sample_id", s.ID),
		zap.String("sample_number", s.SampleNumber),
		zap.String("group_id", s.GroupID),
		zap.String("material_id", s.MaterialID),
		zap.String("collection_place", s.CollectionPlace),
		zap.String("mix_type", s.MixType),
		zap.String("recipe_number", s.RecipeNumber),
		zap.Int("context_params_count", len(s.ContextParams)),
	)
	log.Debug("creating new sample")

	jsonData, err := s.ToJSON()
	if err != nil {
		log.Error("failed to marshal context params", zap.Error(err))
		return fmt.Errorf("failed to marshal context params: %w", err)
	}

	collDateStr := s.CollectionDate.Format(timeLayout)
	nowUTC := time.Now().UTC()
	nowStr := nowUTC.Format(timeLayout)

	_, err = r.db.ExecContext(ctx,
		`INSERT INTO samples (id, group_id, material_id, sample_number, collection_place, collection_date,
		                      context_params, note, photo_url, length_mm, width_mm, height_mm, shape,
		                      weight_grams, color, batch_number, manufacturer,
		                      mix_type, recipe_number, object_name, standard_code,
		                      created_at, updated_at)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		s.ID, s.GroupID, s.MaterialID, s.SampleNumber, s.CollectionPlace, collDateStr,
		jsonData, s.Note,
		nullString(s.PhotoURL),
		nullFloat64(s.LengthMM),
		nullFloat64(s.WidthMM),
		nullFloat64(s.HeightMM),
		nullString(s.Shape),
		nullFloat64(s.WeightGrams),
		nullString(s.Color),
		nullString(s.BatchNumber),
		nullString(s.Manufacturer),
		nullString(s.MixType),
		nullString(s.RecipeNumber),
		nullString(s.ObjectName),
		nullString(s.StandardCode),
		nowStr,
		nowStr,
	)
	if err != nil {
		return fmt.Errorf("failed to create sample: %w", err)
	}

	r.log.Info("Sample created", zap.String("id", s.ID), zap.String("sample_number", s.SampleNumber))
	return nil
}

func (r *SampleRepo) GetByID(ctx context.Context, id string) (models.Sample, error) {
	log := logQuery(ctx, r.log, "SELECT", "samples",
		zap.String("sample_id", id))
	log.Debug("fetching sample by ID")
	s := models.Sample{}
	var collDateStr, rawJSON, createdAt, updatedAt string
	var photoURL, shape, color, batchNum, manufacturer sql.NullString
	var lengthMM, widthMM, heightMM, weightGrams sql.NullFloat64
	var mixType, recipeNumber, objectName, standardCode sql.NullString

	err := r.db.QueryRowContext(ctx,
		`SELECT `+sampleColumns+` FROM samples WHERE id = ?`,
		id,
	).Scan(&s.ID, &s.GroupID, &s.MaterialID, &s.SampleNumber, &s.CollectionPlace, &collDateStr,
		&rawJSON, &s.Note, &photoURL, &lengthMM, &widthMM, &heightMM, &shape,
		&weightGrams, &color, &batchNum, &manufacturer,
		&mixType, &recipeNumber, &objectName, &standardCode,
		&createdAt, &updatedAt)

	if err == sql.ErrNoRows {
		log.Debug("sample not found")
		return models.Sample{}, nil
	}
	if err != nil {
		return models.Sample{}, err
	}

	s.CreatedAt, err = parseTime(createdAt)
	if err != nil {
		r.log.Warn("failed parse created at date", zap.Error(err), zap.String("val", createdAt))
		s.CreatedAt = time.Now()
	}

	if updatedAt != "" {
		s.UpdatedAt, err = parseTime(updatedAt)
		if err != nil {
			r.log.Warn("failed parse updated at date", zap.Error(err), zap.String("val", updatedAt))
		}
	}

	s.CollectionDate, err = parseTime(collDateStr)
	if err != nil {
		r.log.Warn("failed parse collection date", zap.Error(err), zap.String("val", collDateStr))
		s.CollectionDate = time.Now()
	}

	if photoURL.Valid {
		s.PhotoURL = photoURL.String
	}
	if lengthMM.Valid {
		s.LengthMM = &lengthMM.Float64
	}
	if widthMM.Valid {
		s.WidthMM = &widthMM.Float64
	}
	if heightMM.Valid {
		s.HeightMM = &heightMM.Float64
	}
	if shape.Valid {
		s.Shape = shape.String
	}
	if weightGrams.Valid {
		s.WeightGrams = &weightGrams.Float64
	}
	if color.Valid {
		s.Color = color.String
	}
	if batchNum.Valid {
		s.BatchNumber = batchNum.String
	}
	if manufacturer.Valid {
		s.Manufacturer = manufacturer.String
	}
	if mixType.Valid {
		s.MixType = mixType.String
	}
	if recipeNumber.Valid {
		s.RecipeNumber = recipeNumber.String
	}
	if objectName.Valid {
		s.ObjectName = objectName.String
	}
	if standardCode.Valid {
		s.StandardCode = standardCode.String
	}

	if err := s.FromJSON(rawJSON); err != nil {
		r.log.Warn("Failed to unmarshal sample context", zap.Error(err), zap.String("id", id))
		s.ContextParams = make(map[string]string)
	}
	log.Debug("sample retrieved successfully",
		zap.String("sample_number", s.SampleNumber),
		zap.String("material_id", s.MaterialID),
		zap.Int("context_params_count", len(s.ContextParams)))
	return s, nil
}

func (r *SampleRepo) GetByGroupID(ctx context.Context, groupID string) ([]models.Sample, error) {
	log := logQuery(ctx, r.log, "SELECT", "samples",
		zap.String("group_id", groupID))
	log.Debug("fetching samples for group")

	rows, err := r.db.QueryContext(ctx,
		`SELECT `+sampleColumns+` FROM samples WHERE group_id = ?`,
		groupID,
	)
	if err != nil {
		return nil, fmt.Errorf("failed to get samples by group id: %w", err)
	}
	defer rows.Close()

	var samples []models.Sample
	for rows.Next() {
		s := models.Sample{
			ContextParams: make(map[string]string),
		}
		var collDateStr, rawJSON, createdAt, updatedAt string
		var photoURL, shape, color, batchNum, manufacturer sql.NullString
		var lengthMM, widthMM, heightMM, weightGrams sql.NullFloat64
		var mixType, recipeNumber, objectName, standardCode sql.NullString

		err := rows.Scan(
			&s.ID, &s.GroupID, &s.MaterialID, &s.SampleNumber, &s.CollectionPlace, &collDateStr,
			&rawJSON, &s.Note, &photoURL, &lengthMM, &widthMM, &heightMM, &shape,
			&weightGrams, &color, &batchNum, &manufacturer,
			&mixType, &recipeNumber, &objectName, &standardCode,
			&createdAt, &updatedAt,
		)
		if err != nil {
			return nil, fmt.Errorf("failed to scan sample: %w", err)
		}

		s.CreatedAt, err = parseTime(createdAt)
		if err != nil {
			r.log.Warn("failed parse created at date", zap.Error(err))
			s.CreatedAt = time.Now()
		}

		if updatedAt != "" {
			s.UpdatedAt, err = parseTime(updatedAt)
			if err != nil {
				r.log.Warn("failed parse updated at date", zap.Error(err))
			}
		}

		s.CollectionDate, err = parseTime(collDateStr)
		if err != nil {
			r.log.Warn("failed parse collection date", zap.Error(err))
			s.CollectionDate = time.Now()
		}

		if photoURL.Valid {
			s.PhotoURL = photoURL.String
		}
		if lengthMM.Valid {
			s.LengthMM = &lengthMM.Float64
		}
		if widthMM.Valid {
			s.WidthMM = &widthMM.Float64
		}
		if heightMM.Valid {
			s.HeightMM = &heightMM.Float64
		}
		if shape.Valid {
			s.Shape = shape.String
		}
		if weightGrams.Valid {
			s.WeightGrams = &weightGrams.Float64
		}
		if color.Valid {
			s.Color = color.String
		}
		if batchNum.Valid {
			s.BatchNumber = batchNum.String
		}
		if manufacturer.Valid {
			s.Manufacturer = manufacturer.String
		}
		if mixType.Valid {
			s.MixType = mixType.String
		}
		if recipeNumber.Valid {
			s.RecipeNumber = recipeNumber.String
		}
		if objectName.Valid {
			s.ObjectName = objectName.String
		}
		if standardCode.Valid {
			s.StandardCode = standardCode.String
		}

		if err := s.FromJSON(rawJSON); err != nil {
			r.log.Warn("Failed to unmarshal sample context",
				zap.Error(err),
				zap.String("sample_id", s.ID))
			s.ContextParams = make(map[string]string)
		}

		samples = append(samples, s)
	}

	if err := rows.Err(); err != nil {
		log.Error("rows iteration error", zap.Error(err))
		return nil, fmt.Errorf("error iterating samples: %w", err)
	}

	log.Debug("samples retrieved successfully",
		zap.String("group_id", groupID))
	if samples == nil {
		return []models.Sample{}, nil
	}

	return samples, nil
}

// Update обновляет данные образца в базе данных
func (r *SampleRepo) Update(ctx context.Context, s models.Sample) error {
	log := logQuery(ctx, r.log, "UPDATE", "samples",
		zap.String("sample_id", s.ID),
		zap.String("sample_number", s.SampleNumber),
	)
	log.Debug("updating sample")

	jsonData, err := s.ToJSON()
	if err != nil {
		log.Error("failed to marshal context params", zap.Error(err))
		return fmt.Errorf("failed to marshal context params: %w", err)
	}

	nowUTC := time.Now().UTC()
	nowStr := nowUTC.Format(timeLayout)

	result, err := r.db.ExecContext(ctx,
		`UPDATE samples SET
		    sample_number = ?,
		    material_id = ?,
		    collection_place = ?,
		    collection_date = ?,
		    context_params = ?,
		    note = ?,
		    photo_url = ?,
		    length_mm = ?,
		    width_mm = ?,
		    height_mm = ?,
		    shape = ?,
		    weight_grams = ?,
		    color = ?,
		    batch_number = ?,
		    manufacturer = ?,
		    mix_type = ?,
		    recipe_number = ?,
		    object_name = ?,
		    standard_code = ?,
		    updated_at = ?
		 WHERE id = ?`,
		s.SampleNumber,
		s.MaterialID,
		s.CollectionPlace,
		s.CollectionDate.Format(timeLayout),
		jsonData,
		s.Note,
		nullString(s.PhotoURL),
		nullFloat64(s.LengthMM),
		nullFloat64(s.WidthMM),
		nullFloat64(s.HeightMM),
		nullString(s.Shape),
		nullFloat64(s.WeightGrams),
		nullString(s.Color),
		nullString(s.BatchNumber),
		nullString(s.Manufacturer),
		nullString(s.MixType),
		nullString(s.RecipeNumber),
		nullString(s.ObjectName),
		nullString(s.StandardCode),
		nowStr,
		s.ID,
	)
	if err != nil {
		log.Error("failed to update sample", zap.Error(err))
		return fmt.Errorf("failed to update sample: %w", err)
	}

	rowsAffected, err := result.RowsAffected()
	if err != nil {
		log.Warn("failed to get rows affected", zap.Error(err))
	} else if rowsAffected == 0 {
		log.Warn("no sample found to update", zap.String("id", s.ID))
		return fmt.Errorf("sample not found")
	}

	log.Info("sample updated successfully",
		zap.String("id", s.ID),
		zap.Int64("rows_affected", rowsAffected))
	return nil
}

// Delete удаляет образец по ID
func (r *SampleRepo) Delete(ctx context.Context, id string) error {
	log := logQuery(ctx, r.log, "DELETE", "samples",
		zap.String("sample_id", id))
	log.Debug("deleting sample")

	result, err := r.db.ExecContext(ctx,
		`DELETE FROM samples WHERE id = ?`,
		id,
	)
	if err != nil {
		log.Error("failed to delete sample", zap.Error(err))
		return fmt.Errorf("failed to delete sample: %w", err)
	}

	rowsAffected, err := result.RowsAffected()
	if err != nil {
		log.Warn("failed to get rows affected", zap.Error(err))
	} else if rowsAffected == 0 {
		log.Warn("no sample found to delete", zap.String("id", id))
		return fmt.Errorf("sample not found")
	}

	log.Info("sample deleted successfully",
		zap.String("id", id),
		zap.Int64("rows_affected", rowsAffected))
	return nil
}

// ============================================================================
// Гранулометрический (зерновой) состав
// ============================================================================

// GetSieveAnalyses — загружает все строки ситового анализа для пробы.
func (r *SampleRepo) GetSieveAnalyses(ctx context.Context, sampleID string) ([]models.SieveAnalysis, error) {
	log := logQuery(ctx, r.log, "SELECT", "sieve_analyses",
		zap.String("sample_id", sampleID))
	log.Debug("fetching sieve analyses for sample")

	rows, err := r.db.QueryContext(ctx,
		`SELECT id, sample_id, sieve_size_mm, passing_pct, retained_pct, sort_order, created_at
		 FROM sieve_analyses WHERE sample_id = ? ORDER BY sort_order ASC, sieve_size_mm DESC`,
		sampleID,
	)
	if err != nil {
		return nil, fmt.Errorf("failed to query sieve analyses: %w", err)
	}
	defer rows.Close()

	out := make([]models.SieveAnalysis, 0)
	for rows.Next() {
		var sa models.SieveAnalysis
		var retained sql.NullFloat64
		var createdAt string

		if err := rows.Scan(&sa.ID, &sa.SampleID, &sa.SieveSizeMM, &sa.PassingPct, &retained, &sa.SortOrder, &createdAt); err != nil {
			return nil, fmt.Errorf("failed to scan sieve analysis: %w", err)
		}
		if retained.Valid {
			sa.RetainedPct = &retained.Float64
		}
		sa.CreatedAt, _ = parseTime(createdAt)
		out = append(out, sa)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("rows iteration error: %w", err)
	}
	return out, nil
}

// ReplaceSieveAnalyses — атомарно заменяет все строки ситового анализа для пробы.
// Стратегия: DELETE + INSERT в одной транзакции.
func (r *SampleRepo) ReplaceSieveAnalyses(ctx context.Context, sampleID string, items []models.SieveAnalysis) error {
	log := logQuery(ctx, r.log, "REPLACE (TX)", "sieve_analyses",
		zap.String("sample_id", sampleID),
		zap.Int("count", len(items)))
	log.Debug("replacing sieve analyses")

	tx, err := r.db.BeginTx(ctx, nil)
	if err != nil {
		return fmt.Errorf("failed to begin transaction: %w", err)
	}
	defer func() {
		if err != nil {
			if rbErr := tx.Rollback(); rbErr != nil {
				log.Error("transaction rollback failed", zap.Error(rbErr))
			}
		}
	}()

	if _, err = tx.ExecContext(ctx, `DELETE FROM sieve_analyses WHERE sample_id = ?`, sampleID); err != nil {
		return fmt.Errorf("failed to delete existing sieve analyses: %w", err)
	}

	if len(items) > 0 {
		nowStr := time.Now().UTC().Format(timeLayout)
		stmt, prepErr := tx.PrepareContext(ctx,
			`INSERT INTO sieve_analyses (id, sample_id, sieve_size_mm, passing_pct, retained_pct, sort_order, created_at)
			 VALUES (?, ?, ?, ?, ?, ?, ?)`)
		if prepErr != nil {
			return fmt.Errorf("failed to prepare sieve insert: %w", prepErr)
		}
		defer stmt.Close()

		for i, sa := range items {
			id := sa.ID
			if id == "" {
				id = uuid.New().String()
			}
			var retained interface{} = nil
			if sa.RetainedPct != nil {
				retained = *sa.RetainedPct
			}
			if _, execErr := stmt.ExecContext(ctx, id, sampleID, sa.SieveSizeMM, sa.PassingPct, retained, i, nowStr); execErr != nil {
				return fmt.Errorf("failed to insert sieve analysis for size %.3f: %w", sa.SieveSizeMM, execErr)
			}
		}
	}

	if err = tx.Commit(); err != nil {
		log.Error("transaction commit failed", zap.Error(err))
		return fmt.Errorf("failed to commit sieve replace: %w", err)
	}
	log.Info("sieve analyses replaced successfully", zap.Int("count", len(items)))
	return nil
}

// ============================================================================
// Состав смеси (рецепт)
// ============================================================================

// GetMixComponents — загружает все компоненты рецепта для пробы.
func (r *SampleRepo) GetMixComponents(ctx context.Context, sampleID string) ([]models.MixComponent, error) {
	log := logQuery(ctx, r.log, "SELECT", "mix_components",
		zap.String("sample_id", sampleID))
	log.Debug("fetching mix components for sample")

	rows, err := r.db.QueryContext(ctx,
		`SELECT id, sample_id, material_id, material_name, content_pct, content_pct_100,
		        dosage_per_1000g, is_additive, additive_type, additive_name,
		        additive_pct_in_binder, sort_order, created_at
		 FROM mix_components WHERE sample_id = ? ORDER BY sort_order ASC`,
		sampleID,
	)
	if err != nil {
		return nil, fmt.Errorf("failed to query mix components: %w", err)
	}
	defer rows.Close()

	out := make([]models.MixComponent, 0)
	for rows.Next() {
		var mc models.MixComponent
		var materialID, additiveType, additiveName sql.NullString
		var contentPct, contentPct100, dosage, additivePct sql.NullFloat64
		var isAdditive int
		var createdAt string

		if err := rows.Scan(
			&mc.ID, &mc.SampleID, &materialID, &mc.MaterialName,
			&contentPct, &contentPct100, &dosage,
			&isAdditive, &additiveType, &additiveName, &additivePct,
			&mc.SortOrder, &createdAt,
		); err != nil {
			return nil, fmt.Errorf("failed to scan mix component: %w", err)
		}
		if materialID.Valid {
			mc.MaterialID = &materialID.String
		}
		if contentPct.Valid {
			mc.ContentPct = &contentPct.Float64
		}
		if contentPct100.Valid {
			mc.ContentPct100 = &contentPct100.Float64
		}
		if dosage.Valid {
			mc.DosagePer1000g = &dosage.Float64
		}
		mc.IsAdditive = isAdditive == 1
		if additiveType.Valid {
			mc.AdditiveType = additiveType.String
		}
		if additiveName.Valid {
			mc.AdditiveName = additiveName.String
		}
		if additivePct.Valid {
			mc.AdditivePctInBinder = &additivePct.Float64
		}
		mc.CreatedAt, _ = parseTime(createdAt)
		out = append(out, mc)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("rows iteration error: %w", err)
	}
	return out, nil
}

// ReplaceMixComponents — атомарно заменяет все компоненты рецепта для пробы.
// Стратегия: DELETE + INSERT в одной транзакции.
func (r *SampleRepo) ReplaceMixComponents(ctx context.Context, sampleID string, items []models.MixComponent) error {
	log := logQuery(ctx, r.log, "REPLACE (TX)", "mix_components",
		zap.String("sample_id", sampleID),
		zap.Int("count", len(items)))
	log.Debug("replacing mix components")

	tx, err := r.db.BeginTx(ctx, nil)
	if err != nil {
		return fmt.Errorf("failed to begin transaction: %w", err)
	}
	defer func() {
		if err != nil {
			if rbErr := tx.Rollback(); rbErr != nil {
				log.Error("transaction rollback failed", zap.Error(rbErr))
			}
		}
	}()

	if _, err = tx.ExecContext(ctx, `DELETE FROM mix_components WHERE sample_id = ?`, sampleID); err != nil {
		return fmt.Errorf("failed to delete existing mix components: %w", err)
	}

	if len(items) > 0 {
		nowStr := time.Now().UTC().Format(timeLayout)
		stmt, prepErr := tx.PrepareContext(ctx,
			`INSERT INTO mix_components
			   (id, sample_id, material_id, material_name, content_pct, content_pct_100,
			    dosage_per_1000g, is_additive, additive_type, additive_name,
			    additive_pct_in_binder, sort_order, created_at)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
		if prepErr != nil {
			return fmt.Errorf("failed to prepare mix insert: %w", prepErr)
		}
		defer stmt.Close()

		for i, mc := range items {
			id := mc.ID
			if id == "" {
				id = uuid.New().String()
			}
			var materialID interface{} = nil
			if mc.MaterialID != nil && *mc.MaterialID != "" {
				materialID = *mc.MaterialID
			}
			var contentPct, contentPct100, dosage, additivePct interface{} = nil, nil, nil, nil
			if mc.ContentPct != nil {
				contentPct = *mc.ContentPct
			}
			if mc.ContentPct100 != nil {
				contentPct100 = *mc.ContentPct100
			}
			if mc.DosagePer1000g != nil {
				dosage = *mc.DosagePer1000g
			}
			if mc.AdditivePctInBinder != nil {
				additivePct = *mc.AdditivePctInBinder
			}
			isAdditive := 0
			if mc.IsAdditive {
				isAdditive = 1
			}

			if _, execErr := stmt.ExecContext(ctx,
				id, sampleID, materialID, mc.MaterialName,
				contentPct, contentPct100, dosage, isAdditive,
				nullString(mc.AdditiveType), nullString(mc.AdditiveName), additivePct,
				i, nowStr,
			); execErr != nil {
				return fmt.Errorf("failed to insert mix component %q: %w", mc.MaterialName, execErr)
			}
		}
	}

	if err = tx.Commit(); err != nil {
		log.Error("transaction commit failed", zap.Error(err))
		return fmt.Errorf("failed to commit mix replace: %w", err)
	}
	log.Info("mix components replaced successfully", zap.Int("count", len(items)))
	return nil
}

// ============================================================================
// Расширенная загрузка пробы (SampleFull)
// ============================================================================

// GetFull — загружает пробу вместе с ситовым анализом и составом смеси.
func (r *SampleRepo) GetFull(ctx context.Context, id string) (models.SampleFull, error) {
	s, err := r.GetByID(ctx, id)
	if err != nil {
		return models.SampleFull{}, err
	}
	if s.ID == "" {
		return models.SampleFull{}, nil
	}

	sieve, err := r.GetSieveAnalyses(ctx, id)
	if err != nil {
		return models.SampleFull{}, err
	}
	mix, err := r.GetMixComponents(ctx, id)
	if err != nil {
		return models.SampleFull{}, err
	}

	return models.SampleFull{
		Sample:        s,
		SieveAnalyses: sieve,
		MixComponents: mix,
	}, nil
}
