package handler

import (
	"net/http"

	"desktop_lab/internal/models"

	"github.com/gin-gonic/gin"
)

func (h *Handler) initMaterialRoutes(api *gin.RouterGroup) {
	// Материалы требуют аутентификации
	auth := api.Group("/materials")
	auth.Use(h.authMiddleware)
	{
		// Чтение материалов - все аутентифицированные
		auth.GET("/", h.getMaterialList)
		auth.GET("/:id", h.getMaterialByID)
		auth.GET("/:id/dimensions", h.getDimensions)
	}
}

func (h *Handler) getMaterialList(c *gin.Context) {
	var filter models.MaterialListFilter
	if err := c.BindQuery(&filter); err != nil {
		h.newErrorResponse(c, http.StatusBadRequest, "getMaterialList", "invalid query", err)
		return
	}

	resp, err := h.material.List(c.Request.Context(), filter)
	if err != nil {
		h.newErrorResponse(c, http.StatusInternalServerError, "getMaterialList", "service error", err)
		return
	}
	c.JSON(http.StatusOK, resp)
}

func (h *Handler) getMaterialByID(c *gin.Context) {
	id := c.Param("id")
	if id == "" {
		h.newErrorResponse(c, http.StatusBadRequest, "getMaterialByID", "id param is empty", nil)
		return
	}

	material, err := h.material.GetByID(c.Request.Context(), id)
	if err != nil {
		h.newErrorResponse(c, http.StatusInternalServerError, "getMaterialList", "service error", err)
		return
	}

	c.JSON(http.StatusOK, material)
}
