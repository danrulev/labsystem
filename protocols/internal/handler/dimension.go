package handler

import (
	"net/http"

	"desktop_lab/internal/models"

	"github.com/gin-gonic/gin"
)

func (h *Handler) initDimensionRoutes(api *gin.RouterGroup) {
	// Измерения требуют аутентификации
	auth := api.Group("/dimension")
	auth.Use(h.authMiddleware)
	{
		// Чтение измерений - все аутентифицированные
		auth.GET("/", h.getAvailableDimensions)
		auth.GET("/key/:key", h.getDimensionByKey)
		// Создание, обновление, удаление - только инженер и админ
		auth.POST("/", h.addDimension)
		auth.PUT("/:id/values", h.updatePossibleValues)
		auth.DELETE("/:id/values", h.deletePossibleValues)
		auth.DELETE("/:id", h.deleteDimension)
	}
}

func (h *Handler) getAvailableDimensions(c *gin.Context) {
	dims, err := h.dimension.GetAvailableDimensions(c.Request.Context())
	if err != nil {
		h.newErrorResponse(c, http.StatusInternalServerError, "getAvailableDimensions", "service error", err)
		return
	}
	c.JSON(http.StatusOK, dims)
}

func (h *Handler) addDimension(c *gin.Context) {
	var dim models.ContextDimension
	if err := c.BindJSON(&dim); err != nil {
		h.newErrorResponse(c, http.StatusBadRequest, "addDimension", "invalid data", err)
		return
	}

	if err := h.dimension.AddDimension(c.Request.Context(), dim); err != nil {
		h.newErrorResponse(c, http.StatusInternalServerError, "addDimension", "service error", err)
		return
	}
	c.JSON(http.StatusCreated, gin.H{"status": "created"})
}

func (h *Handler) getDimensionByKey(c *gin.Context) {
	key := c.Param("key")
	if key == "" {
		h.newErrorResponse(c, http.StatusBadRequest, "getDimensionByKey", "key is required", nil)
		return
	}

	dim, err := h.dimension.GetDimensionByKey(c.Request.Context(), key)
	if err != nil {
		h.newErrorResponse(c, http.StatusInternalServerError, "getDimensionByKey", "service error", err)
		return
	}
	if dim.ID == "" {
		h.newErrorResponse(c, http.StatusNotFound, "getDimensionByKey", "dimension not found", nil)
		return
	}
	c.JSON(http.StatusOK, dim)
}

func (h *Handler) updatePossibleValues(c *gin.Context) {
	id := c.Param("id")
	var req struct {
		Values []string `json:"values" binding:"required"`
	}
	if err := c.BindJSON(&req); err != nil {
		h.newErrorResponse(c, http.StatusBadRequest, "updatePossibleValues", "invalid data", err)
		return
	}

	if err := h.dimension.UpdatePossibleValues(c.Request.Context(), id, req.Values); err != nil {
		h.newErrorResponse(c, http.StatusInternalServerError, "updatePossibleValues", "service error", err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"status": "updated"})
}

func (h *Handler) deletePossibleValues(c *gin.Context) {
	id := c.Param("id")
	if err := h.dimension.DeletePossibleValues(c.Request.Context(), id); err != nil {
		h.newErrorResponse(c, http.StatusInternalServerError, "deletePossibleValues", "service error", err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"status": "values_deleted"})
}

func (h *Handler) deleteDimension(c *gin.Context) {
	id := c.Param("id")
	if err := h.dimension.DeleteDimension(c.Request.Context(), id); err != nil {
		h.newErrorResponse(c, http.StatusInternalServerError, "deleteDimension", "service error", err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"status": "deleted"})
}

func (h *Handler) getDimensions(c *gin.Context) {
	id := c.Param("id")
	if id == "" {
		h.newErrorResponse(c, http.StatusBadRequest, "getDimensions", "id param is empty", nil)
		return
	}

	dim, err := h.dimension.GetContextDimensionsByMaterialID(c.Request.Context(), id)
	if err != nil {
		h.newErrorResponse(c, http.StatusInternalServerError, "getDimensions", "service error", err)
		return
	}

	c.JSON(http.StatusOK, dim)
}
