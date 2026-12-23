package handler

import (
	"fmt"
	"net/http"
	"strconv"

	"desktop_lab/internal/models"

	"github.com/gin-gonic/gin"
)

// RegisterRoutes регистрирует маршруты
func (h *Handler) RegisterRoutes(rg *gin.RouterGroup) {
	qualityGroup := rg.Group("/quality")
	qualityGroup.Use(h.authMiddleware)
	{
		// Audit logs
		qualityGroup.GET("/audit", h.getAuditLogs)
		qualityGroup.GET("/audit/:id", h.getAuditLogByID)

		// Protocol versions
		qualityGroup.GET("/protocols/:protocol_id/versions", h.getProtocolVersions)
		qualityGroup.GET("/protocol-versions/:id", h.getProtocolVersionByID)
		qualityGroup.GET("/protocol-versions/:id/content", h.getProtocolVersionContent)
		qualityGroup.GET("/protocol-versions/:id/pdf", h.getProtocolVersionPDF)
		qualityGroup.POST("/protocols/:protocol_id/versions", h.createProtocolVersion)
		qualityGroup.DELETE("/protocol-versions/:id", h.deleteProtocolVersion)

		// Protocol templates
		qualityGroup.GET("/templates", h.getProtocolTemplates)
		qualityGroup.GET("/templates/:id", h.getProtocolTemplate)
		qualityGroup.POST("/templates", h.createProtocolTemplate)
		qualityGroup.PUT("/templates/:id", h.updateProtocolTemplate)
		qualityGroup.DELETE("/templates/:id", h.deleteProtocolTemplate)
		qualityGroup.POST("/templates/:id/activate", h.activateProtocolTemplate)
	}
}

// ============================================================================
// AUDIT LOGS
// ============================================================================

// getAuditLogs GET /api/v1/quality/audit
func (h *Handler) getAuditLogs(c *gin.Context) {
	filter := models.AuditLogFilter{}

	// Парсинг параметров
	if userID := c.Query("user_id"); userID != "" {
		if id, err := strconv.ParseInt(userID, 10, 64); err == nil {
			filter.UserID = &id
		}
	}
	if resourceType := c.Query("resource_type"); resourceType != "" {
		filter.ResourceType = &resourceType
	}
	if resourceID := c.Query("resource_id"); resourceID != "" {
		if id, err := strconv.ParseInt(resourceID, 10, 64); err == nil {
			filter.ResourceID = &id
		}
	}
	if action := c.Query("action"); action != "" {
		actionType := models.ActionType(action)
		filter.Action = &actionType
	}
	if limit := c.Query("limit"); limit != "" {
		if l, err := strconv.Atoi(limit); err == nil {
			filter.Limit = l
		}
	}
	if offset := c.Query("offset"); offset != "" {
		if o, err := strconv.Atoi(offset); err == nil {
			filter.Offset = o
		}
	}

	audits, total, err := h.qualityControl.GetAuditLogs(c.Request.Context(), filter)
	if err != nil {
		h.newErrorResponse(c, http.StatusInternalServerError, "getAuditLogs", "failed to get audit logs", err)
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"data":   audits,
		"total":  total,
		"limit":  filter.Limit,
		"offset": filter.Offset,
	})
}

// getAuditLogByID GET /api/v1/quality/audit/:id
func (h *Handler) getAuditLogByID(c *gin.Context) {
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil {
		h.newErrorResponse(c, http.StatusBadRequest, "getAuditLogByID", "invalid id", err)
		return
	}

	audit, err := h.qualityControl.GetAuditLogByID(c.Request.Context(), id)
	if err != nil {
		h.newErrorResponse(c, http.StatusInternalServerError, "getAuditLogByID", "failed to get audit log", err)
		return
	}
	if audit == nil {
		h.newErrorResponse(c, http.StatusNotFound, "getAuditLogByID", "audit log not found", err)
		return
	}

	c.JSON(http.StatusOK, gin.H{"data": audit})
}

// ============================================================================
// PROTOCOL VERSIONS
// ============================================================================

// getProtocolVersions GET /api/v1/quality/protocols/:protocol_id/versions
func (h *Handler) getProtocolVersions(c *gin.Context) {
	protocolID := c.Param("protocol_id")

	versions, err := h.qualityControl.GetProtocolVersions(c.Request.Context(), protocolID)
	if err != nil {
		h.newErrorResponse(c, http.StatusInternalServerError, "getProtocolVersions", "failed to get protocol versions", err)
		return
	}

	c.JSON(http.StatusOK, gin.H{"data": versions})
}

// getProtocolVersionByID GET /api/v1/quality/protocol-versions/:id
func (h *Handler) getProtocolVersionByID(c *gin.Context) {
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil {
		h.newErrorResponse(c, http.StatusBadRequest, "getProtocolVersionByID", "wrong protocol version", err)
		return
	}

	version, err := h.qualityControl.GetProtocolVersionByID(c.Request.Context(), id)
	if err != nil {
		h.newErrorResponse(c, http.StatusInternalServerError, "getProtocolVersionByID", "failed to get protocol version", err)
		return
	}
	if version == nil {
		h.newErrorResponse(c, http.StatusNotFound, "getProtocolVersionByID", "version not found", err)
		return
	}

	c.JSON(http.StatusOK, gin.H{"data": version})
}

// getProtocolVersionContent GET /api/v1/quality/protocol-versions/:id/content
func (h *Handler) getProtocolVersionContent(c *gin.Context) {
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil {
		h.newErrorResponse(c, http.StatusBadRequest, "getProtocolVersionContent", "invalid id", err)
		return
	}

	content, err := h.qualityControl.GetProtocolVersionContent(c.Request.Context(), id)
	if err != nil {
		h.newErrorResponse(c, http.StatusInternalServerError, "getProtocolVersionContent", "failed to get protocol version content", err)
		return
	}

	c.JSON(http.StatusOK, gin.H{"data": content})
}

// getProtocolVersionPDF GET /api/v1/quality/protocol-versions/:id/pdf
func (h *Handler) getProtocolVersionPDF(c *gin.Context) {
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil {
		h.newErrorResponse(c, http.StatusInternalServerError, "getProtocolVersionPDF", "invalid id", err)
		return
	}

	pdfData, err := h.qualityControl.GetProtocolVersionPDF(c.Request.Context(), id)
	if err != nil {
		h.newErrorResponse(c, http.StatusInternalServerError, "getProtocolVersionPDF", "failed to get protocol version PDF", err)
		return
	}
	if pdfData == nil {
		h.newErrorResponse(c, http.StatusNotFound, "getProtocolVersionPDF", "PDF not found", err)
		return
	}

	c.Header("Content-Type", "application/pdf")
	c.Header("Content-Disposition", "attachment; filename=protocol_version.pdf")
	c.Data(http.StatusOK, "application/pdf", pdfData)
}

// createProtocolVersion POST /api/v1/quality/protocols/:protocol_id/versions
func (h *Handler) createProtocolVersion(c *gin.Context) {
	protocolID := c.Param("protocol_id")
	if protocolID == "" {
		h.newErrorResponse(c, http.StatusBadRequest, "createProtocolVersion", "invalid protocol_id", fmt.Errorf("invalid protocol_id"))
		return
	}

	var req models.ProtocolVersionCreate
	if err := c.ShouldBindJSON(&req); err != nil {
		h.newErrorResponse(c, http.StatusBadRequest, "createProtocolVersion", "invalid data", fmt.Errorf("invalid data"))
		return
	}

	req.ProtocolID = protocolID

	// Получаем пользователя из контекста (должно быть добавлено middleware)
	userID, _ := c.Get("user_id")
	userName, _ := c.Get("user_name")

	if id, ok := userID.(string); ok {
		req.ChangedBy = id
	}
	if name, ok := userName.(string); ok {
		req.ChangedByName = name
	}

	version, err := h.qualityControl.CreateProtocolVersion(c.Request.Context(), &req)
	if err != nil {
		h.newErrorResponse(c, http.StatusInternalServerError, "createProtocolVersion", "failed to create protocol version", err)
		return
	}

	c.JSON(http.StatusCreated, gin.H{"data": version})
}

// deleteProtocolVersion DELETE /api/v1/quality/protocol-versions/:id
func (h *Handler) deleteProtocolVersion(c *gin.Context) {
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil {
		h.newErrorResponse(c, http.StatusBadRequest, "deleteProtocolVersion", "invalid id", err)
		return
	}

	userID, _ := c.Get("user_id")
	deletedBy, _ := userID.(string)

	err = h.qualityControl.DeleteProtocolVersion(c.Request.Context(), id, deletedBy)
	if err != nil {
		h.newErrorResponse(c, http.StatusInternalServerError, "deleteProtocolVersion", "failed to delete protocol version", err)
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "version deleted successfully"})
}

// ============================================================================
// PROTOCOL TEMPLATES
// ============================================================================

// getProtocolTemplates GET /api/v1/quality/templates
func (h *Handler) getProtocolTemplates(c *gin.Context) {
	orgID, _ := c.Get("organization_id")
	activeOnly := c.Query("active_only") == "true"

	var orgIDInt int64
	if id, ok := orgID.(int64); ok {
		orgIDInt = id
	} else {
		h.newErrorResponse(c, http.StatusBadRequest, "getProtocolTemplates", "organization_id required", fmt.Errorf("organization_id required"))
		return
	}

	templates, err := h.qualityControl.GetProtocolTemplatesByOrganization(c.Request.Context(), orgIDInt, activeOnly)
	if err != nil {
		h.newErrorResponse(c, http.StatusInternalServerError, "getProtocolTemplates", "failed to get protocol templates", err)
		return
	}

	c.JSON(http.StatusOK, gin.H{"data": templates})
}

// getProtocolTemplate GET /api/v1/quality/templates/:id
func (h *Handler) getProtocolTemplate(c *gin.Context) {
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil {
		h.newErrorResponse(c, http.StatusBadRequest, "getProtocolTemplate", "invalid id", err)
		return
	}

	template, err := h.qualityControl.GetProtocolTemplate(c.Request.Context(), id)
	if err != nil {
		h.newErrorResponse(c, http.StatusInternalServerError, "getProtocolTemplate", "failed to get protocol template", err)
		return
	}
	if template == nil {
		h.newErrorResponse(c, http.StatusNotFound, "getProtocolTemplate", "template not found", fmt.Errorf("template not found"))
		return
	}

	c.JSON(http.StatusOK, gin.H{"data": template})
}

// createProtocolTemplate POST /api/v1/quality/templates
func (h *Handler) createProtocolTemplate(c *gin.Context) {
	var req models.ProtocolTemplateCreate
	if err := c.ShouldBindJSON(&req); err != nil {
		h.newErrorResponse(c, http.StatusBadRequest, "createProtocolTemplate", "invalid data", err)
		return
	}

	// Получаем organization_id и created_by из контекста
	orgID, exist := c.Get("organization_id")
	if !exist {
		h.newErrorResponse(c, http.StatusBadRequest, "createProtocolTemplate", "organization_id is empty", fmt.Errorf("organization_id is empty"))
	}
	userID, exist := c.Get("user_id")
	if !exist {
		h.newErrorResponse(c, http.StatusBadRequest, "createProtocolTemplate", "user_id is empty", fmt.Errorf("user_id is empty"))
	}

	req.OrganizationID = orgID.(string)
	req.CreatedBy = userID.(string)

	template, err := h.qualityControl.CreateProtocolTemplate(c.Request.Context(), &req)
	if err != nil {
		h.newErrorResponse(c, http.StatusInternalServerError, "createProtocolTemplate", "failed to create protocol template", err)
		return
	}

	c.JSON(http.StatusCreated, gin.H{"data": template})
}

// updateProtocolTemplate PUT /api/v1/quality/templates/:id
func (h *Handler) updateProtocolTemplate(c *gin.Context) {
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil {
		h.newErrorResponse(c, http.StatusBadRequest, "updateProtocolTemplate", "invalid id", err)
		return
	}

	var req models.ProtocolTemplateUpdate
	if err := c.ShouldBindJSON(&req); err != nil {
		h.newErrorResponse(c, http.StatusBadRequest, "updateProtocolTemplate", "invalid data", err)
		return
	}

	template, err := h.qualityControl.UpdateProtocolTemplate(c.Request.Context(), id, &req)
	if err != nil {
		h.newErrorResponse(c, http.StatusInternalServerError, "updateProtocolTemplate", "failed to update protocol template", err)
		return
	}

	c.JSON(http.StatusOK, gin.H{"data": template})
}

// deleteProtocolTemplate DELETE /api/v1/quality/templates/:id
func (h *Handler) deleteProtocolTemplate(c *gin.Context) {
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil {
		h.newErrorResponse(c, http.StatusBadRequest, "deleteProtocolTemplate", "invalid id", err)
		return
	}

	err = h.qualityControl.DeleteProtocolTemplate(c.Request.Context(), id)
	if err != nil {
		h.newErrorResponse(c, http.StatusInternalServerError, "deleteProtocolTemplate", "failed to delete protocol template", err)
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "template deleted successfully"})
}

// activateProtocolTemplate POST /api/v1/quality/templates/:id/activate
func (h *Handler) activateProtocolTemplate(c *gin.Context) {
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil {
		h.newErrorResponse(c, http.StatusBadRequest, "activateProtocolTemplate", "invalid id", err)
		return
	}

	err = h.qualityControl.SetProtocolTemplateAsActive(c.Request.Context(), id)
	if err != nil {
		h.newErrorResponse(c, http.StatusInternalServerError, "failed to activate protocol template", "invalid id", err)
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "template activated successfully"})
}
