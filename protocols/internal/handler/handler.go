package handler

import (
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"

	"desktop_lab/internal/service"
	"desktop_lab/pkg/ratelimiter"

	"github.com/gin-gonic/gin"
	"go.uber.org/zap"
)

// DatabaseSwitcher определяет интерфейс для переключения БД.
type DatabaseSwitcher interface {
	SwitchDatabase(newPath string) error
	GetDBPath() string
}

// Handler содержит все обработчики HTTP-запросов.
type Handler struct {
	log            *zap.Logger
	auth           *service.AuthService
	dimension      *service.DimensionService
	material       *service.MaterialService
	profile        *service.ProfileService
	group          *service.ExperimentGroupService
	protocol       *service.ProtocolService
	report         *service.ReportService
	sample         *service.SampleService
	standard       *service.StandardService
	qualityControl *service.QualityControlService
	user           *service.UserService

	appRef          DatabaseSwitcher
	frontendDir     string // ← путь к dist/ (например, "frontend-react/dist")
	refreshTokenTTL time.Duration
	rateLimiter     *ratelimiter.RateLimiter
}

// NewHandler создает новый экземпляр Handler.
func NewHandler(
	auth *service.AuthService,
	dimension *service.DimensionService,
	material *service.MaterialService,
	group *service.ExperimentGroupService,
	profile *service.ProfileService,
	protocol *service.ProtocolService,
	report *service.ReportService,
	sample *service.SampleService,
	standard *service.StandardService,
	qualityControl *service.QualityControlService,
	user *service.UserService,
	appRef DatabaseSwitcher,
	log *zap.Logger,
	refreshTokenTTL time.Duration,
) *Handler {
	rateLimiter := ratelimiter.NewRateLimiter(20, 10)

	return &Handler{
		auth:            auth,
		dimension:       dimension,
		material:        material,
		group:           group,
		profile:         profile,
		protocol:        protocol,
		report:          report,
		sample:          sample,
		standard:        standard,
		qualityControl:  qualityControl,
		user:            user,
		appRef:          appRef,
		frontendDir:     "frontend-react/dist", // ← путь к собранному React
		log:             log,
		refreshTokenTTL: refreshTokenTTL,
		rateLimiter:     rateLimiter,
	}
}

// SetFrontendDir задаёт путь к папке со статикой React (dist).
func (h *Handler) SetFrontendDir(dir string) {
	h.frontendDir = dir
}

// Init инициализирует и настраивает HTTP-роутер.
func (h *Handler) Init() *gin.Engine {
	gin.SetMode(gin.ReleaseMode)
	router := gin.New()
	router.Use(gin.Recovery(), h.logging(), h.rateLimitMiddleware(h.rateLimiter))

	// Health check
	router.GET("/health", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"status": "ok"})
	})

	// API Routes
	api := router.Group("/api/v1")
	h.initAuthRoutes(api)
	h.initMaterialRoutes(api)
	h.initStandardRoutes(api)
	h.initSampleRoutes(api)
	h.initGroupRoutes(api)
	h.initDimensionRoutes(api)
	h.initProtocolRoutes(api)
	h.initReportRoutes(api)
	h.initDBRoutes(api)
	h.initProfileRoutes(api)
	h.initUserRoutes(api)

	// Frontend routes (SPA)
	router.NoRoute(h.serveFrontend)

	return router
}

// serveFrontend обрабатывает маршруты фронтенда.
// Раздаёт статику из frontend-react/dist, для SPA-путей отдаёт index.html.
func (h *Handler) serveFrontend(c *gin.Context) {
	path := c.Request.URL.Path

	// Игнорируем API
	if strings.HasPrefix(path, "/api/") {
		c.Status(http.StatusNotFound)
		return
	}

	// Нормализуем путь
	filePath := strings.TrimPrefix(path, "/")
	if filePath == "" {
		filePath = "index.html"
	}

	// Пытаемся отдать файл из dist
	fullPath := filepath.Join(h.frontendDir, filePath)
	if data, err := os.ReadFile(fullPath); err == nil {
		contentType := getContentType(filePath)
		c.Header("Content-Type", contentType)
		if strings.HasSuffix(filePath, ".html") {
			c.Header("Cache-Control", "no-cache, no-store, must-revalidate")
		} else {
			c.Header("Cache-Control", "public, max-age=86400")
		}
		c.Data(http.StatusOK, contentType, data)
		return
	}

	// SPA-роутинг: для путей без расширения отдаём index.html
	if !strings.Contains(filePath, ".") {
		indexPath := filepath.Join(h.frontendDir, "index.html")
		if indexData, err := os.ReadFile(indexPath); err == nil {
			c.Header("Content-Type", "text/html; charset=utf-8")
			c.Header("Cache-Control", "no-cache, no-store, must-revalidate")
			c.Data(http.StatusOK, "text/html; charset=utf-8", indexData)
			return
		}
	}

	c.Status(http.StatusNotFound)
}

// getContentType возвращает MIME-тип по расширению файла.
func getContentType(path string) string {
	switch {
	case strings.HasSuffix(path, ".html"):
		return "text/html; charset=utf-8"
	case strings.HasSuffix(path, ".css"):
		return "text/css; charset=utf-8"
	case strings.HasSuffix(path, ".js"):
		return "application/javascript; charset=utf-8"
	case strings.HasSuffix(path, ".png"):
		return "image/png"
	case strings.HasSuffix(path, ".jpg"), strings.HasSuffix(path, ".jpeg"):
		return "image/jpeg"
	case strings.HasSuffix(path, ".svg"):
		return "image/svg+xml"
	case strings.HasSuffix(path, ".ico"):
		return "image/x-icon"
	case strings.HasSuffix(path, ".woff"):
		return "font/woff"
	case strings.HasSuffix(path, ".woff2"):
		return "font/woff2"
	case strings.HasSuffix(path, ".ttf"):
		return "font/ttf"
	case strings.HasSuffix(path, ".json"):
		return "application/json"
	default:
		return "application/octet-stream"
	}
}
