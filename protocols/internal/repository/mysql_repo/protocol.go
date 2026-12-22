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

type ProtocolRepo struct {
	db  *sqlx.DB
	log *zap.Logger
}

func NewProtocolRepo(db *sqlx.DB, log *zap.Logger) *ProtocolRepo {
	return &ProtocolRepo{db: db, log: log}
}

// CreateFull создает протокол и результаты в одной транзакции с batch insert
func (r *ProtocolRepo) CreateFull(ctx context.Context, protocol models.Protocol, results []models.TestResult) error {
	log := logQuery(
		ctx, r.log, "ProtocolRepo", "INSERT (TX)", "protocols + test_results",
		zap.String("protocol_id", protocol.ID),
		zap.String("protocol_number", protocol.ProtocolNumber),
		zap.String("sample_id", protocol.SampleID),
		zap.Int("results_count", len(results)),
		zap.String("status", protocol.Status),
	)
	log.Info("starting protocol creation transaction")

	if err := checkContext(ctx); err != nil {
		return fmt.Errorf("context cancelled: %w", err)
	}

	tx, err := r.db.BeginTx(ctx, &sql.TxOptions{Isolation: sql.LevelReadCommitted})
	if err != nil {
		return fmt.Errorf("failed to begin transaction: %w", err)
	}
	defer func() {
		if err != nil {
			if rbErr := tx.Rollback(); rbErr != nil {
				log.Error("transaction rollback failed", zap.Error(rbErr))
			} else {
				log.Debug("transaction rolled back")
			}
		}
	}()

	nowUTC := time.Now().UTC()
	nowStr := nowUTC.Format(timeLayout)
	testDateStr := protocol.TestDate.Format(timeLayout)

	inserted, err := r.insertProtocolAndResults(ctx, tx, protocol, results, nowUTC, nowStr, testDateStr)
	if err != nil {
		return err
	}

	if err = tx.Commit(); err != nil {
		log.Error("transaction commit failed", zap.Error(err))
		return fmt.Errorf("failed to commit transaction: %w", err)
	}

	log.Info("protocol and results created successfully",
		zap.Int("results_inserted", inserted))
	return nil
}

// CreateWithSample создает пробу и протокол с результатами в одной транзакции.
// Обеспечивает атомарность: либо создаются все записи, либо ни одной.
func (r *ProtocolRepo) CreateWithSample(ctx context.Context, sample models.SampleFull, protocol models.Protocol, results []models.TestResult) error {
	log := logQuery(
		ctx, r.log, "ProtocolRepo", "INSERT (TX)", "samples + protocols + test_results",
		zap.String("sample_id", sample.Sample.ID),
		zap.String("protocol_id", protocol.ID),
		zap.String("protocol_number", protocol.ProtocolNumber),
		zap.Int("results_count", len(results)),
	)
	log.Info("starting atomic protocol creation with sample transaction")

	if err := checkContext(ctx); err != nil {
		return fmt.Errorf("context cancelled: %w", err)
	}

	tx, err := r.db.BeginTx(ctx, &sql.TxOptions{Isolation: sql.LevelReadCommitted})
	if err != nil {
		return fmt.Errorf("failed to begin transaction: %w", err)
	}
	defer func() {
		if err != nil {
			if rbErr := tx.Rollback(); rbErr != nil {
				log.Error("transaction rollback failed", zap.Error(rbErr))
			} else {
				log.Debug("transaction rolled back")
			}
		}
	}()

	nowUTC := time.Now().UTC()
	nowStr := nowUTC.Format(timeLayout)
	testDateStr := protocol.TestDate.Format(timeLayout)
	collDateStr := sample.Sample.CollectionDate.Format(timeLayout)

	// 1. Проба + дочерние сущности
	if err = r.insertSample(ctx, tx, sample, nowStr, collDateStr); err != nil {
		return err
	}

	// 2. Протокол + результаты
	inserted, err := r.insertProtocolAndResults(ctx, tx, protocol, results, nowUTC, nowStr, testDateStr)
	if err != nil {
		return err
	}

	if err = tx.Commit(); err != nil {
		log.Error("transaction commit failed", zap.Error(err))
		return fmt.Errorf("failed to commit transaction: %w", err)
	}

	log.Info("sample, protocol and results created successfully in single transaction",
		zap.String("protocol_number", protocol.ProtocolNumber),
		zap.Int("results_inserted", inserted))
	return nil
}

// CreateForSample создает протокол и результаты для существующей пробы.
func (r *ProtocolRepo) CreateForSample(ctx context.Context, protocol models.Protocol, results []models.TestResult) error {
	log := logQuery(
		ctx, r.log, "ProtocolRepo", "INSERT (TX)", "protocols + test_results",
		zap.String("protocol_id", protocol.ID),
		zap.String("protocol_number", protocol.ProtocolNumber),
		zap.String("sample_id", protocol.SampleID),
		zap.Int("results_count", len(results)),
	)
	log.Info("starting protocol creation for existing sample")

	if err := checkContext(ctx); err != nil {
		return fmt.Errorf("context cancelled: %w", err)
	}

	tx, err := r.db.BeginTx(ctx, &sql.TxOptions{Isolation: sql.LevelReadCommitted})
	if err != nil {
		return fmt.Errorf("failed to begin transaction: %w", err)
	}
	defer func() {
		if err != nil {
			if rbErr := tx.Rollback(); rbErr != nil {
				log.Error("transaction rollback failed", zap.Error(rbErr))
			} else {
				log.Debug("transaction rolled back")
			}
		}
	}()

	nowUTC := time.Now().UTC()
	nowStr := nowUTC.Format(timeLayout)
	testDateStr := protocol.TestDate.Format(timeLayout)

	inserted, err := r.insertProtocolAndResults(ctx, tx, protocol, results, nowUTC, nowStr, testDateStr)
	if err != nil {
		return err
	}

	if err = tx.Commit(); err != nil {
		log.Error("transaction commit failed", zap.Error(err))
		return fmt.Errorf("failed to commit transaction: %w", err)
	}

	log.Info("protocol and results created for sample successfully",
		zap.String("protocol_number", protocol.ProtocolNumber),
		zap.Int("results_inserted", inserted))
	return nil
}

// GetByID загружает протокол с данными пробы
func (r *ProtocolRepo) GetByID(ctx context.Context, id string) (models.Protocol, error) {
	log := logQuery(
		ctx, r.log, "ProtocolRepo", "SELECT", "protocols",
		zap.String("protocol_id", id),
	)
	log.Debug("fetching protocol by ID")

	p := models.Protocol{}
	var testDateStr, createdAt string
	var updatedAt, responsiblePersonName sql.NullString

	err := r.db.QueryRowContext(
		ctx,
		`SELECT id, sample_id, protocol_number, lab_name, operator_name, responsible_person_name, test_date, status, note, created_at, updated_at
		 FROM protocols WHERE id = ?`, id,
	).Scan(
		&p.ID, &p.SampleID, &p.ProtocolNumber, &p.LabName, &p.OperatorName,
		&responsiblePersonName,
		&testDateStr, &p.Status, &p.Note, &createdAt, &updatedAt,
	)

	if err == sql.ErrNoRows {
		return models.Protocol{}, nil
	}
	if err != nil {
		return models.Protocol{}, err
	}

	if responsiblePersonName.Valid {
		p.ResponsiblePersonName = responsiblePersonName.String
	}

	p.TestDate, err = parseTimeStr(testDateStr)
	if err != nil {
		log.Warn("failed to parse test_date", zap.String("val", testDateStr), zap.Error(err))
		p.TestDate = time.Now().UTC()
	}

	p.CreatedAt, err = parseTimeStr(createdAt)
	if err != nil {
		log.Warn("failed to parse created_at", zap.String("val", createdAt), zap.Error(err))
		p.CreatedAt = time.Now().UTC()
	}

	if updatedAt.Valid {
		if t, perr := parseTimeStr(updatedAt.String); perr == nil {
			p.UpdatedAt = t
		} else {
			log.Warn("failed to parse updated_at", zap.String("val", updatedAt.String), zap.Error(perr))
			p.UpdatedAt = time.Now().UTC()
		}
	}

	log.Debug("protocol retrieved successfully",
		zap.String("protocol_number", p.ProtocolNumber),
		zap.String("status", p.Status))
	return p, nil
}

// GetResultsByProtocolID загружает результаты
func (r *ProtocolRepo) GetResultsByProtocolID(ctx context.Context, protocolID string) ([]models.TestResult, error) {
	log := logQuery(ctx, r.log, "ProtocolRepo", "SELECT", "test_results",
		zap.String("protocol_id", protocolID))
	log.Debug("fetching test results for protocol")

	rows, err := r.db.QueryContext(
		ctx,
		`SELECT id, method_id, input_data, calculated_value, applied_limit_id, is_compliant, deviation_msg, note, created_at 
		 FROM test_results WHERE protocol_id = ?`,
		protocolID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var results []models.TestResult
	for rows.Next() {
		var res models.TestResult
		var rawJSON, createdAt string
		var compliant *int

		err := rows.Scan(&res.ID, &res.MethodID, &rawJSON, &res.CalculatedValue, &res.AppliedLimitID, &compliant, &res.DeviationMsg, &res.Note, &createdAt)
		if err != nil {
			return nil, err
		}

		if rawJSON != "" && rawJSON != "{}" {
			if err := json.Unmarshal([]byte(rawJSON), &res.InputData); err != nil {
				res.InputData = make(map[string]interface{})
			}
		} else {
			res.InputData = make(map[string]interface{})
		}

		if compliant != nil {
			v := *compliant == 1
			res.IsCompliant = &v
		}

		res.CreatedAt, err = parseTime(createdAt)
		if err != nil {
			res.CreatedAt = time.Now()
		}

		results = append(results, res)
	}

	if err := rows.Err(); err != nil {
		log.Error("rows iteration error", zap.Error(err))
		return nil, err
	}

	log.Debug("test results retrieved successfully",
		zap.Int("count", len(results)))
	return results, nil
}

// GetByGroupID возвращает список протоколов группы с оптимизированным запросом
func (r *ProtocolRepo) GetByGroupID(ctx context.Context, groupID string) ([]models.Protocol, error) {
	log := logQuery(ctx, r.log, "ProtocolRepo", "SELECT", "protocols",
		zap.String("group_id", groupID))
	log.Debug("fetching protocols by group ID")

	// Оптимизированный запрос с INNER JOIN и явным указанием полей
	query := `
		SELECT p.id, p.sample_id, p.protocol_number, p.status, p.created_at
		FROM protocols p
		INNER JOIN samples s ON p.sample_id = s.id
		WHERE s.group_id = ?
		ORDER BY p.created_at DESC
	`

	rows, err := r.db.QueryContext(ctx, query, groupID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	// Предварительное выделение памяти (оптимизация)
	var protocols []models.Protocol

	for rows.Next() {
		var p models.Protocol
		var createdAt string
		if err := rows.Scan(&p.ID, &p.SampleID, &p.ProtocolNumber, &p.Status, &createdAt); err != nil {
			return nil, err
		}

		p.CreatedAt, err = parseTime(createdAt)
		if err != nil {
			p.CreatedAt = time.Now()
		}
		protocols = append(protocols, p)
	}
	if err := rows.Err(); err != nil {
		log.Error("rows iteration error", zap.Error(err))
		return nil, err
	}

	log.Debug("protocols retrieved successfully",
		zap.Int("count", len(protocols)))

	return protocols, nil
}

func (r *ProtocolRepo) GetList(ctx context.Context, filter models.ProtocolListFilter) ([]models.Protocol, int64, error) {
	log := logQuery(ctx, r.log, "ProtocolRepo", "SELECT", "protocols", zap.Int64("limit", filter.Limit), zap.Int64("offset", filter.Offset))
	log.Debug("fetching paginated protocols list")

	// 1. Валидация входных параметров
	if filter.Limit <= 0 || filter.Limit > 1000 {
		filter.Limit = 50
	}
	if filter.Offset < 0 {
		filter.Offset = 0
	}

	var (
		filterFields []string
		filterArgs   []interface{}
	)

	// 2. Построение условий фильтрации
	if filter.LabName != nil {
		filterFields = append(filterFields, "lab_name LIKE ?")
		filterArgs = append(filterArgs, "%"+escapeLike(*filter.LabName)+"%")
	}

	if filter.OperatorName != nil {
		filterFields = append(filterFields, "operator_name LIKE ?")
		filterArgs = append(filterArgs, "%"+escapeLike(*filter.OperatorName)+"%")
	}

	if filter.ProtocolID != nil {
		filterFields = append(filterFields, "protocol_number LIKE ?")
		filterArgs = append(filterArgs, "%"+escapeLike(*filter.ProtocolID)+"%")
	}

	if filter.StartTestDate != nil {
		filterFields = append(filterFields, "test_date >= ?")
		filterArgs = append(filterArgs, filter.StartTestDate.Format(timeLayout))
	}

	if filter.EndTestDate != nil {
		filterFields = append(filterFields, "test_date <= ?")
		filterArgs = append(filterArgs, filter.EndTestDate.Format(timeLayout))
	}

	if filter.Status != nil {
		filterFields = append(filterFields, "status = ?")
		filterArgs = append(filterArgs, *filter.Status)
	}

	// 3. Формирование WHERE-клаузы
	var whereClause string
	if len(filterFields) > 0 {
		whereClause = " WHERE " + strings.Join(filterFields, " AND ")
	}

	// 4. Запрос общего количества (с учетом фильтров, но БЕЗ LIMIT/OFFSET)
	countQuery := "SELECT COUNT(*) FROM protocols" + whereClause

	var total int64
	err := r.db.QueryRowContext(ctx, countQuery, filterArgs...).Scan(&total)
	if err != nil {
		return nil, 0, fmt.Errorf("failed to count protocols: %w", err)
	}

	// Если записей нет, сразу возвращаем пустой результат, чтобы не делать лишний запрос
	if total == 0 {
		return []models.Protocol{}, 0, nil
	}

	// 5. Запрос данных (с фильтрами И с LIMIT/OFFSET)
	// Копируем filterArgs, чтобы не мутировать исходный слайс перед добавлением limit/offset
	selectArgs := append([]interface{}{}, filterArgs...)
	selectArgs = append(selectArgs, filter.Limit, filter.Offset)

	selectQuery := `
	SELECT id, sample_id, protocol_number, lab_name, operator_name, responsible_person_name, test_date, status, created_at, updated_at 
	FROM protocols 
	` + whereClause + `
	ORDER BY created_at DESC 
	LIMIT ? OFFSET ?`

	rows, err := r.db.QueryContext(ctx, selectQuery, selectArgs...)
	if err != nil {
		return nil, 0, fmt.Errorf("failed to query protocols list: %w", err)
	}
	defer rows.Close()

	// 6. Чтение результатов
	protocols := make([]models.Protocol, 0, filter.Limit)

	for rows.Next() {
		var p models.Protocol
		var testDateStr, createdAt, updatedAt string
		var responsiblePersonName sql.NullString

		if scanErr := rows.Scan(&p.ID, &p.SampleID, &p.ProtocolNumber, &p.LabName, &p.OperatorName, &responsiblePersonName,
			&testDateStr, &p.Status, &createdAt, &updatedAt); scanErr != nil {
			return nil, 0, fmt.Errorf("failed to scan protocol row: %w", scanErr)
		}

		if responsiblePersonName.Valid {
			p.ResponsiblePersonName = responsiblePersonName.String
		}

		p.CreatedAt, _ = parseTime(createdAt)
		if p.CreatedAt.IsZero() {
			p.CreatedAt = time.Now()
		}

		p.UpdatedAt, _ = parseTime(updatedAt)
		if p.UpdatedAt.IsZero() {
			p.UpdatedAt = time.Now()
		}

		p.TestDate, _ = parseTime(testDateStr)
		if p.TestDate.IsZero() {
			p.TestDate = time.Now()
		}

		protocols = append(protocols, p)
	}

	if err := rows.Err(); err != nil {
		log.Error("rows iteration error", zap.Error(err))
		return nil, 0, fmt.Errorf("rows iteration error: %w", err)
	}

	log.Debug(
		"protocols retrieved successfully",
		zap.Int("returned_count", len(protocols)),
		zap.Int64("total_count", total),
	)

	return protocols, total, nil
}

// GetProtocolFull загружает полный протокол с пробой, ситовым анализом,
// составом смеси и результатами испытаний.
func (r *ProtocolRepo) GetProtocolFull(ctx context.Context, id string) (models.ProtocolFull, error) {
	log := logQuery(ctx, r.log, "ProtocolRepo", "SELECT (FULL JOIN)",
		"protocols + samples + materials + sieve_analyses + mix_components + test_results + test_methods",
		zap.String("protocol_id", id))
	log.Debug("fetching full protocol with joins")

	var full models.ProtocolFull

	// 1. Основной запрос: протокол + проба + материал.
	// LEFT JOIN materials — материал может быть NULL (удалён/не указан).
	query := `
		SELECT
			p.id, p.sample_id, p.protocol_number, p.lab_name, p.operator_name,
			p.responsible_person_name, p.test_date, p.status, p.note, p.created_at, p.updated_at,
			s.id, s.group_id, s.material_id, s.sample_number, s.collection_place, s.collection_date,
			s.context_params, s.note, s.created_at,
			s.photo_url, s.length_mm, s.width_mm, s.height_mm, s.shape, s.weight_grams,
			s.color, s.batch_number, s.manufacturer,
			s.mix_type, s.recipe_number, s.object_name, s.standard_code,
			m.id, m.name, m.code, m.created_at
		FROM protocols p
		INNER JOIN samples s ON p.sample_id = s.id
		LEFT JOIN materials m ON s.material_id = m.id
		WHERE p.id = ?
	`

	var (
		// protocol
		protocolResponsible sql.NullString
		testDateStr         sql.NullString
		protCreatedAt       sql.NullString
		protUpdatedAt       sql.NullString

		// sample
		collDateStr   sql.NullString
		rawContext    sql.NullString
		sampCreatedAt sql.NullString
		photoURL      sql.NullString
		lengthMM      sql.NullFloat64
		widthMM       sql.NullFloat64
		heightMM      sql.NullFloat64
		shape         sql.NullString
		weightGrams   sql.NullFloat64
		color         sql.NullString
		batchNumber   sql.NullString
		manufacturer  sql.NullString
		mixType       sql.NullString
		recipeNumber  sql.NullString
		objectName    sql.NullString
		standardCode  sql.NullString

		// material (LEFT JOIN — все поля nullable)
		matID        sql.NullString
		matName      sql.NullString
		matCode      sql.NullString
		matCreatedAt sql.NullString
	)

	err := r.db.QueryRowContext(ctx, query, id).Scan(
		&full.Protocol.ID, &full.Protocol.SampleID, &full.Protocol.ProtocolNumber, &full.Protocol.LabName,
		&full.Protocol.OperatorName, &protocolResponsible, &testDateStr, &full.Protocol.Status,
		&full.Protocol.Note, &protCreatedAt, &protUpdatedAt,

		&full.Sample.ID, &full.Sample.GroupID, &full.Sample.MaterialID, &full.Sample.SampleNumber,
		&full.Sample.CollectionPlace, &collDateStr, &rawContext, &full.Sample.Note, &sampCreatedAt,

		&photoURL, &lengthMM, &widthMM, &heightMM, &shape, &weightGrams,
		&color, &batchNumber, &manufacturer,
		&mixType, &recipeNumber, &objectName, &standardCode,

		&matID, &matName, &matCode, &matCreatedAt,
	)
	if err == sql.ErrNoRows {
		log.Debug("protocol not found")
		return models.ProtocolFull{}, nil
	}
	if err != nil {
		log.Error("failed to scan protocol row", zap.Error(err))
		return models.ProtocolFull{}, fmt.Errorf("scan protocol full: %w", err)
	}

	// 2. Парсинг времени (helper parseTimeStr возвращает time.Time{} для пустой строки)
	parseTimeOrNow := func(ns sql.NullString) time.Time {
		if !ns.Valid || ns.String == "" {
			return time.Time{}
		}
		t, perr := parseTimeStr(ns.String)
		if perr != nil {
			log.Warn("failed to parse time", zap.String("val", ns.String), zap.Error(perr))
			return time.Now().UTC()
		}
		return t
	}

	full.Protocol.TestDate = parseTimeOrNow(testDateStr)
	full.Protocol.CreatedAt = parseTimeOrNow(protCreatedAt)
	full.Protocol.UpdatedAt = parseTimeOrNow(protUpdatedAt)
	full.Sample.CollectionDate = parseTimeOrNow(collDateStr)
	full.Sample.CreatedAt = parseTimeOrNow(sampCreatedAt)
	if matCreatedAt.Valid {
		full.Material.CreatedAt = parseTimeOrNow(matCreatedAt)
	}

	// 3. Nullable-строки протокола/пробы
	if protocolResponsible.Valid {
		full.Protocol.ResponsiblePersonName = protocolResponsible.String
	}
	if photoURL.Valid {
		full.Sample.PhotoURL = photoURL.String
	}
	if shape.Valid {
		full.Sample.Shape = shape.String
	}
	if color.Valid {
		full.Sample.Color = color.String
	}
	if batchNumber.Valid {
		full.Sample.BatchNumber = batchNumber.String
	}
	if manufacturer.Valid {
		full.Sample.Manufacturer = manufacturer.String
	}
	if mixType.Valid {
		full.Sample.MixType = mixType.String
	}
	if recipeNumber.Valid {
		full.Sample.RecipeNumber = recipeNumber.String
	}
	if objectName.Valid {
		full.Sample.ObjectName = objectName.String
	}
	if standardCode.Valid {
		full.Sample.StandardCode = standardCode.String
	}

	// 4. Nullable-числа пробы (копируем значение в локальную переменную — адрес должен жить)
	if lengthMM.Valid {
		v := lengthMM.Float64
		full.Sample.LengthMM = &v
	}
	if widthMM.Valid {
		v := widthMM.Float64
		full.Sample.WidthMM = &v
	}
	if heightMM.Valid {
		v := heightMM.Float64
		full.Sample.HeightMM = &v
	}
	if weightGrams.Valid {
		v := weightGrams.Float64
		full.Sample.WeightGrams = &v
	}

	// 5. Материал (может отсутствовать из-за LEFT JOIN)
	if matID.Valid {
		full.Material.ID = matID.String
	}
	if matName.Valid {
		full.Material.Name = matName.String
	}
	if matCode.Valid {
		full.Material.Code = matCode.String
	}

	// 6. ContextParams (JSON)
	full.Sample.ContextParams = make(map[string]string)
	if rawContext.Valid && rawContext.String != "" {
		if perr := full.Sample.FromJSON(rawContext.String); perr != nil {
			log.Warn("failed to parse sample context", zap.Error(perr))
		}
	}
	if full.Sample.ContextParams == nil {
		full.Sample.ContextParams = make(map[string]string)
	}

	// 7. Ситовой анализ
	full.SieveAnalyses = make([]models.SieveAnalysis, 0)
	if sieveRows, sieveErr := r.db.QueryContext(
		ctx,
		`SELECT id, sample_id, sieve_size_mm, passing_pct, retained_pct, sort_order, created_at
		 FROM sieve_analyses WHERE sample_id = ? ORDER BY sort_order ASC, sieve_size_mm DESC`,
		full.Sample.ID,
	); sieveErr != nil {
		log.Warn("failed to query sieve analyses", zap.Error(sieveErr))
	} else {
		for sieveRows.Next() {
			var sa models.SieveAnalysis
			var retained sql.NullFloat64
			var createdAt sql.NullString
			if scanErr := sieveRows.Scan(
				&sa.ID, &sa.SampleID, &sa.SieveSizeMM, &sa.PassingPct, &retained, &sa.SortOrder, &createdAt,
			); scanErr != nil {
				log.Warn("failed to scan sieve analysis", zap.Error(scanErr))
				continue
			}
			if retained.Valid {
				v := retained.Float64
				sa.RetainedPct = &v
			}
			if createdAt.Valid {
				sa.CreatedAt, _ = parseTimeStr(createdAt.String)
			}
			full.SieveAnalyses = append(full.SieveAnalyses, sa)
		}
		if err := sieveRows.Err(); err != nil {
			log.Warn("sieve rows iteration error", zap.Error(err))
		}
		sieveRows.Close()
	}

	// 8. Состав смеси
	full.MixComponents = make([]models.MixComponent, 0)
	if mixRows, mixErr := r.db.QueryContext(
		ctx,
		`SELECT id, sample_id, material_id, material_name, content_pct, content_pct_100,
		        dosage_per_1000g, is_additive, additive_type, additive_name,
		        additive_pct_in_binder, sort_order, created_at
		 FROM mix_components WHERE sample_id = ? ORDER BY sort_order ASC`,
		full.Sample.ID,
	); mixErr != nil {
		log.Warn("failed to query mix components", zap.Error(mixErr))
	} else {
		for mixRows.Next() {
			var mc models.MixComponent
			var materialIDNS, additiveType, additiveName sql.NullString
			var contentPct, contentPct100, dosage, additivePct sql.NullFloat64
			var isAdditive int
			var createdAt sql.NullString

			if scanErr := mixRows.Scan(
				&mc.ID, &mc.SampleID, &materialIDNS, &mc.MaterialName,
				&contentPct, &contentPct100, &dosage,
				&isAdditive, &additiveType, &additiveName, &additivePct,
				&mc.SortOrder, &createdAt,
			); scanErr != nil {
				log.Warn("failed to scan mix component", zap.Error(scanErr))
				continue
			}
			if materialIDNS.Valid {
				v := materialIDNS.String
				mc.MaterialID = &v
			}
			if contentPct.Valid {
				v := contentPct.Float64
				mc.ContentPct = &v
			}
			if contentPct100.Valid {
				v := contentPct100.Float64
				mc.ContentPct100 = &v
			}
			if dosage.Valid {
				v := dosage.Float64
				mc.DosagePer1000g = &v
			}
			mc.IsAdditive = isAdditive == 1
			if additiveType.Valid {
				mc.AdditiveType = additiveType.String
			}
			if additiveName.Valid {
				mc.AdditiveName = additiveName.String
			}
			if additivePct.Valid {
				v := additivePct.Float64
				mc.AdditivePctInBinder = &v
			}
			if createdAt.Valid {
				mc.CreatedAt, _ = parseTimeStr(createdAt.String)
			}
			full.MixComponents = append(full.MixComponents, mc)
		}
		if err := mixRows.Err(); err != nil {
			log.Warn("mix rows iteration error", zap.Error(err))
		}
		mixRows.Close()
	}

	// 9. Результаты испытаний
	resultsQuery := `
		SELECT
			tr.id, tr.method_id, tr.input_data,
			tr.calculated_value, tr.applied_limit_id, tr.is_compliant,
			tr.deviation_msg, tr.note, tr.created_at,
			m.name AS method_name,
			m.unit AS method_unit,
			nl.limit_type, nl.min_value, nl.max_value
		FROM test_results tr
		INNER JOIN test_methods m ON tr.method_id = m.id
		LEFT JOIN normative_limits nl ON tr.applied_limit_id = nl.id
		WHERE tr.protocol_id = ?
		ORDER BY tr.created_at ASC
	`

	rows, err := r.db.QueryContext(ctx, resultsQuery, id)
	if err != nil {
		log.Error("failed to query results", zap.Error(err))
		return models.ProtocolFull{}, fmt.Errorf("query results: %w", err)
	}
	defer rows.Close()

	full.Results = make([]models.TestResultResponse, 0)

	for rows.Next() {
		var res models.TestResultResponse
		var rawJSON, createdAt sql.NullString
		var calcVal sql.NullFloat64
		var appliedLimitID sql.NullString
		var compliant sql.NullInt64
		var limitType sql.NullString
		var minVal, maxVal sql.NullFloat64

		if scanErr := rows.Scan(
			&res.ID, &res.MethodID, &rawJSON,
			&calcVal, &appliedLimitID, &compliant,
			&res.DeviationMsg, &res.Note, &createdAt,
			&res.MethodName, &res.MethodUnit,
			&limitType, &minVal, &maxVal,
		); scanErr != nil {
			log.Error("failed to scan result row", zap.Error(scanErr))
			return models.ProtocolFull{}, fmt.Errorf("scan result: %w", scanErr)
		}

		res.InputData = make(map[string]interface{})
		if rawJSON.Valid && rawJSON.String != "" && rawJSON.String != "{}" {
			if unmarshalErr := json.Unmarshal([]byte(rawJSON.String), &res.InputData); unmarshalErr != nil {
				log.Warn("failed to unmarshal input data", zap.Error(unmarshalErr))
				res.InputData = make(map[string]interface{})
			}
		}
		if res.InputData == nil {
			res.InputData = make(map[string]interface{})
		}

		if createdAt.Valid {
			res.CreatedAt, _ = parseTimeStr(createdAt.String)
		}

		if calcVal.Valid {
			v := calcVal.Float64
			res.CalculatedValue = &v
		}
		if appliedLimitID.Valid {
			v := appliedLimitID.String
			res.AppliedLimitID = &v
		}
		if compliant.Valid {
			v := compliant.Int64 == 1
			res.IsCompliant = &v
		}
		if limitType.Valid {
			res.LimitType = limitType.String
		}
		if minVal.Valid {
			v := minVal.Float64
			res.MinValue = &v
		}
		if maxVal.Valid {
			v := maxVal.Float64
			res.MaxValue = &v
		}

		full.Results = append(full.Results, res)
	}

	if err := rows.Err(); err != nil {
		log.Error("rows iteration error for results", zap.Error(err))
		return models.ProtocolFull{}, fmt.Errorf("results iteration: %w", err)
	}

	log.Info("full protocol loaded successfully",
		zap.String("protocol_number", full.Protocol.ProtocolNumber),
		zap.Int("results_count", len(full.Results)),
		zap.Int("sieve_count", len(full.SieveAnalyses)),
		zap.Int("mix_count", len(full.MixComponents)))

	return full, nil
}

func (r *ProtocolRepo) UpdateProtocol(ctx context.Context, id string, req models.UpdateProtocolRequest) error {
	log := logQuery(
		ctx, r.log, "ProtocolRepo", "UPDATE (TX)", "protocols + samples",
		zap.String("protocol_id", id),
		zap.Bool("lab_name_provided", req.LabName != nil),
		zap.Bool("operator_provided", req.OperatorName != nil),
		zap.Bool("test_date_provided", req.TestDate != nil && !req.TestDate.IsZero()),
		zap.Bool("sample_updates", req.GroupID != nil || req.SampleNumber != nil || req.ContextParams != nil),
	)
	log.Debug("starting protocol update transaction")

	if err := checkContext(ctx); err != nil {
		return fmt.Errorf("context cancelled: %w", err)
	}

	tx, err := r.db.BeginTx(ctx, nil)
	if err != nil {
		return fmt.Errorf("failed to begin transaction: %w", err)
	}
	defer func() {
		if err != nil {
			if rbErr := tx.Rollback(); rbErr != nil {
				log.Error("transaction rollback failed", zap.Error(rbErr))
			} else {
				log.Debug("transaction rolled back")
			}
		}
	}()

	var sampleID string
	err = tx.QueryRowContext(ctx, `SELECT sample_id FROM protocols WHERE id = ?`, id).Scan(&sampleID)
	if err != nil {
		if err == sql.ErrNoRows {
			log.Warn("protocol not found for update", zap.String("protocol_id", id))
			return fmt.Errorf("protocol not found")
		}
		return fmt.Errorf("failed to fetch sample ID for protocol: %w", err)
	}

	nowStr := time.Now().UTC().Format(timeLayout)

	// --- protocol ---
	var (
		pFields []string
		pValues []interface{}
	)
	if req.LabName != nil {
		pFields = append(pFields, "lab_name = ?")
		pValues = append(pValues, *req.LabName)
	}
	if req.OperatorName != nil {
		pFields = append(pFields, "operator_name = ?")
		pValues = append(pValues, *req.OperatorName)
	}
	if req.TestDate != nil && !req.TestDate.IsZero() {
		pFields = append(pFields, "test_date = ?")
		pValues = append(pValues, req.TestDate.Format(timeLayout))
	}
	if req.ResponsiblePersonName != nil {
		pFields = append(pFields, "responsible_person_name = ?")
		pValues = append(pValues, *req.ResponsiblePersonName)
	}

	if len(pFields) > 0 {
		pFields = append(pFields, "updated_at = ?")
		pValues = append(pValues, nowStr)
		pValues = append(pValues, id)

		query := fmt.Sprintf(`UPDATE protocols SET %s WHERE id = ? AND status = 'draft'`, strings.Join(pFields, ", "))
		res, execErr := tx.ExecContext(ctx, query, pValues...)
		if execErr != nil {
			return fmt.Errorf("failed to update protocol: %w", execErr)
		}
		if rows, _ := res.RowsAffected(); rows == 0 {
			log.Warn("protocol not updated (not found or not draft)", zap.String("protocol_id", id))
		}
	}

	// --- sample ---
	var (
		sFields []string
		sValues []interface{}
	)
	if req.GroupID != nil {
		sFields = append(sFields, "group_id = ?")
		sValues = append(sValues, *req.GroupID)
	}
	if req.SampleNumber != nil {
		sFields = append(sFields, "sample_number = ?")
		sValues = append(sValues, *req.SampleNumber)
	}
	if req.CollectionPlace != nil {
		sFields = append(sFields, "collection_place = ?")
		sValues = append(sValues, *req.CollectionPlace)
	}
	if req.CollectionDate != nil {
		sFields = append(sFields, "collection_date = ?")
		sValues = append(sValues, req.CollectionDate.Format(timeLayout))
	}
	if req.Note != nil {
		sFields = append(sFields, "note = ?")
		sValues = append(sValues, *req.Note)
	}
	if req.ContextParams != nil {
		inputJSON := "{}"
		if len(req.ContextParams) > 0 {
			b, marshalErr := json.Marshal(req.ContextParams)
			if marshalErr != nil {
				return fmt.Errorf("failed to marshal context_params: %w", marshalErr)
			}
			inputJSON = string(b)
		}
		sFields = append(sFields, "context_params = ?")
		sValues = append(sValues, inputJSON)
	}

	if len(sFields) > 0 {
		sFields = append(sFields, "updated_at = ?")
		sValues = append(sValues, nowStr)
		sValues = append(sValues, sampleID)

		query := fmt.Sprintf(`UPDATE samples SET %s WHERE id = ?`, strings.Join(sFields, ", "))
		if _, execErr := tx.ExecContext(ctx, query, sValues...); execErr != nil {
			return fmt.Errorf("failed to update sample: %w", execErr)
		}
	}

	if err = tx.Commit(); err != nil {
		log.Error("transaction commit failed", zap.Error(err))
		return fmt.Errorf("failed to commit transaction: %w", err)
	}

	log.Info("protocol and sample updated successfully")
	return nil
}

func (r *ProtocolRepo) DeleteProtocol(ctx context.Context, id string) error {
	log := logQuery(ctx, r.log, "ProtocolRepo", "DELETE", "protocols",
		zap.String("protocol_id", id))
	log.Info("deleting protocol")
	_, err := r.db.ExecContext(ctx, `DELETE FROM protocols WHERE id = ?`, id)
	if err != nil {
		log.Error("delete failed", zap.Error(err))
		return err
	}
	log.Info("protocol deleted successfully")
	return nil
}

func (r *ProtocolRepo) UpdateStatus(ctx context.Context, id string, status string) error {
	log := logQuery(ctx, r.log, "ProtocolRepo", "UPDATE", "protocols",
		zap.String("protocol_id", id),
		zap.String("new_status", status))
	log.Debug("updating protocol status")
	_, err := r.db.ExecContext(ctx, `UPDATE protocols SET status = ? WHERE id = ?`, status, id)
	if err != nil {
		log.Error("status update failed", zap.Error(err))
		return err
	}
	log.Info("protocol status updated successfully",
		zap.String("protocol_id", id),
		zap.String("new_status", status))
	return nil
}

// insertProtocolAndResults вставляет протокол и результаты в переданную транзакцию.
// Возвращает количество вставленных результатов.
// Не коммитит транзакцию — это ответственность вызывающего.
func (r *ProtocolRepo) insertProtocolAndResults(
	ctx context.Context,
	tx *sql.Tx,
	protocol models.Protocol,
	results []models.TestResult,
	nowUTC time.Time,
	nowStr string,
	testDateStr string,
) (int, error) {
	log := logQuery(
		ctx, r.log, "ProtocolRepo", "INSERT (TX)", "protocols + test_results",
		zap.String("protocol_id", protocol.ID),
		zap.String("protocol_number", protocol.ProtocolNumber),
		zap.Int("results_count", len(results)),
	)

	// 1. Протокол
	_, err := tx.ExecContext(
		ctx,
		`INSERT INTO protocols (id, sample_id, protocol_number, lab_name, operator_name, responsible_person_name, test_date, status, note, created_at, updated_at)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		protocol.ID, protocol.SampleID, protocol.ProtocolNumber, protocol.LabName,
		protocol.OperatorName, nullString(protocol.ResponsiblePersonName),
		testDateStr, protocol.Status, protocol.Note, nowStr, nowStr,
	)
	if err != nil {
		return 0, fmt.Errorf("failed to insert protocol: %w", err)
	}
	log.Debug("protocol inserted", zap.String("protocol_id", protocol.ID))

	// 2. Результаты — batch insert
	if len(results) == 0 {
		return 0, nil
	}

	const batchSize = 500
	inserted := 0

	for start := 0; start < len(results); start += batchSize {
		// Проверка контекста между батчами
		if err := checkContext(ctx); err != nil {
			return inserted, fmt.Errorf("context cancelled during result insertion: %w", err)
		}

		end := start + batchSize
		if end > len(results) {
			end = len(results)
		}
		batch := results[start:end]

		var sb strings.Builder
		sb.WriteString(`INSERT INTO test_results 
			(id, protocol_id, method_id, input_data, calculated_value, applied_limit_id, is_compliant, deviation_msg, note, created_at) VALUES `)

		args := make([]interface{}, 0, len(batch)*10)

		for i, res := range batch {
			if i > 0 {
				sb.WriteString(",")
			}
			sb.WriteString("(?,?,?,?,?,?,?,?,?,?)")

			resultID := uuid.New().String()

			inputJSON := "{}"
			if len(res.InputData) > 0 {
				b, marshalErr := json.Marshal(res.InputData)
				if marshalErr != nil {
					return inserted, fmt.Errorf("failed to marshal input data: %w", marshalErr)
				}
				inputJSON = string(b)
			}

			var compliant *int
			if res.IsCompliant != nil {
				v := 0
				if *res.IsCompliant {
					v = 1
				}
				compliant = &v
			}

			args = append(
				args,
				resultID,
				protocol.ID,
				res.MethodID,
				inputJSON,
				res.CalculatedValue,
				res.AppliedLimitID,
				compliant,
				res.DeviationMsg,
				res.Note,
				nowStr,
			)
		}

		if _, execErr := tx.ExecContext(ctx, sb.String(), args...); execErr != nil {
			return inserted, fmt.Errorf("failed to batch insert results (batch starting at %d): %w", start, execErr)
		}
		inserted += len(batch)
		log.Debug("batch inserted", zap.Int("inserted", inserted), zap.Int("total", len(results)))
	}

	return inserted, nil
}

// insertSample вставляет пробу и её дочерние сущности (ситовой анализ, состав смеси)
// в переданную транзакцию. Возвращает ошибку без обёртки коммита.
func (r *ProtocolRepo) insertSample(
	ctx context.Context,
	tx *sql.Tx,
	sample models.SampleFull,
	nowStr string,
	collDateStr string,
) error {
	log := logQuery(
		ctx, r.log, "ProtocolRepo", "INSERT (TX)", "samples",
		zap.String("sample_id", sample.Sample.ID),
	)

	rawContext, err := sample.Sample.ToJSON()
	if err != nil {
		return fmt.Errorf("failed to marshal sample context: %w", err)
	}

	_, err = tx.ExecContext(
		ctx,
		`INSERT INTO samples (id, group_id, material_id, sample_number, collection_place, collection_date, context_params, note,
		                      photo_url, length_mm, width_mm, height_mm, shape, weight_grams, color, batch_number, manufacturer,
		                      mix_type, recipe_number, object_name, standard_code,
		                      created_at, updated_at)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		sample.Sample.ID, sample.Sample.GroupID, sample.Sample.MaterialID, sample.Sample.SampleNumber,
		sample.Sample.CollectionPlace, collDateStr, rawContext, sample.Sample.Note,
		nullString(sample.Sample.PhotoURL),
		nullFloat64(sample.Sample.LengthMM),
		nullFloat64(sample.Sample.WidthMM),
		nullFloat64(sample.Sample.HeightMM),
		nullString(sample.Sample.Shape),
		nullFloat64(sample.Sample.WeightGrams),
		nullString(sample.Sample.Color),
		nullString(sample.Sample.BatchNumber),
		nullString(sample.Sample.Manufacturer),
		nullString(sample.Sample.MixType),
		nullString(sample.Sample.RecipeNumber),
		nullString(sample.Sample.ObjectName),
		nullString(sample.Sample.StandardCode),
		nowStr,
		nowStr,
	)
	if err != nil {
		return fmt.Errorf("failed to insert sample: %w", err)
	}
	log.Debug("sample inserted")

	// Ситовой анализ
	if len(sample.SieveAnalyses) > 0 {
		sieveStmt, prepErr := tx.PrepareContext(ctx,
			`INSERT INTO sieve_analyses (id, sample_id, sieve_size_mm, passing_pct, retained_pct, sort_order, created_at)
			 VALUES (?, ?, ?, ?, ?, ?, ?)`)
		if prepErr != nil {
			return fmt.Errorf("failed to prepare sieve insert: %w", prepErr)
		}
		defer sieveStmt.Close()

		for i, sa := range sample.SieveAnalyses {
			id := sa.ID
			if id == "" {
				id = uuid.New().String()
			}
			var retained interface{}
			if sa.RetainedPct != nil {
				retained = *sa.RetainedPct
			}
			if _, execErr := sieveStmt.ExecContext(ctx, id, sample.Sample.ID, sa.SieveSizeMM, sa.PassingPct, retained, i, nowStr); execErr != nil {
				return fmt.Errorf("failed to insert sieve analysis for size %.3f: %w", sa.SieveSizeMM, execErr)
			}
		}
		log.Debug("sieve analyses inserted", zap.Int("count", len(sample.SieveAnalyses)))
	}

	// Состав смеси
	if len(sample.MixComponents) > 0 {
		mixStmt, prepErr := tx.PrepareContext(ctx,
			`INSERT INTO mix_components
			   (id, sample_id, material_id, material_name, content_pct, content_pct_100,
			    dosage_per_1000g, is_additive, additive_type, additive_name,
			    additive_pct_in_binder, sort_order, created_at)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
		if prepErr != nil {
			return fmt.Errorf("failed to prepare mix insert: %w", prepErr)
		}
		defer mixStmt.Close()

		for i, mc := range sample.MixComponents {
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
			if _, execErr := mixStmt.ExecContext(
				ctx,
				id, sample.Sample.ID, materialID, mc.MaterialName,
				contentPct, contentPct100, dosage, isAdditive,
				nullString(mc.AdditiveType), nullString(mc.AdditiveName), additivePct,
				i, nowStr,
			); execErr != nil {
				return fmt.Errorf("failed to insert mix component %q: %w", mc.MaterialName, execErr)
			}
		}
		log.Debug("mix components inserted", zap.Int("count", len(sample.MixComponents)))
	}

	return nil
}
