package mysql_repo

import (
	"context"
	"database/sql"
	"fmt"
	"strings"
	"time"

	"desktop_lab/internal/models"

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

// sampleColumns — единый список колонок для SELECT.
const sampleColumns = `id, group_id, material_id, sample_number, collection_place, collection_date,
	context_params, note, photo_url, length_mm, width_mm, height_mm, shape,
	weight_grams, color, batch_number, manufacturer,
	mix_type, recipe_number, object_name, standard_code,
	created_at, updated_at`

func (r *SampleRepo) GetList(ctx context.Context, filter models.SampleListFilter) ([]models.Sample, int64, error) {
	if filter.Limit <= 0 || filter.Limit > 1000 {
		filter.Limit = 50
	}
	if filter.Offset < 0 {
		filter.Offset = 0
	}

	var fields []string
	var args []interface{}
	if filter.GroupID != nil && *filter.GroupID != "" {
		fields = append(fields, "group_id = ?")
		args = append(args, *filter.GroupID)
	}
	if filter.MaterialID != nil && *filter.MaterialID != "" {
		fields = append(fields, "material_id = ?")
		args = append(args, *filter.MaterialID)
	}
	where := ""
	if len(fields) > 0 {
		where = " WHERE " + strings.Join(fields, " AND ")
	}

	var total int64
	if err := r.db.QueryRowContext(ctx, "SELECT COUNT(*) FROM samples"+where, args...).Scan(&total); err != nil {
		return nil, 0, err
	}
	if total == 0 {
		return []models.Sample{}, 0, nil
	}

	selArgs := append([]interface{}{}, args...)
	selArgs = append(selArgs, filter.Limit, filter.Offset)
	rows, err := r.db.QueryContext(ctx,
		`SELECT `+sampleColumns+` FROM samples`+where+` ORDER BY created_at DESC LIMIT ? OFFSET ?`,
		selArgs...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()

	out := make([]models.Sample, 0, filter.Limit)
	for rows.Next() {
		s := models.Sample{ContextParams: map[string]string{}}
		var collDateStr, rawJSON, createdAt, updatedAt string
		var photoURL, shape, color, batchNum, manufacturer sql.NullString
		var lengthMM, widthMM, heightMM, weightGrams sql.NullFloat64
		var mixType, recipeNumber, objectName, standardCode sql.NullString

		if err := rows.Scan(
			&s.ID, &s.GroupID, &s.MaterialID, &s.SampleNumber, &s.CollectionPlace, &collDateStr,
			&rawJSON, &s.Note, &photoURL, &lengthMM, &widthMM, &heightMM, &shape,
			&weightGrams, &color, &batchNum, &manufacturer,
			&mixType, &recipeNumber, &objectName, &standardCode,
			&createdAt, &updatedAt,
		); err != nil {
			return nil, 0, fmt.Errorf("failed to scan sample: %w", err)
		}
		s.CreatedAt, _ = parseTime(createdAt)
		if updatedAt != "" {
			s.UpdatedAt, _ = parseTime(updatedAt)
		}
		s.CollectionDate, _ = parseTime(collDateStr)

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

		if err := s.FromJSON(rawJSON); err != nil || s.ContextParams == nil {
			s.ContextParams = map[string]string{}
		}

		out = append(out, s)
	}
	if rows.Err() != nil {
		return nil, 0, rows.Err()
	}
	return out, total, nil
}

// CreateWithChildren — атомарно создаёт пробу + ситовой анализ + состав смеси.
func (r *SampleRepo) Create(ctx context.Context, full models.SampleFull) error {
	log := logQuery(
		ctx, r.log, "SampleRepo", "INSERT (TX)", "samples + sieve_analyses + mix_components",
		zap.String("sample_id", full.Sample.ID),
		zap.Int("sieve_count", len(full.SieveAnalyses)),
		zap.Int("mix_count", len(full.MixComponents)),
	)
	log.Debug("creating sample with children")

	jsonData, err := full.Sample.ToJSON()
	if err != nil {
		return fmt.Errorf("failed to marshal context params: %w", err)
	}

	nowUTC := time.Now().UTC()
	nowStr := nowUTC.Format(timeLayout)
	collDateStr := full.Sample.CollectionDate.Format(timeLayout)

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

	_, err = tx.ExecContext(
		ctx,
		`INSERT INTO samples (id, group_id, material_id, sample_number, collection_place, collection_date,
		                      context_params, note, photo_url, length_mm, width_mm, height_mm, shape,
		                      weight_grams, color, batch_number, manufacturer,
		                      mix_type, recipe_number, object_name, standard_code,
		                      created_at, updated_at)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		full.Sample.ID, full.Sample.GroupID, full.Sample.MaterialID, full.Sample.SampleNumber,
		full.Sample.CollectionPlace, collDateStr, jsonData, full.Sample.Note,
		nullString(full.Sample.PhotoURL),
		nullFloat64(full.Sample.LengthMM),
		nullFloat64(full.Sample.WidthMM),
		nullFloat64(full.Sample.HeightMM),
		nullString(full.Sample.Shape),
		nullFloat64(full.Sample.WeightGrams),
		nullString(full.Sample.Color),
		nullString(full.Sample.BatchNumber),
		nullString(full.Sample.Manufacturer),
		nullString(full.Sample.MixType),
		nullString(full.Sample.RecipeNumber),
		nullString(full.Sample.ObjectName),
		nullString(full.Sample.StandardCode),
		nowStr,
		nowStr,
	)
	if err != nil {
		return fmt.Errorf("failed to insert sample: %w", err)
	}

	if err = r.replaceSieveAnalyses(ctx, full.Sample.ID, full.SieveAnalyses, tx); err != nil {
		return fmt.Errorf("failed to insert sieve analyses: %w", err)
	}
	if err = r.replaceMixComponents(ctx, full.Sample.ID, full.MixComponents, tx); err != nil {
		return fmt.Errorf("failed to insert mix components: %w", err)
	}

	if err = tx.Commit(); err != nil {
		return fmt.Errorf("failed to commit transaction: %w", err)
	}

	log.Info("sample with children created successfully")
	return nil
}

// ============================================================================
// READ
// ============================================================================

func (r *SampleRepo) GetByID(ctx context.Context, id string) (models.Sample, error) {
	log := logQuery(ctx, r.log, "SampleRepo", "SELECT", "samples", zap.String("sample_id", id))
	log.Debug("fetching sample by ID")

	s := models.Sample{}
	var collDateStr, rawJSON, createdAt, updatedAt string
	var photoURL, shape, color, batchNum, manufacturer sql.NullString
	var lengthMM, widthMM, heightMM, weightGrams sql.NullFloat64
	var mixType, recipeNumber, objectName, standardCode sql.NullString

	err := r.db.QueryRowContext(
		ctx,
		`SELECT `+sampleColumns+` FROM samples WHERE id = ?`, id,
	).Scan(&s.ID, &s.GroupID, &s.MaterialID, &s.SampleNumber, &s.CollectionPlace, &collDateStr,
		&rawJSON, &s.Note, &photoURL, &lengthMM, &widthMM, &heightMM, &shape,
		&weightGrams, &color, &batchNum, &manufacturer,
		&mixType, &recipeNumber, &objectName, &standardCode,
		&createdAt, &updatedAt)

	if err == sql.ErrNoRows {
		return models.Sample{}, models.ErrNotFound
	}
	if err != nil {
		return models.Sample{}, err
	}

	s.CreatedAt, _ = parseTime(createdAt)
	if updatedAt != "" {
		s.UpdatedAt, _ = parseTime(updatedAt)
	}
	s.CollectionDate, err = parseTime(collDateStr)
	if err != nil {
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
		s.ContextParams = make(map[string]string)
	}
	return s, nil
}

func (r *SampleRepo) GetByGroupID(ctx context.Context, groupID string) ([]models.Sample, error) {
	log := logQuery(ctx, r.log, "SampleRepo", "SELECT", "samples", zap.String("group_id", groupID))
	log.Debug("fetching samples for group")

	rows, err := r.db.QueryContext(ctx,
		`SELECT `+sampleColumns+` FROM samples WHERE group_id = ?`, groupID)
	if err != nil {
		return nil, fmt.Errorf("failed to get samples by group id: %w", err)
	}
	defer rows.Close()

	var samples []models.Sample
	for rows.Next() {
		s := models.Sample{ContextParams: make(map[string]string)}
		var collDateStr, rawJSON, createdAt, updatedAt string
		var photoURL, shape, color, batchNum, manufacturer sql.NullString
		var lengthMM, widthMM, heightMM, weightGrams sql.NullFloat64
		var mixType, recipeNumber, objectName, standardCode sql.NullString

		if err := rows.Scan(
			&s.ID, &s.GroupID, &s.MaterialID, &s.SampleNumber, &s.CollectionPlace, &collDateStr,
			&rawJSON, &s.Note, &photoURL, &lengthMM, &widthMM, &heightMM, &shape,
			&weightGrams, &color, &batchNum, &manufacturer,
			&mixType, &recipeNumber, &objectName, &standardCode,
			&createdAt, &updatedAt,
		); err != nil {
			return nil, fmt.Errorf("failed to scan sample: %w", err)
		}

		s.CreatedAt, _ = parseTime(createdAt)
		if updatedAt != "" {
			s.UpdatedAt, _ = parseTime(updatedAt)
		}
		s.CollectionDate, err = parseTime(collDateStr)
		if err != nil {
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
			s.ContextParams = make(map[string]string)
		}

		samples = append(samples, s)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("error iterating samples: %w", err)
	}
	if samples == nil {
		return []models.Sample{}, nil
	}
	return samples, nil
}

func (r *SampleRepo) GetListByGroup(ctx context.Context, groupID string) ([]models.Sample, error) {
	log := logQuery(ctx, r.log, "SampleRepo", "SELECT", "samples", zap.String("group_id", groupID))
	log.Debug("fetching samples for group")

	rows, err := r.db.QueryContext(ctx,
		`SELECT `+sampleColumns+` FROM samples WHERE group_id = ?`, groupID)
	if err != nil {
		return nil, fmt.Errorf("failed to get samples by group id: %w", err)
	}
	defer rows.Close()

	var samples []models.Sample
	for rows.Next() {
		s := models.Sample{ContextParams: make(map[string]string)}
		var collDateStr, rawJSON, createdAt, updatedAt string
		var photoURL, shape, color, batchNum, manufacturer sql.NullString
		var lengthMM, widthMM, heightMM, weightGrams sql.NullFloat64
		var mixType, recipeNumber, objectName, standardCode sql.NullString

		if err := rows.Scan(
			&s.ID, &s.GroupID, &s.MaterialID, &s.SampleNumber, &s.CollectionPlace, &collDateStr,
			&rawJSON, &s.Note, &photoURL, &lengthMM, &widthMM, &heightMM, &shape,
			&weightGrams, &color, &batchNum, &manufacturer,
			&mixType, &recipeNumber, &objectName, &standardCode,
			&createdAt, &updatedAt,
		); err != nil {
			return nil, fmt.Errorf("failed to scan sample: %w", err)
		}

		s.CreatedAt, _ = parseTime(createdAt)
		if updatedAt != "" {
			s.UpdatedAt, _ = parseTime(updatedAt)
		}
		s.CollectionDate, err = parseTime(collDateStr)
		if err != nil {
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
			s.ContextParams = make(map[string]string)
		}

		samples = append(samples, s)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("error iterating samples: %w", err)
	}
	if samples == nil {
		return []models.Sample{}, nil
	}
	return samples, nil
}

// GetFull — проба вместе с ситовым анализом и составом смеси.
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

// ============================================================================
// UPDATE
// ============================================================================

// Update обновляет скалярные поля пробы + атомарно заменяет коллекции (если != nil).
func (r *SampleRepo) Update(ctx context.Context, full models.SampleFull) error {
	log := logQuery(
		ctx, r.log, "SampleRepo", "UPDATE (TX)", "samples + sieve_analyses + mix_components",
		zap.String("sample_id", full.Sample.ID),
		zap.Int("sieve_cnt", len(full.SieveAnalyses)),
		zap.Int("mix_cnt", len(full.MixComponents)),
	)
	log.Debug("updating sample")

	jsonData, err := full.Sample.ToJSON()
	if err != nil {
		return fmt.Errorf("failed to marshal context params: %w", err)
	}

	nowStr := time.Now().UTC().Format(timeLayout)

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

	result, err := tx.ExecContext(
		ctx,
		`UPDATE samples SET
		    group_id = ?,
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
		full.Sample.GroupID,
		full.Sample.SampleNumber,
		full.Sample.MaterialID,
		full.Sample.CollectionPlace,
		full.Sample.CollectionDate.Format(timeLayout),
		jsonData,
		full.Sample.Note,
		nullString(full.Sample.PhotoURL),
		nullFloat64(full.Sample.LengthMM),
		nullFloat64(full.Sample.WidthMM),
		nullFloat64(full.Sample.HeightMM),
		nullString(full.Sample.Shape),
		nullFloat64(full.Sample.WeightGrams),
		nullString(full.Sample.Color),
		nullString(full.Sample.BatchNumber),
		nullString(full.Sample.Manufacturer),
		nullString(full.Sample.MixType),
		nullString(full.Sample.RecipeNumber),
		nullString(full.Sample.ObjectName),
		nullString(full.Sample.StandardCode),
		nowStr,
		full.Sample.ID,
	)
	if err != nil {
		return fmt.Errorf("failed to update sample: %w", err)
	}

	rowsAffected, _ := result.RowsAffected()
	if rowsAffected == 0 {
		return fmt.Errorf("sample not found")
	}

	// Коллекции заменяются всегда (delete + insert), т.к. сюда мы попадаем
	// только когда сервис уже решил, что их надо заменить (положил в full).
	if err = r.replaceSieveAnalyses(ctx, full.Sample.ID, full.SieveAnalyses, tx); err != nil {
		return fmt.Errorf("failed to update sieve analyses: %w", err)
	}
	if err = r.replaceMixComponents(ctx, full.Sample.ID, full.MixComponents, tx); err != nil {
		return fmt.Errorf("failed to update mix components: %w", err)
	}

	if err = tx.Commit(); err != nil {
		return fmt.Errorf("failed to commit transaction: %w", err)
	}

	log.Info("sample updated successfully",
		zap.String("id", full.Sample.ID),
		zap.Int64("rows_affected", rowsAffected))
	return nil
}

// ============================================================================
// DELETE
// ============================================================================

func (r *SampleRepo) Delete(ctx context.Context, id string) error {
	log := logQuery(ctx, r.log, "SampleRepo", "DELETE", "samples", zap.String("sample_id", id))
	log.Debug("deleting sample")

	result, err := r.db.ExecContext(ctx, `DELETE FROM samples WHERE id = ?`, id)
	if err != nil {
		return fmt.Errorf("failed to delete sample: %w", err)
	}

	rowsAffected, _ := result.RowsAffected()
	if rowsAffected == 0 {
		return fmt.Errorf("sample not found")
	}

	log.Info("sample deleted successfully", zap.String("id", id))
	return nil
}

// ============================================================================
// SIEVE ANALYSES
// ============================================================================

func (r *SampleRepo) GetSieveAnalyses(ctx context.Context, sampleID string) ([]models.SieveAnalysis, error) {
	rows, err := r.db.QueryContext(
		ctx,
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

// replaceSieveAnalyses — DELETE + INSERT в переданной транзакции.
func (r *SampleRepo) replaceSieveAnalyses(ctx context.Context, sampleID string, items []models.SieveAnalysis, tx *sql.Tx) error {
	if _, err := tx.ExecContext(ctx, `DELETE FROM sieve_analyses WHERE sample_id = ?`, sampleID); err != nil {
		return fmt.Errorf("failed to delete existing sieve analyses: %w", err)
	}
	if len(items) == 0 {
		return nil
	}

	nowStr := time.Now().UTC().Format(timeLayout)
	stmt, err := tx.PrepareContext(ctx,
		`INSERT INTO sieve_analyses (id, sample_id, sieve_size_mm, passing_pct, retained_pct, sort_order, created_at)
		 VALUES (?, ?, ?, ?, ?, ?, ?)`)
	if err != nil {
		return fmt.Errorf("failed to prepare sieve insert: %w", err)
	}
	defer stmt.Close()

	for i, sa := range items {
		id := sa.ID
		if id == "" {
			id = uuid.New().String()
		}
		var retained interface{}
		if sa.RetainedPct != nil {
			retained = *sa.RetainedPct
		}
		if _, execErr := stmt.ExecContext(ctx, id, sampleID, sa.SieveSizeMM, sa.PassingPct, retained, i, nowStr); execErr != nil {
			return fmt.Errorf("failed to insert sieve analysis for size %.3f: %w", sa.SieveSizeMM, execErr)
		}
	}
	return nil
}

// ============================================================================
// MIX COMPONENTS
// ============================================================================

func (r *SampleRepo) GetMixComponents(ctx context.Context, sampleID string) ([]models.MixComponent, error) {
	rows, err := r.db.QueryContext(
		ctx,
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

// replaceMixComponents — DELETE + INSERT в переданной транзакции.
func (r *SampleRepo) replaceMixComponents(ctx context.Context, sampleID string, items []models.MixComponent, tx *sql.Tx) error {
	if _, err := tx.ExecContext(ctx, `DELETE FROM mix_components WHERE sample_id = ?`, sampleID); err != nil {
		return fmt.Errorf("failed to delete existing mix components: %w", err)
	}
	if len(items) == 0 {
		return nil
	}

	nowStr := time.Now().UTC().Format(timeLayout)
	stmt, err := tx.PrepareContext(ctx,
		`INSERT INTO mix_components
		   (id, sample_id, material_id, material_name, content_pct, content_pct_100,
		    dosage_per_1000g, is_additive, additive_type, additive_name,
		    additive_pct_in_binder, sort_order, created_at)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
	if err != nil {
		return fmt.Errorf("failed to prepare mix insert: %w", err)
	}
	defer stmt.Close()

	for i, mc := range items {
		id := mc.ID
		if id == "" {
			id = uuid.New().String()
		}
		var materialID interface{}
		if mc.MaterialID != nil && *mc.MaterialID != "" {
			materialID = *mc.MaterialID
		}
		var contentPct, contentPct100, dosage, additivePct interface{}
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
		if _, execErr := stmt.ExecContext(
			ctx,
			id, sampleID, materialID, mc.MaterialName,
			contentPct, contentPct100, dosage, isAdditive,
			nullString(mc.AdditiveType), nullString(mc.AdditiveName), additivePct,
			i, nowStr,
		); execErr != nil {
			return fmt.Errorf("failed to insert mix component %q: %w", mc.MaterialName, execErr)
		}
	}
	return nil
}

// Публичные обёртки (на случай, если где-то используются отдельно)
func (r *SampleRepo) ReplaceSieveAnalyses(ctx context.Context, sampleID string, items []models.SieveAnalysis) error {
	tx, err := r.db.BeginTx(ctx, nil)
	if err != nil {
		return fmt.Errorf("failed to begin transaction: %w", err)
	}
	if err := r.replaceSieveAnalyses(ctx, sampleID, items, tx); err != nil {
		_ = tx.Rollback()
		return err
	}
	return tx.Commit()
}

func (r *SampleRepo) ReplaceMixComponents(ctx context.Context, sampleID string, items []models.MixComponent) error {
	tx, err := r.db.BeginTx(ctx, nil)
	if err != nil {
		return fmt.Errorf("failed to begin transaction: %w", err)
	}
	if err := r.replaceMixComponents(ctx, sampleID, items, tx); err != nil {
		_ = tx.Rollback()
		return err
	}
	return tx.Commit()
}
