package handler

import (
	"net/http"

	"desktop_lab/internal/models"
	"desktop_lab/pkg/valid"

	"github.com/gin-gonic/gin"
)

func (h *Handler) initSampleRoutes(api *gin.RouterGroup) {
	auth := api.Group("/sample")
	auth.Use(h.authMiddleware)
	{
		auth.POST("/", h.createSample)
		auth.GET("/", h.getSampleList) // ← NEW
		auth.GET("/:id", h.getSampleByID)
		auth.GET("/:id/full", h.getSampleFull) // ← NEW
		auth.PUT("/:id", h.updateSample)
		auth.DELETE("/:id", h.deleteSample)
		auth.GET("/group/:groupID", h.getSamplesByGroupID)
	}
}

func (h *Handler) createSample(c *gin.Context) {
	var input models.CreateSampleDTO
	if err := c.BindJSON(&input); err != nil {
		h.newErrorResponse(c, http.StatusBadRequest, "createSample", "invalid data", err)
		return
	}

	if err := valid.ValidateStruct(input); err != nil {
		h.newErrorResponse(c, http.StatusBadRequest, "createGroup", err.Error(), err)
		return
	}

	if input.GroupID == "" {
		h.newErrorResponse(c, http.StatusBadRequest, "createSample", "group_id is required", nil)
		return
	}
	sample, err := h.sample.CreateSample(c.Request.Context(), input, input.GroupID)
	if err != nil {
		h.newErrorResponse(c, http.StatusInternalServerError, "createSample", "service error", err)
		return
	}
	c.JSON(http.StatusCreated, sample)
}

func (h *Handler) getSampleList(c *gin.Context) {
	var filter models.SampleListFilter
	if err := c.BindQuery(&filter); err != nil {
		h.newErrorResponse(c, http.StatusBadRequest, "getSampleList", "invalid query", err)
		return
	}
	data, err := h.sample.GetList(c.Request.Context(), filter)
	if err != nil {
		h.newErrorResponse(c, http.StatusInternalServerError, "getSampleList", "service error", err)
		return
	}
	c.JSON(http.StatusOK, data)
}

func (h *Handler) getSampleFull(c *gin.Context) {
	id := c.Param("id")
	if id == "" {
		h.newErrorResponse(c, http.StatusBadRequest, "getSampleFull", "sample id is required", nil)
		return
	}
	full, err := h.sample.GetSampleFull(c.Request.Context(), id)
	if err != nil {
		h.newErrorResponse(c, http.StatusInternalServerError, "getSampleFull", "service error", err)
		return
	}
	if full.Sample.ID == "" {
		h.newErrorResponse(c, http.StatusNotFound, "getSampleFull", "sample not found", nil)
		return
	}
	c.JSON(http.StatusOK, full)
}

// getSampleByID возвращает пробу по ID
func (h *Handler) getSampleByID(c *gin.Context) {
	id := c.Param("id")
	if id == "" {
		h.newErrorResponse(c, http.StatusBadRequest, "getSampleByID", "sample id is required", nil)
		return
	}

	sample, err := h.sample.GetSampleByID(c.Request.Context(), id)
	if err != nil {
		h.newErrorResponse(c, http.StatusInternalServerError, "getSampleByID", "service error", err)
		return
	}
	if sample.ID == "" {
		h.newErrorResponse(c, http.StatusNotFound, "getSampleByID", "sample not found", nil)
		return
	}

	c.JSON(http.StatusOK, sample)
}

// updateSample обновляет пробу
func (h *Handler) updateSample(c *gin.Context) {
	id := c.Param("id")
	if id == "" {
		h.newErrorResponse(c, http.StatusBadRequest, "updateSample", "sample id is required", nil)
		return
	}

	var input models.UpdateSampleDTO
	if err := c.BindJSON(&input); err != nil {
		h.newErrorResponse(c, http.StatusBadRequest, "updateSample", "invalid data", err)
		return
	}

	if err := valid.ValidateStruct(input); err != nil {
		h.newErrorResponse(c, http.StatusBadRequest, "createGroup", err.Error(), err)
		return
	}

	sample, err := h.sample.UpdateSample(c.Request.Context(), id, input)
	if err != nil {
		if err.Error() == "sample not found" {
			h.newErrorResponse(c, http.StatusNotFound, "updateSample", "sample not found", err)
			return
		}
		h.newErrorResponse(c, http.StatusInternalServerError, "updateSample", "service error", err)
		return
	}

	c.JSON(http.StatusOK, sample)
}

// deleteSample удаляет пробу
func (h *Handler) deleteSample(c *gin.Context) {
	id := c.Param("id")
	if id == "" {
		h.newErrorResponse(c, http.StatusBadRequest, "deleteSample", "sample id is required", nil)
		return
	}

	err := h.sample.DeleteSample(c.Request.Context(), id)
	if err != nil {
		if err.Error() == "sample not found" {
			h.newErrorResponse(c, http.StatusNotFound, "deleteSample", "sample not found", err)
			return
		}
		h.newErrorResponse(c, http.StatusInternalServerError, "deleteSample", "service error", err)
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "sample deleted successfully"})
}

// getSamplesByGroupID возвращает все пробы группы
func (h *Handler) getSamplesByGroupID(c *gin.Context) {
	groupID := c.Param("groupID")
	if groupID == "" {
		h.newErrorResponse(c, http.StatusBadRequest, "getSamplesByGroupID", "group id is required", nil)
		return
	}

	samples, err := h.sample.GetSamplesByGroupID(c.Request.Context(), groupID)
	if err != nil {
		h.newErrorResponse(c, http.StatusInternalServerError, "getSamplesByGroupID", "service error", err)
		return
	}

	if samples == nil {
		samples = []models.Sample{}
	}

	c.JSON(http.StatusOK, samples)
}
