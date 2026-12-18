package handler

import (
	"github.com/gin-gonic/gin"
)

// newSuccessResponse отправляет успешный JSON-ответ.
func newSuccessResponse(c *gin.Context, statusCode int, field string, data interface{}) {
	c.JSON(statusCode, gin.H{field: data})
}
