package handler

import (
	"net/http"
	"strconv"

	"desktop_lab/internal/models"
	"desktop_lab/pkg/valid"

	"github.com/gin-gonic/gin"
	"golang.org/x/crypto/bcrypt"
)

func (h *Handler) initUserRoutes(api *gin.RouterGroup) {
	auth := api.Group("/users")
	auth.Use(h.authMiddleware, h.requireRole("admin"))
	{
		auth.GET("/", h.getUsersList)
		auth.GET("/:id", h.getUserByID)
		auth.POST("/", h.createUser)
		auth.PUT("/:id", h.updateUser)
		auth.PUT("/:id/role", h.updateUserRole)
		auth.DELETE("/:id", h.deleteUser)
	}
}

func (h *Handler) getUsersList(c *gin.Context) {
	limit, _ := strconv.ParseInt(c.DefaultQuery("limit", "20"), 10, 64)
	offset, _ := strconv.ParseInt(c.DefaultQuery("offset", "0"), 10, 64)
	if limit <= 0 || limit > 100 {
		limit = 20
	}

	users, total, err := h.user.List(c.Request.Context(), limit, offset)
	if err != nil {
		h.newErrorResponse(c, http.StatusInternalServerError, "getUsersList", "service error", err)
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"items": users,
		"meta":  models.MakePaginatedMetadata(limit, offset, total),
	})
}

func (h *Handler) getUserByID(c *gin.Context) {
	id := c.Param("id")
	if id == "" {
		h.newErrorResponse(c, http.StatusBadRequest, "getUserByID", "id is required", nil)
		return
	}

	user, err := h.user.GetByID(c.Request.Context(), id)
	if err != nil {
		h.newErrorResponse(c, http.StatusInternalServerError, "getUserByID", "service error", err)
		return
	}
	if user.ID == "" {
		h.newErrorResponse(c, http.StatusNotFound, "getUserByID", "user not found", nil)
		return
	}
	c.JSON(http.StatusOK, user)
}

func (h *Handler) createUser(c *gin.Context) {
	var req models.CreateUserRequest
	if err := c.BindJSON(&req); err != nil {
		h.newErrorResponse(c, http.StatusBadRequest, "createUser", "invalid data", err)
		return
	}
	if err := valid.ValidateStruct(req); err != nil {
		h.newValidationErrorResponse(c, "createUser", err)
		return
	}

	hashed, err := bcrypt.GenerateFromPassword([]byte(req.Password), bcrypt.DefaultCost)
	if err != nil {
		h.newErrorResponse(c, http.StatusInternalServerError, "createUser", "hash error", err)
		return
	}

	user, err := h.user.Create(c.Request.Context(), req, string(hashed))
	if err != nil {
		h.newErrorResponse(c, http.StatusInternalServerError, "createUser", "service error", err)
		return
	}
	c.JSON(http.StatusCreated, user)
}

func (h *Handler) updateUser(c *gin.Context) {
	id := c.Param("id")
	if id == "" {
		h.newErrorResponse(c, http.StatusBadRequest, "updateUser", "id is required", nil)
		return
	}

	var req models.UpdateUserRequest
	if err := c.BindJSON(&req); err != nil {
		h.newErrorResponse(c, http.StatusBadRequest, "updateUser", "invalid data", err)
		return
	}
	if err := valid.ValidateStruct(req); err != nil {
		h.newValidationErrorResponse(c, "updateUser", err)
		return
	}

	user, err := h.user.Update(c.Request.Context(), id, req)
	if err != nil {
		h.newErrorResponse(c, http.StatusInternalServerError, "updateUser", "service error", err)
		return
	}
	c.JSON(http.StatusOK, user)
}

func (h *Handler) updateUserRole(c *gin.Context) {
	id := c.Param("id")
	if id == "" {
		h.newErrorResponse(c, http.StatusBadRequest, "updateUserRole", "id is required", nil)
		return
	}

	var req struct {
		Role string `json:"role" binding:"required,oneof=admin engineer technician client"`
	}
	if err := c.BindJSON(&req); err != nil {
		h.newErrorResponse(c, http.StatusBadRequest, "updateUserRole", "invalid data", err)
		return
	}

	if err := h.user.UpdateRole(c.Request.Context(), id, req.Role); err != nil {
		h.newErrorResponse(c, http.StatusInternalServerError, "updateUserRole", "service error", err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"status": "role updated"})
}

func (h *Handler) deleteUser(c *gin.Context) {
	id := c.Param("id")
	if id == "" {
		h.newErrorResponse(c, http.StatusBadRequest, "deleteUser", "id is required", nil)
		return
	}

	if err := h.user.Delete(c.Request.Context(), id); err != nil {
		h.newErrorResponse(c, http.StatusInternalServerError, "deleteUser", "service error", err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"status": "deleted"})
}
