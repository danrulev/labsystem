package handler

import (
	"net/http"
	"strings"

	"desktop_lab/internal/models"
	"desktop_lab/pkg/valid"

	"github.com/gin-gonic/gin"
)

func (h *Handler) initAuthRoutes(api *gin.RouterGroup) {
	h.log.Debug("Init auth routes")
	auth := api.Group("/auth")
	{
		auth.POST("/sign-up", h.signUp)
		auth.POST("/sign-in", h.signIn)
		auth.GET("/logout", h.logout)
		auth.GET("/refresh", h.refresh)
		auth.GET("/me", h.authMiddleware, h.getMe)
	}
}

func (h *Handler) signUp(c *gin.Context) {
	var input models.CreateUserRequest

	if err := c.ShouldBindJSON(&input); err != nil {
		h.newErrorResponse(c, http.StatusBadRequest, "sign up", "invalid request body", err)
		return
	}

	if err := valid.ValidateStruct(input); err != nil {
		h.newErrorResponse(c, http.StatusBadRequest, "sign up", "invalid request body", err)
		return
	}

	if input.Role != models.TechnicianRole && input.Role != models.EngineerRole {
		h.newErrorResponse(c, http.StatusForbidden, "signUp", "Регистрация с этой ролью недоступна", nil)
		return
	}

	userID, err := h.auth.SignUp(c.Request.Context(), input)
	if err != nil {
		if strings.Contains(err.Error(), "уже существует") {
			h.newErrorResponse(c, http.StatusConflict, "signUp", err.Error(), err)
			return
		}
		h.newErrorResponse(c, http.StatusInternalServerError, "signUp", "service error", err)
		return
	}

	c.JSON(http.StatusOK, gin.H{"user_id": userID})
}

func (h *Handler) signIn(c *gin.Context) {
	var user models.SignInRequest

	if err := c.ShouldBindJSON(&user); err != nil {
		h.newErrorResponse(c, http.StatusBadRequest, "sign in", "invalid request body", err)
		return
	}

	if err := valid.ValidateStruct(user); err != nil {
		h.newErrorResponse(c, http.StatusBadRequest, "sign in", "invalid request body", err)
		return
	}

	token, err := h.auth.SignIn(c.Request.Context(), user)
	if err != nil {
		h.newErrorResponse(c, http.StatusInternalServerError, "sign in", "service error", err)
		return
	}

	c.SetCookie(refreshToken, token.RefreshToken, int(h.refreshTokenTTL.Seconds()), "/", "", false, true)
	c.JSON(http.StatusOK, gin.H{accessToken: token.AccessToken})
}

func (h *Handler) logout(c *gin.Context) {
	refreshTknID, err := getRefreshToken(c)
	if err != nil {
		h.newErrorResponse(c, http.StatusUnauthorized, "logout", "invalid token", err)
		return
	}

	if err := h.auth.Logout(c.Request.Context(), refreshTknID); err != nil {
		h.newErrorResponse(c, http.StatusInternalServerError, "logout", "service error", err)
		return
	}

	c.SetCookie(refreshToken, "", 0, "/", "", false, true)
	c.JSON(http.StatusOK, "logout")
}

func (h *Handler) refresh(c *gin.Context) {
	refreshTkn, err := getRefreshToken(c)
	if err != nil {
		h.newErrorResponse(c, http.StatusUnauthorized, "refresh", "invalid refresh token", err)
		return
	}

	token, err := h.auth.RefreshToken(c.Request.Context(), refreshTkn)
	if err != nil {
		h.newErrorResponse(c, http.StatusInternalServerError, "refresh", "service error", err)
		return
	}

	c.SetCookie(refreshToken, token.RefreshToken, int(h.refreshTokenTTL.Seconds()), "/", "", false, true)
	c.JSON(http.StatusOK, gin.H{accessToken: token.AccessToken})
}

// getMe возвращает информацию о текущем пользователе
func (h *Handler) getMe(c *gin.Context) {
	userID, err := getUserID(c)
	if err != nil {
		h.newErrorResponse(c, http.StatusUnauthorized, "get me", "unauthorized", err)
		return
	}

	user, err := h.auth.GetUserByID(c.Request.Context(), userID)
	if err != nil {
		h.newErrorResponse(c, http.StatusInternalServerError, "get me", "service error", err)
		return
	}

	// Возвращаем только безопасные данные (без пароля)
	c.JSON(http.StatusOK, gin.H{
		"id":         user.ID,
		"name":       user.Name,
		"email":      user.Email,
		"role":       user.Role,
		"created_at": user.CreatedAt,
		"updated_at": user.UpdatedAt,
	})
}
